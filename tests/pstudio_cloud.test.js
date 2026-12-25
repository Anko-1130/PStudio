const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('static/pstudio_cloud.js', 'utf8');
const template = fs.readFileSync('templates/index.html', 'utf8');
const template3d = fs.readFileSync('static/pstudio_3d_engine.js', 'utf8');

test('PStudio Cloud client cache key is bumped with account sync changes', () => {
  assert.ok(template.includes('/static/pstudio_cloud.js?v=20261224-cloud-integrity-v14'));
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
  assert.ok(source.includes('button.hidden=!configured'));
  assert.ok(source.includes('button.disabled=!configured'));
  assert.ok(source.includes('container.hidden=!buttons.some'));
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
  assert.ok(refresh.includes("catch(error){accountSyncReady=false;status('ログインは完了していますが、Cloud同期の確認に失敗しました。端末内データは保持しています。'"));
  assert.match(refresh,/return true;/);
});

test('cloud client exposes account registration, login, logout and project synchronization', () => {
  for (const route of [
    '/v1/auth/register', '/v1/auth/login', '/v1/auth/me', '/v1/auth/logout',
    '/v1/projects', '/assets/'
  ]) assert.ok(source.includes(route), 'missing route ' + route);
  assert.match(source, /async function saveCloud/);
  assert.match(source, /async function restoreCloud/);
  assert.ok(source.includes('importProjectBackup(file,{confirm:!automatic})'));
});

test('cloud client uses bounded chunked asset transfer and content-addressed keys', () => {
  assert.match(source, /CHUNK=1500000/);
  assert.ok(source.includes('50*1024*1024'));
  assert.match(source, /SHA-256/);
  assert.ok(source.includes('uploadedChunks!==m.chunkCount'));
});

test('cloud client does not embed credentials and explains missing email sender setup', () => {
  assert.ok(!/RESEND_API_KEY\s*=\s*['"][^'"]+['"]/.test(source));
  assert.match(source, /EMAIL_PROVIDER_NOT_CONFIGURED/);
  assert.match(source, /送信元メールサービスが未設定/);
});

test('Google and GitHub OAuth actions start before requesting an email and preserve register intent', () => {
  assert.ok(source.includes("const intent=mode==='register'?'register':'login'"));
  assert.ok(source.includes("new URLSearchParams({return_to:window.location.origin,intent})"));
  assert.ok(source.includes("setMode(new URLSearchParams(window.location.search).get('intent'))"));
  assert.ok(source.includes("registering?'で新規登録':'でログイン'"));
  assert.ok(!source.includes("params.set('email',email)"));
  assert.ok(source.includes('/v1/auth/oauth/complete-registration'));
  assert.ok(source.includes('oauthTicket'));
});

test('OAuth provider buttons reflect configured providers and use correct labels', () => {
  assert.ok(source.includes("api('/v1/auth/providers')"));
  for (const provider of ['google','github','x','discord']) assert.ok(source.includes(provider+':'));
  assert.ok(source.includes("button.hidden=!configured"));
});

test('account cloud save restores the latest project and auto-saves local edits', () => {
  for (const marker of [
    "pstudio-project-persisted", "pstudio-project-dirty", "syncAccountOnLogin",
    "restoreCloud(cloudProjects[0].id", "saveCloud({silent:true})",
    "dirtyAt:Date.now()", "accountId:currentUser.id"
  ]) assert.ok(source.includes(marker), 'missing account-sync behavior: ' + marker);
  assert.ok(template.includes("dispatchEvent(new CustomEvent('pstudio-project-persisted'"));
  assert.ok(template.includes("dispatchEvent(new CustomEvent('pstudio-project-dirty'"));
  assert.ok(template.includes("options.confirm!==false"));
});

test('cloud restore verifies complete chunks and SHA-256 before changing local project state', () => {
  assert.ok(source.includes("uploadedChunks!==m.chunkCount"));
  assert.ok(source.includes("hashBlob(blob)!==key"));
  assert.ok(source.includes("syncSuppressed++"));
  assert.ok(source.includes("automatic:true"));
});

test('account data links are scoped to the authenticated user and do not cross-sync after account switching', () => {
  assert.ok(source.includes("value.accountId===currentUser.id"));
  assert.ok(source.includes("owner!==currentUser.id"));
  assert.ok(source.includes("accountSwitchBlocked"));
  assert.ok(source.includes("localStorage.setItem(OWNER_KEY,currentUser.id)"));
});

test('guest editing remains available and purchase actions require a signed-in account', () => {
  assert.ok(source.includes("closest?.('[data-plan-purchase]')"));
  assert.ok(source.includes("requireLogin(action='この操作')"));
  assert.ok(template.includes('ログインなしでも利用できます。'));
  assert.ok(template.includes('有料プランの購入・契約管理にも、先にログインが必要です。'));
  assert.ok(!template.includes('data-plan-purchase="enabled"'));
});

