(() => {
'use strict';
const API='/cloud-api';
const LINK_KEY='pstudio-cloud-link-v1', CHUNK=1500000, MAX_ARCHIVE=64*1024*1024;
let csrf='', busy=false, selectedId='', currentUser=null, oauthTicket='';
const byId=id=>document.getElementById(id);
const status=value=>{const n=byId('pstudio-cloud-status');if(n){n.textContent=String(value||'');n.hidden=!value;}};
const linkState=()=>{try{return JSON.parse(localStorage.getItem(LINK_KEY)||'{}')||{};}catch(_){return {};}};
const saveLink=value=>localStorage.setItem(LINK_KEY,JSON.stringify(value));
async function api(path,options={}){
 const headers=new Headers(options.headers||{});
 if(options.json!==undefined){headers.set('Content-Type','application/json');options.body=JSON.stringify(options.json);delete options.json;}
 if(['POST','PUT','DELETE'].includes(String(options.method||'GET').toUpperCase())&&csrf)headers.set('X-CSRF-Token',csrf);
 const response=await fetch(API+path,{...options,headers,credentials:'include',cache:'no-store'});
 const type=response.headers.get('content-type')||'';
 const data=type.includes('application/json')?await response.json():await response.text();
 if(!response.ok){
  const code=data&&typeof data==='object'?data.error:'';
  const messages={
   OAUTH_TICKET_INVALID:'登録手続きの有効期限が切れました。外部アカウント認証からやり直してください。',
   RATE_LIMITED:'試行回数が上限に達しました。時間をおいて再試行してください。',
   EMAIL_PROVIDER_NOT_CONFIGURED:'送信元メールサービスが未設定です。認証メールを送信するには、送信元メール設定が必要です。',
   EMAIL_DELIVERY_FAILED:'認証メールを送信できませんでした。しばらくしてから認証メールを再送してください。',
   EMAIL_QUOTA_EXCEEDED:'本日のメール送信上限に達しました。時間をおいてから再送してください。',
   ACCOUNT_EXISTS:'このメールアドレスは既に登録されています。ログインに切り替えてください。',
   EMAIL_NOT_VERIFIED:'メールアドレスの認証が完了していません。認証メールをご確認ください。',
   INVALID_EMAIL:'メールアドレスの形式を確認してください。',
   INVALID_JSON:'送信データを読み取れませんでした。ページを再読み込みしてください。',
   PASSWORD_POLICY:'パスワードは10〜128文字で設定してください。',
   INVALID_CREDENTIALS:'メールアドレスまたはパスワードが違います。',
   AUTHENTICATION_REQUIRED:'ログインしてください。',
   CSRF_VALIDATION_FAILED:'セキュリティ確認に失敗しました。ページを再読み込みしてやり直してください。',
   REGISTER_RATE_LIMIT:'登録の試行回数が上限に達しました。時間をおいてください。',
   REGISTER_ACCOUNT_CHECK:'アカウント情報を確認できませんでした。時間をおいて再試行してください。',
   REGISTER_PASSWORD_HASH:'パスワードの処理に失敗しました。時間をおいて再試行してください。',
   REGISTER_DATABASE_WRITE:'アカウント情報を保存できませんでした。時間をおいて再試行してください。',
   REGISTER_EMAIL_SEND:'認証メールを送信できませんでした。認証メールを再送してください。',
   REVISION_CONFLICT:'クラウド側で更新されています。先に最新データを読み込んでください。',
   PROJECT_DOCUMENT_TOO_LARGE:'プロジェクト情報が大きすぎます。画像・音声を整理してください。',
   RATE_LIMITED:'試行回数の上限です。しばらく待ってください。'
  };
  throw new Error(messages[code]||('クラウドAPIエラー: '+(code||response.status)));
 }
 return data;
}
function setBusy(value){busy=!!value;document.querySelectorAll('[data-pstudio-cloud-action]').forEach(n=>n.disabled=busy);}
async function run(fn){if(busy)return;setBusy(true);status('処理中...');try{await fn();}catch(e){status(e.message||String(e));console.error('[PStudio Cloud]',e);}finally{setBusy(false);}}
const base64=buffer=>{const b=new Uint8Array(buffer);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,Math.min(i+32768,b.length)));return btoa(s);};
async function hashBlob(blob){const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return 'a'+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}
async function uploadBlob(pid,key,blob){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>50*1024*1024)throw new Error('アセットは1バイト以上50 MB以下にしてください。');
 const path='/v1/projects/'+pid+'/assets/'+key, count=Math.ceil(blob.size/CHUNK);
 let manifest=null;try{manifest=await api(path);}catch(_){}
 if(!manifest||manifest.complete!==true||manifest.size!==blob.size){
  await api(path,{method:'PUT',json:{size:blob.size,chunkCount:count,contentType:blob.type||'application/octet-stream'}});
  for(let i=0;i<count;i++)await api(path+'/'+i,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:blob.slice(i*CHUNK,Math.min(blob.size,(i+1)*CHUNK))});
 }
}
async function downloadBlob(pid,key){
 const path='/v1/projects/'+pid+'/assets/'+key, m=await api(path);
 if(!m.complete||m.uploadedChunks!==m.chunkCount)throw new Error('アップロード未完了のアセットがあります。');
 const parts=[];
 for(let i=0;i<m.chunkCount;i++){const r=await fetch(API+path+'/'+i,{credentials:'include',cache:'no-store'});if(!r.ok)throw new Error('アセット取得失敗: '+r.status);parts.push(await r.arrayBuffer());}
 return new Blob(parts,{type:m.contentType||'application/octet-stream'});
}
async function snapshot(){
 if(window.PStudioEngine?.isRunning?.())throw new Error('Playを停止してから同期してください。');
 if(typeof saveActiveProjectFile==='function')saveActiveProjectFile(false);
 if(typeof persistProject==='function')persistProject();
 return {files:JSON.parse(JSON.stringify(projectFiles)),assets:JSON.parse(JSON.stringify(projectAssets)),objects:JSON.parse(JSON.stringify(sceneObjects)),environment:JSON.parse(JSON.stringify(sceneEnvironment)),tileMaps:window.PStudio2D?.serializeTileMaps?.()||[],active:activeProjectFile};
}
async function saveCloud(){
 const snap=await snapshot(), saved=linkState();let pid=saved.projectId||'', revision=Number(saved.revision)||0;
 if(pid){try{const old=await api('/v1/projects/'+pid);if(old.revision!==revision)throw new Error('クラウド側で別の更新が検出されました。先に最新プロジェクトを復元してください。');}catch(e){if(String(e.message||e).includes('PROJECT_NOT_FOUND')){pid='';revision=0;}else throw e;}}
 if(!pid){const created=await api('/v1/projects',{method:'POST',json:{name:'PStudio Project',document:{format:'pstudio-cloud-project',version:1,files:{},assets:[],objects:[],environment:{preset:'day'},tileMaps:[],active:'main.ps',cloudAssetKeys:{},binaryAssets:[]}}});pid=created.id;revision=created.revision;}
 const keys={}, binaryAssets=[];let totalAssetBytes=0;
 for(const asset of snap.assets){
  if(!asset||typeof asset.name!=='string')continue;
  let blob=null;
  if(asset.kind==='model'){blob=await window.PStudioAssetStore?.get?.(asset.name);if(!blob)throw new Error('モデル「'+asset.name+'」のローカルデータがありません。');}
  else if(typeof asset.data==='string'&&asset.data.startsWith('data:')){const r=await fetch(asset.data);if(!r.ok)throw new Error('画像・音声データを読み取れません。');blob=await r.blob();}
  if(!blob)continue;
  totalAssetBytes+=blob.size;if(totalAssetBytes>45*1024*1024)throw new Error('このクラウド復元経路ではアセット合計45 MBまでです。ローカルバックアップを保持してください。');
  const key=await hashBlob(blob);await uploadBlob(pid,key,blob);
  keys[asset.name]={key,type:blob.type||asset.mime||'application/octet-stream',size:blob.size,kind:asset.kind};
  if(asset.kind==='model')binaryAssets.push({name:asset.name,key});
  if(typeof asset.data==='string'&&asset.data.startsWith('data:'))delete asset.data;
 }
 const documentData={format:'pstudio-cloud-project',version:1,...snap,assets:snap.assets,cloudAssetKeys:keys,binaryAssets};
 const updated=await api('/v1/projects/'+pid,{method:'PUT',json:{document:documentData,revision}});
 saveLink({projectId:pid,revision:updated.revision,savedAt:Date.now()});selectedId=pid;
 status('クラウドに保存しました。');await refreshProjects();
}
async function restoreCloud(pid){
 if(window.PStudioEngine?.isRunning?.())throw new Error('Playを停止してから復元してください。');
 const result=await api('/v1/projects/'+pid), doc=result.document;
 if(!doc||doc.format!=='pstudio-cloud-project'||doc.version!==1)throw new Error('未対応のクラウドプロジェクト形式です。');
 const assets=JSON.parse(JSON.stringify(doc.assets||[])), binaryAssets=[];
 for(const asset of assets){
  const remote=doc.cloudAssetKeys?.[asset.name];if(!remote?.key)continue;
  const blob=await downloadBlob(pid,remote.key);
  if(blob.size!==remote.size)throw new Error('アセットサイズが一致しません: '+asset.name);
  if(asset.kind==='model')binaryAssets.push({name:asset.name,type:blob.type,size:blob.size,data:base64(await blob.arrayBuffer())});
  else asset.data='data:'+(blob.type||remote.type)+';base64,'+base64(await blob.arrayBuffer());
 }
 const archive={format:'pstudio-project',version:1,createdAt:new Date().toISOString(),project:{files:doc.files,assets,objects:doc.objects,environment:doc.environment,tileMaps:doc.tileMaps||[],active:doc.active},binaryAssets};
 const file=new File([JSON.stringify(archive)],'PStudio-Cloud-Restore.pstudio',{type:'application/vnd.pstudio.project+json'});
 if(file.size>MAX_ARCHIVE)throw new Error('復元データが64 MBを超えています。');
 if(typeof importProjectBackup!=='function')throw new Error('PStudioの復元機能が見つかりません。');
 const restored=await importProjectBackup(file);
 if(restored!==true)throw new Error('復元はキャンセルされたか、失敗しました。ローカルデータは変更されていません。');
 saveLink({projectId:pid,revision:result.revision,restoredAt:Date.now()});status('クラウドプロジェクトを読み込みました。');
}
async function refreshProjects(){
 const data=await api('/v1/projects'), select=byId('pstudio-cloud-project-list');if(!select)return;
 const preferred=selectedId||linkState().projectId||'';select.replaceChildren();
 for(const p of data.projects||[]){const o=document.createElement('option');o.value=p.id;o.textContent=p.name+'（'+new Date(p.updated_at*1000).toLocaleString()+'）';select.appendChild(o);}
 if(preferred&&[...select.options].some(o=>o.value===preferred))select.value=preferred;
 selectedId=select.value||'';
}
function showUser(user){
 currentUser=user||null;
 const signed=!!user;
 byId('pstudio-cloud-auth')?.toggleAttribute('hidden',signed);
 byId('pstudio-cloud-workspace')?.toggleAttribute('hidden',!signed);
 const label=byId('pstudio-cloud-user');if(label)label.textContent=signed?user.email:'';
 const trigger=byId('pstudio-account-trigger');if(trigger){trigger.classList.toggle('is-authenticated',signed);if(signed){const label=String(user.displayName||user.email||'P').trim();trigger.innerHTML=user.avatarUrl?'<img alt="" referrerpolicy="no-referrer">':'<span class="pstudio-avatar-fallback"></span>';const img=trigger.querySelector('img');if(img)img.src=user.avatarUrl;const fallback=trigger.querySelector('.pstudio-avatar-fallback');if(fallback)fallback.textContent=(label[0]||'P').toUpperCase();trigger.title=label;}else{trigger.textContent='ログイン';trigger.title='ログイン';}trigger.setAttribute('aria-label',signed?'アカウントメニューを開く':'ログイン');trigger.setAttribute('aria-haspopup',signed?'menu':'dialog');}
}
async function refreshSession(){
 let d;
 try{d=await api('/v1/auth/me');}
 catch(_){csrf='';showUser(null);return false;}
 csrf=d.csrfToken||'';
 showUser(d.user);
 try{await refreshProjects();}
 catch(error){status('ログインは完了していますが、プロジェクト一覧を取得できませんでした。'+(error.message||''));}
 return true;
}
function panel(){
 if(byId('pstudio-account-dialog'))return;
 const style=document.createElement('style');
 style.textContent=`
 .pstudio-account-backdrop{position:fixed;inset:0;z-index:10040;display:grid;place-items:center;padding:20px;background:#080b10c9;backdrop-filter:blur(8px)}
 .pstudio-account-backdrop[hidden]{display:none}
 .pstudio-account-dialog{position:relative;width:min(520px,100%);max-height:min(780px,calc(100dvh - 40px));overflow:auto;border:1px solid #3b4655;border-radius:16px;background:linear-gradient(160deg,#202833 0%,#151b24 58%);color:#edf2f8;box-shadow:0 28px 90px #000a;font:14px/1.55 Inter,ui-sans-serif,system-ui,sans-serif}
 .pstudio-account-head{display:flex;align-items:center;justify-content:space-between;padding:22px 24px 18px;border-bottom:1px solid #35404e}
 .pstudio-account-brand{display:flex;align-items:center;gap:12px}.pstudio-account-mark{width:38px;height:38px;display:grid;place-items:center;border:1px solid #59616d;border-radius:10px;background:linear-gradient(145deg,#3a414b,#202630);font-size:18px;font-weight:800}
 .pstudio-account-eyebrow{font-size:10px;letter-spacing:.16em;color:#9eacbd;font-weight:700}.pstudio-account-title{margin:1px 0 0;font-size:19px;font-weight:750;letter-spacing:-.025em}
 .pstudio-account-close{width:34px;height:34px;border:1px solid #3c4857;border-radius:8px;background:#222c38;color:#dce5ef;font-size:18px}
 .pstudio-account-body{padding:22px 24px 24px}.pstudio-account-subtitle{margin:0 0 18px;color:#aebaca;font-size:12px}
 .pstudio-account-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin-bottom:18px;border:1px solid #34404e;border-radius:9px;background:#111720}
 .pstudio-account-tabs button{height:36px;border:0;border-radius:6px;background:transparent;color:#aab6c5;font-size:12px;font-weight:650}
 .pstudio-account-tabs button[aria-selected=true]{background:#303b49;color:#fff;box-shadow:0 1px 3px #0005}
 .pstudio-account-dialog label{display:block;margin:13px 0 6px;color:#c5cfdb;font-size:12px;font-weight:600}
 .pstudio-account-dialog input,.pstudio-account-dialog select{width:100%;height:42px;padding:0 12px;border:1px solid #3b4858;border-radius:8px;background:#10161e;color:#f1f5f9;font-size:13px}
 .pstudio-account-dialog input::placeholder{color:#687789}.pstudio-account-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
 .pstudio-account-actions button{min-height:38px;padding:0 13px;border:1px solid #465466;border-radius:8px;background:#293544;color:#edf2f8;font-size:12px;font-weight:650}
 .pstudio-account-actions .primary{border-color:#f1f5f9;background:#e7e9ed;color:#171b22}
 .pstudio-account-primary{display:flex;width:100%;height:42px;margin-top:18px;align-items:center;justify-content:center;border:1px solid #f4f4f5;border-radius:8px;background:#e8eaed;color:#17191e;font-size:13px;font-weight:750;letter-spacing:.01em;box-shadow:0 1px 2px #0003;transition:background .14s ease,transform .14s ease}
 .pstudio-account-primary:hover{background:#fff;color:#090b0f}.pstudio-account-primary:active{transform:translateY(1px)}.pstudio-account-primary:disabled{opacity:.62}
 .pstudio-account-resend{display:block;margin:10px 0 0 auto;padding:2px 0;border:0;background:transparent;color:#b8c4d2;font-size:11px;font-weight:600;text-decoration:underline;text-decoration-color:#657386;text-underline-offset:3px}
 .pstudio-account-resend:hover{color:#fff}
 .pstudio-account-divider{height:1px;margin:22px 0;background:#35404e}
 .pstudio-account-section-title{margin:0 0 5px;font-size:14px;font-weight:700}.pstudio-account-muted{margin:0;color:#9eacbd;font-size:11px}
 .pstudio-account-user{margin:12px 0;padding:11px 12px;border:1px solid #354354;border-radius:9px;background:#111923;color:#e4ebf3;font-size:12px;overflow-wrap:anywhere}
 .pstudio-social{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:14px}.pstudio-social[hidden],.pstudio-social button[hidden]{display:none!important}.pstudio-social button{height:44px;display:grid;place-items:center;border:1px solid #3b4858;border-radius:9px;background:#141b25;color:#e8edf5;font-size:19px;transition:background .15s,border-color .15s}.pstudio-social button svg{width:21px;height:21px}.pstudio-social button:hover{background:#263241;border-color:#65758a}.pstudio-social button:focus-visible{outline:2px solid #aebed2;outline-offset:2px}.pstudio-social button:disabled{opacity:.45;cursor:not-allowed}
 .pstudio-account-trigger{width:auto;height:36px;min-width:0;padding:0 14px!important;border-radius:8px!important;overflow:hidden}.pstudio-account-trigger.is-authenticated{width:34px;height:34px;min-width:34px;padding:0!important;border-radius:50%!important}.pstudio-account-trigger img{width:100%;height:100%;object-fit:cover;border-radius:50%}.pstudio-account-trigger .pstudio-avatar-fallback{font-size:13px;font-weight:800}
 .pstudio-account-menu{position:fixed;z-index:10050;min-width:210px;padding:7px;border:1px solid #3b4655;border-radius:12px;background:#171e28;color:#edf2f8;box-shadow:0 16px 45px #0009}.pstudio-account-menu[hidden]{display:none}.pstudio-account-menu button{width:100%;display:flex;align-items:center;gap:9px;padding:10px;border:0;border-radius:7px;background:transparent;color:inherit;text-align:left;font-size:12px}.pstudio-account-menu button:hover{background:#2a3543}.pstudio-account-menu .danger{color:#f1a4a4}.pstudio-account-menu-head{padding:9px 10px 11px;border-bottom:1px solid #35404e;margin-bottom:5px;overflow-wrap:anywhere;font-size:12px;font-weight:650}
 .pstudio-account-status{margin:0 0 14px;padding:10px 12px;border:1px solid #394657;border-radius:8px;background:#111923;color:#cbd5e1;font-size:12px;overflow-wrap:anywhere}
 .pstudio-account-note{margin:12px 0 0;color:#8f9daf;font-size:11px;line-height:1.6}
 .pstudio-account-dialog [hidden]{display:none!important}
 @media(max-width:520px){.pstudio-account-backdrop{padding:10px;align-items:end}.pstudio-account-dialog{max-height:calc(100dvh - 20px);border-radius:15px 15px 10px 10px}.pstudio-account-head{padding:17px 18px 14px}.pstudio-account-body{padding:18px}.pstudio-account-title{font-size:17px}}
 @media(prefers-reduced-motion:no-preference){.pstudio-account-dialog{animation:pstudio-account-in .18s ease-out}@keyframes pstudio-account-in{from{opacity:0;transform:translateY(8px) scale(.99)}to{opacity:1;transform:none}}}
 .pstudio-account-trigger{display:inline-flex!important;align-items:center;justify-content:center}
 `;
 document.head.appendChild(style);
 const backdrop=document.createElement('div');backdrop.className='pstudio-account-backdrop';backdrop.id='pstudio-account-dialog';backdrop.hidden=true;
 backdrop.innerHTML='<section class="pstudio-account-dialog" role="dialog" aria-modal="true" aria-labelledby="pstudio-account-title">'+
 '<header class="pstudio-account-head"><div class="pstudio-account-brand"><div class="pstudio-account-mark" aria-hidden="true">P</div><div><div class="pstudio-account-eyebrow">PSTUDIO</div><h2 class="pstudio-account-title" id="pstudio-account-title">アカウント</h2></div></div><button class="pstudio-account-close" id="pstudio-account-close" type="button" aria-label="閉じる">×</button></header>'+
 '<div class="pstudio-account-body">'+
 '<div class="pstudio-account-status" id="pstudio-cloud-status" role="status" aria-live="polite" hidden></div>'+
 '<section id="pstudio-cloud-auth"><p class="pstudio-account-subtitle">PStudioのアカウントでサインインして、プロジェクトを複数の環境で利用できます。</p>'+
 '<div class="pstudio-account-tabs" role="tablist" aria-label="アカウント操作"><button id="pstudio-account-login-tab" type="button" role="tab" aria-selected="true">ログイン</button><button id="pstudio-account-register-tab" type="button" role="tab" aria-selected="false">新規登録</button></div>'+
 '<button class="pstudio-account-resend" id="pstudio-cloud-resend" type="button">認証メールを再送</button>'+
 '<form id="pstudio-account-form"><label for="pstudio-cloud-email">メールアドレス</label><input id="pstudio-cloud-email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required><label for="pstudio-cloud-password">パスワード</label><input id="pstudio-cloud-password" type="password" autocomplete="current-password" minlength="10" maxlength="128" placeholder="10〜128文字" required><button class="pstudio-account-primary" id="pstudio-cloud-login" data-pstudio-cloud-action type="submit">ログイン</button></form>'+
 '<div class="pstudio-social" aria-label="外部アカウントでログイン">'+
 '<button type="button" data-pstudio-oauth="google" aria-label="Googleでログイン" title="Google"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v2.77h3.87c2.27-2.09 3.57-5.17 3.57-8.41Z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.87-3c-1.07.72-2.44 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.09A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.27a12 12 0 0 0 0 10.76l4-3.09Z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.81l3.44-3.44A11.52 11.52 0 0 0 12 0 12 12 0 0 0 1.27 6.62l4 3.09C6.22 6.86 8.87 4.75 12 4.75Z"/></svg></button>'+
 '<button type="button" data-pstudio-oauth="x" aria-label="Xでログイン" title="X"><b>𝕏</b></button>'+
 '<button type="button" data-pstudio-oauth="github" aria-label="GitHubでログイン" title="GitHub"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.92.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.12-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.03.75 2.08v3.09c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg></button>'+
 '<button type="button" data-pstudio-oauth="discord" aria-label="Discordでログイン" title="Discord"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#7289da" d="M19.7 5.1a18 18 0 0 0-4.4-1.4l-.5 1a16.7 16.7 0 0 0-5.6 0l-.5-1a18 18 0 0 0-4.4 1.4C1.5 9.2.7 13.2 1.1 17.2a18 18 0 0 0 5.4 2.7l1.2-2a11 11 0 0 1-1.9-.9l.5-.4a12.8 12.8 0 0 0 11.4 0l.5.4a11 11 0 0 1-1.9.9l1.2 2a18 18 0 0 0 5.4-2.7c.5-4.7-.8-8.7-3.2-12.1ZM8.8 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.4 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg></button>'+
 '</div>'+
 '</section>'+
 '<section id="pstudio-cloud-workspace" hidden><p class="pstudio-account-section-title">アカウントにログイン中</p><div class="pstudio-account-user" id="pstudio-cloud-user"></div><div class="pstudio-account-divider"></div><p class="pstudio-account-section-title">プロジェクト同期</p><p class="pstudio-account-muted">PStudio Cloudに保存したプロジェクトを管理します。</p><label for="pstudio-cloud-project-list">保存済みプロジェクト</label><select id="pstudio-cloud-project-list"></select><div class="pstudio-account-actions"><button class="primary" id="pstudio-cloud-save" data-pstudio-cloud-action type="button">現在のプロジェクトを保存</button><button id="pstudio-cloud-restore" data-pstudio-cloud-action type="button">選択したプロジェクトを復元</button><button id="pstudio-cloud-refresh" data-pstudio-cloud-action type="button">一覧を更新</button></div></section>'+
 '</div></section>';
 document.body.appendChild(backdrop);
 const menu=document.createElement('div');menu.className='pstudio-account-menu';menu.id='pstudio-account-menu';menu.hidden=true;menu.setAttribute('role','menu');menu.innerHTML='<div class="pstudio-account-menu-head" id="pstudio-account-menu-user"></div><button type="button" role="menuitem" id="pstudio-account-menu-settings">アカウント設定</button><button type="button" role="menuitem" class="danger" id="pstudio-account-menu-logout">ログアウト</button>';document.body.appendChild(menu);
 const trigger=document.createElement('button');trigger.type='button';trigger.className='header-action primary pstudio-account-trigger';trigger.id='pstudio-account-trigger';trigger.textContent='ログイン';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','pstudio-account-dialog');
 trigger.addEventListener('click',()=>{if(currentUser){const r=trigger.getBoundingClientRect();menu.style.top=Math.min(window.innerHeight-150,r.bottom+8)+'px';menu.style.left=Math.max(8,Math.min(window.innerWidth-220,r.right-210))+'px';byId('pstudio-account-menu-user').textContent=currentUser.displayName||currentUser.email||'PStudio アカウント';menu.hidden=!menu.hidden;}else{backdrop.hidden=false;refreshSession();}});
 document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&e.target!==trigger)menu.hidden=true;});
 byId('pstudio-account-menu-settings').addEventListener('click',()=>{menu.hidden=true;backdrop.hidden=false;refreshSession();});
 byId('pstudio-account-menu-logout').addEventListener('click',()=>run(async()=>{menu.hidden=true;await api('/v1/auth/logout',{method:'POST'});csrf='';showUser(null);setMode('login');status('ログアウトしました。');}));
 document.querySelector('.mobile-menu')?.after(trigger);
 const close=()=>{backdrop.hidden=true;};
 byId('pstudio-account-close').addEventListener('click',close);
 backdrop.addEventListener('click',e=>{if(e.target===backdrop)close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!backdrop.hidden)close();});
 const loginTab=byId('pstudio-account-login-tab'),registerTab=byId('pstudio-account-register-tab'),submit=byId('pstudio-cloud-login'),password=byId('pstudio-cloud-password'),resend=byId('pstudio-cloud-resend');
 let mode='login';
 const setMode=next=>{if(oauthTicket)return;mode=next==='register'?'register':'login';const registering=mode==='register';password.minLength=10;password.placeholder='10〜128文字';loginTab.setAttribute('aria-selected',String(!registering));registerTab.setAttribute('aria-selected',String(registering));submit.textContent=registering?'アカウントを作成':'ログイン';password.autocomplete=registering?'new-password':'current-password';resend.hidden=false;const social=backdrop.querySelector('.pstudio-social');if(social)social.setAttribute('aria-label',registering?'外部アカウントで新規登録':'外部アカウントでログイン');backdrop.querySelectorAll('[data-pstudio-oauth]').forEach(button=>{const provider=button.dataset.pstudioOauth,label=({google:'Google',github:'GitHub',x:'X',discord:'Discord'})[provider]||provider;button.setAttribute('aria-label',label+(registering?'で新規登録':'でログイン'));button.title=label+(registering?'で新規登録':'でログイン');});};
 loginTab.addEventListener('click',()=>setMode('login'));registerTab.addEventListener('click',()=>setMode('register'));
 byId('pstudio-cloud-resend').addEventListener('click',()=>run(async()=>{const email=byId('pstudio-cloud-email').value.trim();if(!email)throw new Error('メールアドレスを入力してください。');await api('/v1/auth/resend-verification',{method:'POST',json:{email}});status('認証が必要なアカウントの場合、確認メールを再送しました。受信トレイをご確認ください。');}));
 byId('pstudio-account-form').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
  const credentials={email:byId('pstudio-cloud-email').value.trim(),password:password.value};
  if(oauthTicket){
   await api('/v1/auth/oauth/complete-registration',{method:'POST',json:{ticket:oauthTicket,email:credentials.email}});
   oauthTicket='';password.required=true;password.hidden=false;if(password.previousElementSibling)password.previousElementSibling.hidden=false;
   backdrop.querySelector('.pstudio-social').hidden=false;submit.textContent=mode==='register'?'アカウントを作成':'ログイン';
   status('確認メールを送信しました。メールアドレスを確認してからログインしてください。');return;
  }
  if(mode==='register'){
   await api('/v1/auth/register',{method:'POST',json:credentials});
   status('登録リクエストを受け付けました。認証メールの送信状況をご確認ください。');
  }else{
   const d=await api('/v1/auth/login',{method:'POST',json:credentials});
   csrf=d.csrfToken||'';showUser(d.user);await refreshProjects();status('ログインしました。');
  }
 });});
 byId('pstudio-cloud-save').addEventListener('click',()=>run(saveCloud));
 byId('pstudio-cloud-restore').addEventListener('click',()=>run(async()=>{const id=byId('pstudio-cloud-project-list').value;if(!id)throw new Error('復元するプロジェクトを選択してください。');await restoreCloud(id);}));
 byId('pstudio-cloud-refresh').addEventListener('click',()=>run(refreshProjects));

 byId('pstudio-cloud-project-list').addEventListener('change',e=>selectedId=e.target.value||'');
 backdrop.querySelectorAll('[data-pstudio-oauth]').forEach(button=>button.addEventListener('click',()=>{const provider=button.dataset.pstudioOauth;const intent=mode==='register'?'register':'login';const params=new URLSearchParams({return_to:window.location.origin,intent});window.location.assign(API+'/v1/auth/oauth/'+encodeURIComponent(provider)+'?'+params.toString());}));
 loadOAuthProviders();
 setMode(new URLSearchParams(window.location.search).get('intent'));
}
async function loadOAuthProviders(){
 const container=document.querySelector('.pstudio-social');if(!container)return;
 const buttons=[...container.querySelectorAll('[data-pstudio-oauth]')];
 let available=['google','github'];
 try{const result=await api('/v1/auth/providers');if(Array.isArray(result.providers))available=result.providers;}
 catch(_){}
 buttons.forEach(button=>{
  const provider=button.dataset.pstudioOauth,configured=available.includes(provider);
  button.hidden=!configured;
  button.disabled=!configured;
  button.setAttribute('aria-disabled',String(!configured));
 });
 container.hidden=!buttons.some(button=>!button.hidden);
}
async function init(){panel();const params=new URLSearchParams(window.location.search),result=params.get('pstudio_oauth');let fragment=new URLSearchParams(window.location.hash.replace(/^#/,'')),exchangeCode=fragment.get('pstudio_oauth_code'),exchangeError='',exchangeSucceeded=false;if(exchangeCode){fragment.delete('pstudio_oauth_code');const remaining=fragment.toString();history.replaceState({},document.title,window.location.pathname+window.location.search+(remaining?'#'+remaining:''));try{await api('/v1/auth/oauth/exchange',{method:'POST',json:{code:exchangeCode}});exchangeSucceeded=true;}catch(error){exchangeError=error.message||'セッションの受け渡しに失敗しました。';}}const sessionReady=await refreshSession();if(result||exchangeCode){const backdrop=byId('pstudio-account-dialog');if(backdrop)backdrop.hidden=false;const error=params.get('oauth_error')||'';if(result==='email_required'){const ticket=params.get('ticket')||'';const email=byId('pstudio-cloud-email'),password=byId('pstudio-cloud-password'),submit=byId('pstudio-cloud-login'),social=backdrop?.querySelector('.pstudio-social');oauthTicket=ticket;setMode('register');email.required=true;email.value='';email.focus();password.required=false;password.hidden=true;if(password.previousElementSibling)password.previousElementSibling.hidden=true;if(social)social.hidden=true;submit.textContent='確認メールを送信';status('この外部アカウントからメールアドレスを取得できませんでした。確認メールを受け取れるアドレスを入力してください。');params.delete('pstudio_oauth');params.delete('ticket');params.delete('provider');const q=params.toString();history.replaceState({},document.title,window.location.pathname+(q?'?'+q:''));return;}const messages={invalid_email:'メールアドレスの形式を確認してください。',email_not_verified:'メールアドレスの確認が完了していません。確認メールをご確認ください。',email_delivery_failed:'確認メールを送信できませんでした。ログイン画面から認証メールを再送してください。',email_quota_exceeded:'本日のメール送信上限に達しました。時間をおいてから認証メールを再送してください。',account_not_found:'このGoogle・GitHubアカウントはまだ登録されていません。新規登録に切り替えてください。',account_exists:'このGoogle・GitHubアカウントは既に登録されています。ログインに切り替えてください。',email_exists:'このメールアドレスは既に使用されています。ログインするか、別のアカウントを使用してください。',invalid_state:'認証状態を確認できませんでした。ログインを最初からやり直してください。',provider_denied:'プロバイダー側でログインがキャンセルされました。',token_exchange_failed:'認証コードをトークンに交換できませんでした。OAuth設定を確認してください。',client_credentials_invalid:'OAuth Client IDまたはClient Secretが拒否されました。Cloudflare Workerの登録値を確認してください。',redirect_uri_mismatch:'OAuth Callback URLが一致しません。プロバイダー側とCloudflare WorkerのURLを照合してください。',authorization_code_invalid:'認証コードが無効または期限切れです。ログインを最初からやり直してください。',provider_rejected:'プロバイダーがトークン交換を拒否しました。OAuthアプリ設定を確認してください。',profile_failed:'プロバイダーからアカウント情報を取得できませんでした。必要な権限を確認してください。',database_error:'アカウント情報の保存に失敗しました。時間をおいて再試行してください。'};if(result==='verification_sent')status('新規登録を受け付けました。入力したメールアドレスに確認リンクを送信しました。メールを確認してからログインしてください。');else if(exchangeSucceeded&&sessionReady)status('外部アカウントでログインしました。');else if(exchangeError)status('外部ログイン後のセッション確立に失敗しました。'+exchangeError);else if(result==='exchange')status('ログイン引き継ぎコードを確認できません。最初からやり直してください。');else if(result==='success')status(sessionReady?'外部アカウントでログインしました。':'ログインセッションを確認できません。もう一度ログインしてください。');else if(result==='not_configured')status('このログイン方法はまだ設定されていません。');else status(messages[error]||('外部アカウントでのログインに失敗しました。原因コード: '+(error||'unknown')));params.delete('pstudio_oauth');params.delete('provider');params.delete('oauth_error');const query=params.toString();history.replaceState({},document.title,window.location.pathname+(query?'?'+query:'')+window.location.hash);}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.PStudioCloud={apiOrigin:API,refreshSession,save:()=>run(saveCloud),refreshProjects:()=>run(refreshProjects)};
})();