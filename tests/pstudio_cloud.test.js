const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('static/pstudio_cloud.js', 'utf8');
const template = fs.readFileSync('templates/index.html', 'utf8');

test('PStudio Cloud client cache key is bumped with the proxy migration', () => {
  assert.ok(template.includes('/static/pstudio_cloud.js?v=20261213-verified-oauth-register-v4'));
});

test('PStudio Cloud client uses the same-origin proxy and preserves session protections', () => {
  assert.doesNotThrow(() => new vm.Script(source, { filename: 'pstudio_cloud.js' }));
  assert.ok(source.includes("const API='/cloud-api'"));
  assert.ok(!source.includes('https://pstudio-cloud.sabu66641.workers.dev'));
  assert.match(source, /credentials:'include'/);
  assert.match(source, /X-CSRF-Token/);
  assert.ok(source.includes('/v1/auth/oauth/exchange'));
  assert.ok(source.includes('pstudio_oauth_code'));
  for (const code of ['client_credentials_invalid','redirect_uri_mismatch','authorization_code_invalid','provider_rejected']) {
    assert.ok(source.includes(code), 'missing OAuth diagnostic ' + code);
  }
});

test('Google and GitHub OAuth buttons stay visible without diagnostic UI', () => {
  assert.ok(source.includes("api('/v1/auth/providers')"));
  assert.match(source, /button\.hidden=!configured/);
  assert.match(source, /button\.disabled=!configured/);
  assert.match(source, /container\.hidden=!buttons\.some/);
  assert.doesNotMatch(source, /GitHubボタンは表示されていますが、Cloud側で/);
  assert.doesNotMatch(source, /ログイン方法の設定状態を取得できませんでした/);
});

test('OAuth session remains authenticated when project-list refresh fails', () => {
  const start=source.indexOf('async function refreshSession(){');
  const end=source.indexOf('\nfunction panel()',start);
  assert.ok(start>=0&&end>start);
  const refresh=source.slice(start,end);
  assert.ok(refresh.indexOf("await api('/v1/auth/me')")<refresh.indexOf('showUser(d.user)'));
  assert.ok(refresh.indexOf('showUser(d.user)')<refresh.indexOf('await refreshProjects()'));
  assert.match(refresh,/catch\(error\)\{status\('ログインは完了していますが、プロジェクト一覧を取得できませんでした。'/);
  assert.match(refresh,/return true;/);
});

test('cloud client exposes account registration, login, logout and project synchronization', () => {
  for (const route of [
    '/v1/auth/register', '/v1/auth/login', '/v1/auth/me', '/v1/auth/logout',
    '/v1/projects', '/assets/'
  ]) assert.ok(source.includes(route), 'missing route ' + route);
  assert.match(source, /async function saveCloud/);
  assert.match(source, /async function restoreCloud/);
  assert.match(source, /importProjectBackup\(file\)/);
});

test('cloud client uses bounded chunked asset transfer and content-addressed keys', () => {
  assert.match(source, /CHUNK=1500000/);
  assert.match(source, /50\*1024\*1024/);
  assert.match(source, /SHA-256/);
  assert.match(source, /uploadedChunks!==m\.chunkCount/);
});

test('cloud client does not embed credentials and explains missing email sender setup', () => {
  assert.doesNotMatch(source, /RESEND_API_KEY\s*=\s*['"][^'"]+['"]/);
  assert.match(source, /EMAIL_PROVIDER_NOT_CONFIGURED/);
  assert.match(source, /送信元メールサービスが未設定/);
});

test('Google and GitHub OAuth actions preserve the selected account mode', () => {
  assert.ok(source.includes("const intent=mode==='register'?'register':'login'"));
  assert.ok(source.includes("new URLSearchParams({return_to:window.location.origin,intent})"));
  assert.ok(source.includes("setMode(new URLSearchParams(window.location.search).get('intent'))"));
  assert.ok(source.includes("registering?'で新規登録':'でログイン'"));
});


test('OAuth registration sends the entered email and preserves register intent', () => {
  assert.ok(source.includes("if(intent==='register'){const email=byId('pstudio-cloud-email').value.trim()"));
  assert.ok(source.includes("params.set('email',email)"));
  assert.ok(source.includes("result==='verification_sent'"));
  assert.ok(source.includes('registration_email_required'));
});


test('OAuth provider buttons reflect configured providers and use correct labels', () => {
  assert.ok(source.includes("api('/v1/auth/providers')"));
  for (const provider of ['google','github','x','discord']) assert.ok(source.includes(provider+':'));
  assert.ok(source.includes("button.hidden=!configured"));
});