test('cloud snapshots preserve account language and binary asset inspection metadata', () => {
  assert.ok(source.includes("getMetadata?.(asset.name)"));
  assert.ok(source.includes("settings:{language:['ja','en','zh','es','fr','ko'].includes(language)?language:'ja',sceneOverlays}"));
  assert.ok(source.includes("doc.assetStorageMetadata?.[asset.name]"));
  assert.ok(template.includes('window.PStudioSetLanguage = setLanguage'));
  assert.ok(template.includes("window.dispatchEvent(new CustomEvent('pstudio-language-changed'"));
  assert.ok(template.includes('normalizeBackupEnvironment(sourceEnvironment)'));
  assert.ok(template.includes("put(item.name,item.blob,{metadata:item.metadata||undefined})"));
});

test('Cloud project deletion is explicit and never deletes the local workspace', () => {
  assert.ok(source.includes('async function deleteCloudProject()'));
  assert.ok(source.includes("await api('/v1/projects/'+pid,{method:'DELETE'})"));
  assert.ok(source.includes("localStorage.setItem(SYNC_PAUSE_KEY,currentUser.id)"));
  assert.ok(source.includes("端末内のプロジェクト・コード・アセットは削除されません。"));
  assert.ok(source.includes("byId('pstudio-cloud-delete').addEventListener('click'"));
  assert.ok(source.includes('syncDeletionPaused'));
});

test('the Cloud UI explains guest storage and account quota limits', () => {
  assert.ok(source.includes('ゲストデータはこの端末に保存され、別端末では復元できません。'));
  assert.ok(source.includes('暫定上限はアカウント合計180 MB'));
  assert.ok(source.includes('CLOUD_STORAGE_LIMIT'));
  assert.ok(source.includes('PROJECT_LIMIT_REACHED'));
});

test('first-login restore recognizes only the exact pristine starter workspace', () => {
  assert.ok(source.includes("const stateFields=new Set(['files','assets','objects','environment','tileMaps','active'])"));
  assert.ok(source.includes("const knownObjectFields=new Set(['id','name','x','y','z','rotationX','rotationY','rotationZ','w','h','sprite','script','color','shape'])"));
  assert.ok(source.includes("['player','Player',160,210,0,0,0,0,64,64,'','player.ps','#d1d5db','rect']"));
  assert.ok(source.includes("['enemy','Enemy',620,210,0,0,0,0,56,56,'','enemy.ps','#a1a1aa','circle']"));
  assert.ok(source.includes("const knownEnvironmentFields=new Set(['preset','timeOfDay','timeScale','weather','weatherIntensity','windDirection','windSpeed','transitionSeconds','windTransitionSeconds'])"));
  assert.ok(source.includes("Object.keys(data).some(key=>!stateFields.has(key))"));
});

test('password login starts account cloud sync, not just project-list refresh', () => {
  const start=source.indexOf("const d=await api('/v1/auth/login'");
  const end=source.indexOf("\n  }",start);
  assert.ok(start>=0&&end>start);
  const login=source.slice(start,end);
  assert.ok(login.includes('await refreshProjects()'));
  assert.ok(login.includes('await syncAccountOnLogin()'));
});

test('manual restore, deletion and logout wait for active synchronization safely', () => {
  assert.ok(source.includes("if(syncInFlight)await syncInFlight;const hadPending=syncPending||linkState().dirty===true"));
  assert.ok(source.includes("await deleteCloudProject();"));
  assert.ok(source.includes("saveActiveProjectFile(false)===false"));
  assert.ok(source.includes("次回ログイン時にCloud同期を再開します。"));
});

test('Cloud autosync observes binary asset and editor overlay preference changes', () => {
  for (const event of ['pstudio-asset-stored','pstudio-asset-removed','pstudio-scene-overlays-changed']) {
    assert.ok(source.includes("window.addEventListener('" + event + "',scheduleAutoSync)"), 'missing autosync event: ' + event);
  }
  assert.ok(source.includes("getEditorOverlayVisibility?.()"));
  assert.ok(source.includes("doc.settings?.sceneOverlays"));
  assert.ok(template3d.includes("dispatchEvent(new CustomEvent('pstudio-scene-overlays-changed'"));
});

test('first-login restore validates generated scene file against the full project state', () => {
  assert.ok(source.includes("const sceneContent=String(files['main.scene']?.content||'')"));
  assert.ok(source.includes("const expectedScene={width:960,height:540,objects,environment:data.environment||{}}"));
  assert.ok(source.includes('JSON.stringify(sceneDocument)!==JSON.stringify(expectedScene)'));
  assert.ok(source.includes('if(!Array.isArray(data.assets)||!Array.isArray(data.objects)||!Array.isArray(data.tileMaps))return true'));
});

