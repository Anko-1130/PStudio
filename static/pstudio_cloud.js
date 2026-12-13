(() => {
'use strict';
const API='https://pstudio-cloud.sabu66641.workers.dev';
const LINK_KEY='pstudio-cloud-link-v1', CHUNK=1500000, MAX_ARCHIVE=64*1024*1024;
let csrf='', busy=false, selectedId='';
const byId=id=>document.getElementById(id);
const status=value=>{const n=byId('pstudio-cloud-status');if(n)n.textContent=String(value||'');};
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
   EMAIL_PROVIDER_NOT_CONFIGURED:'メール送信サービスが未設定です。送信元メール設定が必要です。',
   EMAIL_DELIVERY_FAILED:'認証メールを送信できませんでした。',
   EMAIL_NOT_VERIFIED:'メールアドレスの認証が完了していません。',
   PASSWORD_POLICY:'パスワードは12〜128文字で設定してください。',
   INVALID_CREDENTIALS:'メールアドレスまたはパスワードが違います。',
   AUTHENTICATION_REQUIRED:'ログインしてください。',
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
 const signed=!!user;
 byId('pstudio-cloud-auth')?.toggleAttribute('hidden',signed);
 byId('pstudio-cloud-workspace')?.toggleAttribute('hidden',!signed);
 const label=byId('pstudio-cloud-user');if(label)label.textContent=signed?user.email:'';
}
async function refreshSession(){
 try{const d=await api('/v1/auth/me');csrf=d.csrfToken||'';showUser(d.user);await refreshProjects();}
 catch(_){showUser(null);}
}
function panel(){
 if(byId('pstudio-cloud-panel'))return;
 const style=document.createElement('style');
 style.textContent='.pstudio-cloud-panel{position:fixed;z-index:10050;right:14px;top:64px;width:min(390px,calc(100vw - 28px));max-height:calc(100dvh - 82px);overflow:auto;padding:16px;border:1px solid #59616d;border-radius:12px;background:#171d26;color:#edf2f8;box-shadow:0 18px 60px #000b;font:13px/1.5 system-ui,sans-serif}.pstudio-cloud-panel[hidden]{display:none}.pstudio-cloud-panel h2{margin:0 0 5px;font-size:16px}.pstudio-cloud-panel p{color:#aab6c5;font-size:11px}.pstudio-cloud-panel label{display:block;margin:10px 0 4px;color:#b8c4d2;font-size:11px}.pstudio-cloud-panel input,.pstudio-cloud-panel select{width:100%;height:36px;padding:7px 9px;border:1px solid #394657;border-radius:6px;background:#10151c;color:#edf2f8}.pstudio-cloud-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}.pstudio-cloud-actions button,.pstudio-cloud-close{padding:8px 10px;border:1px solid #536173;border-radius:6px;background:#293442;color:#edf2f8;font-size:11px}.pstudio-cloud-actions .primary{background:#e4e4e7;color:#17191e;font-weight:750}.pstudio-cloud-status,.pstudio-cloud-note{margin-top:12px;padding:9px;border:1px solid #394657;border-radius:6px;background:#10151c;color:#cbd5e1;font-size:11px;overflow-wrap:anywhere}.pstudio-cloud-note{background:#202833;color:#b8c4d2}';
 document.head.appendChild(style);
 const box=document.createElement('div');box.className='pstudio-cloud-panel';box.id='pstudio-cloud-panel';box.hidden=true;
 box.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><div><h2>PStudio Cloud</h2><p>アカウントとプロジェクト同期</p></div><button class="pstudio-cloud-close" id="pstudio-cloud-close" type="button">閉じる</button></div>'+
 '<section id="pstudio-cloud-auth"><label for="pstudio-cloud-email">メールアドレス</label><input id="pstudio-cloud-email" type="email" autocomplete="email" maxlength="254"><label for="pstudio-cloud-password">パスワード（12〜128文字）</label><input id="pstudio-cloud-password" type="password" autocomplete="current-password" minlength="12" maxlength="128"><div class="pstudio-cloud-actions"><button class="primary" id="pstudio-cloud-login" data-pstudio-cloud-action type="button">ログイン</button><button id="pstudio-cloud-register" data-pstudio-cloud-action type="button">新規登録</button></div><div class="pstudio-cloud-note">新規登録にはメール認証が必要です。送信元メールサービスが未設定の場合、登録は完了しません。</div></section>'+
 '<section id="pstudio-cloud-workspace" hidden><p>ログイン中：<strong id="pstudio-cloud-user"></strong></p><label for="pstudio-cloud-project-list">クラウドプロジェクト</label><select id="pstudio-cloud-project-list"></select><div class="pstudio-cloud-actions"><button class="primary" id="pstudio-cloud-save" data-pstudio-cloud-action type="button">現在のプロジェクトを保存</button><button id="pstudio-cloud-restore" data-pstudio-cloud-action type="button">選択したプロジェクトを復元</button><button id="pstudio-cloud-refresh" data-pstudio-cloud-action type="button">一覧を更新</button><button id="pstudio-cloud-logout" data-pstudio-cloud-action type="button">ログアウト</button></div></section>'+
 '<div class="pstudio-cloud-status" id="pstudio-cloud-status" role="status" aria-live="polite">Cloud API 接続準備完了</div><div class="pstudio-cloud-note">クラウド保存はローカル保存の代替ではありません。同期前にローカルバックアップを残してください。</div>';
 document.body.appendChild(box);
 const trigger=document.createElement('button');trigger.type='button';trigger.className='header-action';trigger.id='pstudio-cloud-trigger';trigger.textContent='Cloud';
 trigger.addEventListener('click',()=>{box.hidden=!box.hidden;if(!box.hidden)refreshSession();});
 document.querySelector('.project-backup-wrap')?.after(trigger);
 byId('pstudio-cloud-close').addEventListener('click',()=>box.hidden=true);
 byId('pstudio-cloud-login').addEventListener('click',()=>run(async()=>{
  const d=await api('/v1/auth/login',{method:'POST',json:{email:byId('pstudio-cloud-email').value.trim(),password:byId('pstudio-cloud-password').value}});
  csrf=d.csrfToken||'';showUser(d.user);await refreshProjects();status('ログインしました。');
 }));
 byId('pstudio-cloud-register').addEventListener('click',()=>run(async()=>{
  await api('/v1/auth/register',{method:'POST',json:{email:byId('pstudio-cloud-email').value.trim(),password:byId('pstudio-cloud-password').value}});
  status('認証メールを送信しました。メール内のリンクを開いてからログインしてください。');
 }));
 byId('pstudio-cloud-save').addEventListener('click',()=>run(saveCloud));
 byId('pstudio-cloud-restore').addEventListener('click',()=>run(async()=>{const id=byId('pstudio-cloud-project-list').value;if(!id)throw new Error('復元するプロジェクトを選択してください。');await restoreCloud(id);}));
 byId('pstudio-cloud-refresh').addEventListener('click',()=>run(refreshProjects));
 byId('pstudio-cloud-logout').addEventListener('click',()=>run(async()=>{await api('/v1/auth/logout',{method:'POST'});csrf='';showUser(null);status('ログアウトしました。');}));
 byId('pstudio-cloud-project-list').addEventListener('change',e=>selectedId=e.target.value||'');
}
function init(){panel();refreshSession();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.PStudioCloud={apiOrigin:API,refreshSession,save:()=>run(saveCloud),refreshProjects:()=>run(refreshProjects)};
})();