test('local edits remain marked dirty even if initial Cloud synchronization is unavailable', () => {
  const start=source.indexOf('function scheduleAutoSync(){');
  const end=source.indexOf('\nasync function flushAutoSync',start);
  const block=source.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.ok(block.indexOf('syncPending=true')<block.indexOf('if(!accountSyncReady)return'));
  assert.ok(block.includes("saveLink({...saved,dirty:true,dirtyAt:Date.now()})"));
});

test('first-login restore checks live in-memory state and unsaved editor text before replacing a workspace', () => {
  assert.ok(source.includes("const liveFiles=typeof projectFiles!=='undefined'"));
  assert.ok(source.includes("JSON.stringify(liveFiles)!==JSON.stringify(data.files)"));
  assert.ok(source.includes("JSON.stringify(liveAssets)!==JSON.stringify(data.assets)"));
  assert.ok(source.includes("JSON.stringify(liveObjects)!==JSON.stringify(data.objects)"));
  assert.ok(source.includes("String(codeEditor.value??'')!==String(activeFile.content??'')"));
  assert.ok(source.includes("storedRaw=localStorage.getItem(LOCAL_PROJECT_KEY)"));
});

test('Cloud sync detects document conflicts and validates document size before uploading any binary assets', () => {
  const conflict=source.indexOf('if(previous&&previous.revision!==revision)');
  const upload=source.indexOf('for(const item of preparedAssets)await uploadBlob(pid,item.key,item.blob)');
  const create=source.indexOf("const created=await api('/v1/projects'");
  const preflight=source.indexOf("if(documentBytes>1800000)");
  assert.ok(conflict>=0&&upload>conflict);
  assert.ok(create>conflict);
  assert.ok(preflight>=0&&preflight<conflict);
  assert.ok(source.includes("documentBytes=new TextEncoder().encode(JSON.stringify(documentData)).byteLength"));
});


test('email verification UI accepts the same eight ASCII digits as the Cloud API', () => {
  assert.ok(source.includes("!/^[0-9]{8}$/.test(code)"));
  assert.ok(!source.includes("/^\\\\d{8}$/"));
  assert.ok(source.includes('pattern="[0-9]{8}"'));
});


test('OAuth email-required callback can switch the account UI to registration mode', () => {
  assert.ok(source.includes('setAccountMode=setMode;'));
  assert.ok(source.includes("oauthTicket=ticket;setAccountMode?.('register');"));
  const initStart=source.indexOf('async function init()');
  const init=source.slice(initStart);
  assert.ok(!init.includes("setMode('register')"));
});


test('completed Cloud assets are hash-verified before deduplication and corrupted blobs are repaired', () => {
  const uploadStart = source.indexOf('async function uploadBlob(pid,key,blob){');
  const downloadStart = source.indexOf('async function downloadBlob(pid,key){');
  const refreshStart = source.indexOf('async function snapshot(){', downloadStart);
  assert.ok(uploadStart >= 0 && downloadStart > uploadStart && refreshStart > downloadStart);
  const upload = source.slice(uploadStart, downloadStart);
  const download = source.slice(downloadStart, refreshStart);
  assert.ok(upload.includes('await downloadBlob(pid,key)'));
  assert.ok(upload.includes("error?.code!=='ASSET_INTEGRITY_FAILURE'"));
  assert.ok(upload.includes('verifiedRemoteAssets.has(cacheKey)'));
  assert.ok(upload.includes('verifiedRemoteAssets.add(currentUser.id'));
  assert.ok(download.includes('assetIntegrityError('));
  assert.ok(source.includes("code:'ASSET_INTEGRITY_FAILURE'"));
  assert.ok(download.includes('hashBlob(blob)!==key'));
});


test('Cloud save safely recognizes a retry after the server committed but the response was lost', () => {
  const start = source.indexOf('async function saveCloud(options={})');
  const end = source.indexOf('\nasync function restoreCloud', start);
  assert.ok(start >= 0 && end > start);
  const save = source.slice(start, end);

  const revisionConflict = save.indexOf('if(previous&&previous.revision!==revision)');
  const sameSnapshot = save.indexOf('previous.document?.syncHash===syncHash', revisionConflict);
  const linkRefresh = save.indexOf('revision:previous.revision,syncHash,savedAt:Date.now(),dirty:false', sameSnapshot);
  const retryReturn = save.indexOf('return true;', linkRefresh);
  const assetUpload = save.indexOf('for(const item of preparedAssets)await uploadBlob(pid,item.blob)');
  const documentWrite = save.indexOf("await api('/v1/projects/'+pid,{method:'PUT'");

  assert.ok(revisionConflict >= 0);
  assert.ok(sameSnapshot > revisionConflict);
  assert.ok(linkRefresh > sameSnapshot);
  assert.ok(retryReturn > linkRefresh);
  assert.ok(retryReturn < assetUpload, 'retry must not upload assets again after matching the committed snapshot');
  assert.ok(retryReturn < documentWrite, 'retry must not write the project document a second time');
});
