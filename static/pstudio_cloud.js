(() => {
'use strict';
const API='/cloud-api';
const LINK_KEY='pstudio-cloud-link-v1', OWNER_KEY='pstudio-cloud-owner-v1', LOCAL_PROJECT_KEY='pstudio-project-v2', SYNC_PAUSE_KEY='pstudio-cloud-sync-paused-v1';
const CHUNK=1500000, MAX_ARCHIVE=64*1024*1024, SYNC_DEBOUNCE_MS=1800;
let csrf='', busy=false, selectedId='', currentUser=null, oauthTicket='', showVerificationPanel=null, setAccountMode=null;
let cloudProjects=[], syncTimer=0, syncInFlight=null, syncPending=false, syncSuppressed=0, syncFailureCount=0, accountSyncReady=false, accountSwitchBlocked=false, syncDeletionPaused=false;
const verifiedRemoteAssets=new Set();
const byId=id=>document.getElementById(id);
const status=value=>{const n=byId('pstudio-cloud-status');if(n){n.textContent=String(value||'');n.hidden=!value;}};
const rawLinkState=()=>{try{return JSON.parse(localStorage.getItem(LINK_KEY)||'{}')||{};}catch(_){return {};}};
const linkState=()=>{const value=rawLinkState();return currentUser&&value.accountId===currentUser.id?value:{};};
const saveLink=value=>{if(!currentUser)throw new Error('ログイン状態を確認できません。');const next={...value,accountId:currentUser.id};localStorage.setItem(LINK_KEY,JSON.stringify(next));localStorage.setItem(OWNER_KEY,currentUser.id);};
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
   EMAIL_DELIVERY_FAILED:'認証コードを送信できませんでした。しばらくしてから再送してください.',
   EMAIL_QUOTA_EXCEEDED:'本日のメール送信上限に達しました。時間をおいてから再送してください.',
   INVALID_OR_EXPIRED_CODE:'認証コードが正しくないか、有効期限が切れています。再送して新しいコードを入力してください.',
   ALREADY_VERIFIED:'このメールアドレスは既に確認済みです。ログインしてください.',
   ACCOUNT_EXISTS:'このメールアドレスは既に登録されています。ログインに切り替えてください。',
   EMAIL_NOT_VERIFIED:'メールアドレスの確認がまだ完了していません。認証コードを再送して入力してください。',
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
   REGISTER_EMAIL_SEND:'認証コードを送信できませんでした。時間をおいて再送してください。',
   REVISION_CONFLICT:'クラウド側で更新されています。先に最新データを読み込んでください。',
   PROJECT_DOCUMENT_TOO_LARGE:'プロジェクト情報が大きすぎます。画像・音声を整理してください。',
   CLOUD_STORAGE_LIMIT:'Cloudアカウント全体の暫定保存上限180 MBに達しました。不要なCloudプロジェクトを削除してください。端末内データは保持されています。',
   PROJECT_LIMIT_REACHED:'Cloudプロジェクトはアカウントごとに最大20件です。不要なプロジェクトを削除してください。',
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
 if(!(blob instanceof Blob)||blob.size<1||blob.size>50*1024*1024)throw new Error('クラウド保存できるアセットは1バイト以上50 MB以下です。端末内の元データは保持されています。');
 const path='/v1/projects/'+pid+'/assets/'+key, count=Math.ceil(blob.size/CHUNK);
 let manifest=null;
 try{manifest=await api(path);}
 catch(error){if(!String(error.message||error).includes('ASSET_NOT_FOUND'))throw error;}
 if(manifest?.complete===true&&manifest.size===blob.size){
  const cacheKey=currentUser.id+':'+pid+':'+key;
  if(verifiedRemoteAssets.has(cacheKey))return;
  try{await downloadBlob(pid,key);verifiedRemoteAssets.add(cacheKey);return;}
  catch(error){if(error?.code!=='ASSET_INTEGRITY_FAILURE')throw error;}
 }
 await api(path,{method:'PUT',json:{size:blob.size,chunkCount:count,contentType:blob.type||'application/octet-stream'}});
 for(let i=0;i<count;i++)await api(path+'/'+i,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:blob.slice(i*CHUNK,Math.min(blob.size,(i+1)*CHUNK))});
 const verified=await api(path);
 if(verified.complete!==true||verified.size!==blob.size||verified.uploadedChunks!==count)throw new Error('アセットのアップロード完了を確認できませんでした。端末内の元データは保持されています。');
 verifiedRemoteAssets.add(currentUser.id+':'+pid+':'+key);
}
const assetIntegrityError=message=>Object.assign(new Error(message),{code:'ASSET_INTEGRITY_FAILURE'});
async function downloadBlob(pid,key){
 const path='/v1/projects/'+pid+'/assets/'+key, m=await api(path);
 if(!m.complete||m.uploadedChunks!==m.chunkCount||!Number.isSafeInteger(m.size)||m.size<1||m.size>50*1024*1024||m.chunkCount!==Math.ceil(m.size/CHUNK))throw assetIntegrityError('アセットの保存状態が不完全、または不正です。復元を中止しました。');
 const parts=[];let received=0;
 for(let i=0;i<m.chunkCount;i++){
  const r=await fetch(API+path+'/'+i,{credentials:'include',cache:'no-store'});
  if(r.status===404)throw assetIntegrityError('アセットのチャンクが欠落しています。再アップロードが必要です。');
  if(!r.ok)throw new Error('アセット取得失敗: '+r.status);
  const part=await r.arrayBuffer(),expected=i===m.chunkCount-1?m.size-i*CHUNK:CHUNK;
  if(part.byteLength!==expected)throw assetIntegrityError('アセットの一部が欠落または破損しています。復元を中止しました。');
  received+=part.byteLength;parts.push(part);
 }
 if(received!==m.size)throw assetIntegrityError('アセットの総サイズが一致しません。復元を中止しました。');
 const blob=new Blob(parts,{type:m.contentType||'application/octet-stream'});
 if(await hashBlob(blob)!==key)throw assetIntegrityError('アセットのSHA-256検証に失敗しました。破損を防ぐため復元しませんでした。');
 return blob;
}
async function snapshot(){
 if(window.PStudioEngine?.isRunning?.())throw new Error('Playを停止してから同期してください。');
 syncSuppressed++;
 try{
  if(typeof saveActiveProjectFile==='function'){if(saveActiveProjectFile(false)===false)throw new Error('端末内への保存に失敗したため、Cloud同期を中止しました。');}
  else if(typeof persistProject==='function'&&persistProject()===false)throw new Error('端末内への保存に失敗したため、Cloud同期を中止しました。');
  const assets=JSON.parse(JSON.stringify(projectAssets)),assetStorageMetadata={};
  for(const asset of assets){if(asset?.kind==='model'){const metadata=await window.PStudioAssetStore?.getMetadata?.(asset.name);if(metadata&&typeof metadata==='object')assetStorageMetadata[asset.name]=metadata;}}
  const language=localStorage.getItem('pstudio-language')||'ja';
  const overlays=window.PStudio3D?.getEditorOverlayVisibility?.()||(()=>{try{return JSON.parse(localStorage.getItem('pstudio-scene-overlays')||'null')||{grid:true,axes:false,origin:true};}catch(_){return {grid:true,axes:false,origin:true};}})();
  const sceneOverlays={grid:overlays.grid!==false,axes:overlays.axes===true,origin:overlays.origin!==false};
  return {files:JSON.parse(JSON.stringify(projectFiles)),assets,assetStorageMetadata,settings:{language:['ja','en','zh','es','fr','ko'].includes(language)?language:'ja',sceneOverlays},objects:JSON.parse(JSON.stringify(sceneObjects)),environment:JSON.parse(JSON.stringify(sceneEnvironment)),tileMaps:window.PStudio2D?.serializeTileMaps?.()||[],active:activeProjectFile};
 }finally{syncSuppressed--;}
}
async function saveCloud(options={}){
 const silent=options.silent===true,forceNew=options.forceNew===true;
 if(!currentUser)throw new Error('Cloudへの保存にはログインが必要です。通常のエディタ機能はそのまま利用できます。');
 if(accountSwitchBlocked)throw new Error('端末内データの所有アカウントが異なるため、自動保存を停止しています。先にローカルバックアップを作成してください。');
 if(syncDeletionPaused&&silent)throw new Error('Cloudプロジェクト削除後の自動同期を停止しています。保存または復元操作で再開してください。');
 const snap=await snapshot(), saved=forceNew?{}:linkState();let pid=saved.projectId||'', revision=Number(saved.revision)||0, previous=null;
 if(pid){try{previous=await api('/v1/projects/'+pid);}catch(e){if(String(e.message||e).includes('PROJECT_NOT_FOUND')){pid='';revision=0;previous=null;}else throw e;}}
 const keys={},binaryAssets=[],preparedAssets=[];let totalAssetBytes=0;
 for(const asset of snap.assets){
  if(!asset||typeof asset.name!=='string')throw new Error('アセット情報に不正な項目があります。同期を中止しました。');
  let blob=null;
  if(asset.kind==='model'){blob=await window.PStudioAssetStore?.get?.(asset.name);if(!blob)throw new Error('モデル「'+asset.name+'」の端末内データがありません。元データを削除せず同期を中止しました。');}
  else if(typeof asset.data==='string'&&asset.data.startsWith('data:')){const r=await fetch(asset.data);if(!r.ok)throw new Error('画像・音声データを読み取れません。');blob=await r.blob();}
  if(!blob)throw new Error('アセット「'+asset.name+'」の保存形式を確認できません。未対応データを省略せず同期を中止しました。');
  totalAssetBytes+=blob.size;if(totalAssetBytes>45*1024*1024)throw new Error('現在のCloud保存上限はプロジェクト内アセット合計45 MBです。端末内データは保持され、Cloud側は更新していません。');
  const key=await hashBlob(blob);
  keys[asset.name]={key,type:blob.type||asset.mime||'application/octet-stream',size:blob.size,kind:asset.kind};
  preparedAssets.push({key,blob});
  if(asset.kind==='model')binaryAssets.push({name:asset.name,key});
  if(typeof asset.data==='string'&&asset.data.startsWith('data:'))delete asset.data;
 }
 const documentData={format:'pstudio-cloud-project',version:1,...snap,assets:snap.assets,cloudAssetKeys:keys,binaryAssets};
 const syncHash=await hashBlob(new Blob([JSON.stringify(documentData)],{type:'application/json'}));
 documentData.syncHash=syncHash;
 const documentBytes=new TextEncoder().encode(JSON.stringify(documentData)).byteLength;
 if(documentBytes>1800000)throw new Error('Cloud保存できるプロジェクト情報は1.8 MBまでです。端末内データは保持されています。');
 if(previous&&previous.revision!==revision){
  if(previous.document?.syncHash===syncHash){saveLink({projectId:pid,revision:previous.revision,syncHash,savedAt:Date.now(),dirty:false});selectedId=pid;syncPending=false;syncFailureCount=0;if(!silent)status('前回のCloud保存は完了していました。保存状態を照合しました。');try{await refreshProjects();}catch(_){}return true;}
  throw new Error('別の端末でCloudデータが更新されています。未同期の端末データは変更せず、競合を解決するまで上書きしません。');
 }
 if(!pid){
  const created=await api('/v1/projects',{method:'POST',json:{name:'PStudio Project',document:{format:'pstudio-cloud-project',version:1,files:{},assets:[],objects:[],environment:{preset:'day'},tileMaps:[],active:'main.ps',cloudAssetKeys:{},binaryAssets:[]}}});
  pid=created.id;revision=created.revision;saveLink({projectId:pid,revision,dirty:true,createdAt:Date.now()});
 }
 for(const item of preparedAssets)await uploadBlob(pid,item.key,item.blob);
 const updated=await api('/v1/projects/'+pid,{method:'PUT',json:{document:documentData,revision}});
 saveLink({projectId:pid,revision:updated.revision,syncHash,savedAt:Date.now(),dirty:false});selectedId=pid;syncDeletionPaused=false;localStorage.removeItem(SYNC_PAUSE_KEY);
 const previousKeys=new Set(Object.values(previous?.document?.cloudAssetKeys||{}).map(item=>item?.key).filter(Boolean));
 const nextKeys=new Set(Object.values(keys).map(item=>item.key));
 for(const oldKey of previousKeys){if(!nextKeys.has(oldKey)){try{await api('/v1/projects/'+pid+'/assets/'+oldKey,{method:'DELETE'});}catch(error){console.warn('[PStudio Cloud] Replaced asset cleanup deferred:',error.message||error);}}}
 syncPending=false;syncFailureCount=0;
 if(!silent)status('クラウドに保存しました。');
 try{await refreshProjects();}catch(error){if(!silent)status('データはCloudに保存されましたが、プロジェクト一覧の更新に失敗しました。'+(error.message||''));}
 return true;
}
async function restoreCloud(pid,options={}){
 const silent=options.silent===true,automatic=options.automatic===true;
 if(!currentUser)throw new Error('Cloudデータの復元にはログインが必要です。');
 if(accountSwitchBlocked)throw new Error('端末内データの所有アカウントが異なります。データ保護のため、現在のアカウントへの切り替え復元を停止しています。');
 if(window.PStudioEngine?.isRunning?.())throw new Error('Playを停止してから復元してください。');
 const result=await api('/v1/projects/'+pid), doc=result.document;
 if(!doc||doc.format!=='pstudio-cloud-project'||doc.version!==1||!doc.files||!Array.isArray(doc.assets)||!Array.isArray(doc.objects)||!doc.environment||!Number.isInteger(result.revision))throw new Error('Cloudプロジェクトの構造またはバージョンが不正です。復元を中止しました。');
 const assets=JSON.parse(JSON.stringify(doc.assets||[])), binaryAssets=[];
 for(const asset of assets){
  const remote=doc.cloudAssetKeys?.[asset.name];if(!remote?.key)continue;
  const blob=await downloadBlob(pid,remote.key);
  if(blob.size!==remote.size)throw new Error('アセットサイズが一致しません: '+asset.name);
  if(asset.kind==='model')binaryAssets.push({name:asset.name,type:blob.type,size:blob.size,metadata:doc.assetStorageMetadata?.[asset.name]||null,data:base64(await blob.arrayBuffer())});
  else asset.data='data:'+(blob.type||remote.type)+';base64,'+base64(await blob.arrayBuffer());
 }
 const archive={format:'pstudio-project',version:1,createdAt:new Date().toISOString(),project:{files:doc.files,assets,objects:doc.objects,environment:doc.environment,tileMaps:doc.tileMaps||[],active:doc.active},binaryAssets};
 const file=new File([JSON.stringify(archive)],'PStudio-Cloud-Restore.pstudio',{type:'application/vnd.pstudio.project+json'});
 if(file.size>MAX_ARCHIVE)throw new Error('復元データが64 MBを超えています。端末内データを置き換えずに中止しました。');
 if(typeof importProjectBackup!=='function')throw new Error('PStudioの復元機能が見つかりません。');
 syncSuppressed++;
 let restored=false;
 try{restored=await importProjectBackup(file,{confirm:!automatic});}
 finally{syncSuppressed--;}
 if(restored!==true)throw new Error('復元はキャンセルされたか、失敗しました。端末内データを保持しています。');
 const restoredLanguage=doc.settings?.language;
 if(['ja','en','zh','es','fr','ko'].includes(restoredLanguage)){
  syncSuppressed++;
  try{if(typeof window.PStudioSetLanguage==='function'){if(window.PStudioSetLanguage(restoredLanguage)===false)localStorage.setItem('pstudio-language',restoredLanguage);}else localStorage.setItem('pstudio-language',restoredLanguage);}
  catch(languageError){console.warn('[PStudio Cloud] Language preference could not be applied:',languageError);try{localStorage.setItem('pstudio-language',restoredLanguage);}catch(_){}}
  finally{syncSuppressed--;}
 }
 const overlays=doc.settings?.sceneOverlays;
 if(overlays&&typeof overlays==='object'){
  syncSuppressed++;
  try{
   const values={grid:overlays.grid!==false,axes:overlays.axes===true,origin:overlays.origin!==false};
   if(typeof window.PStudio3D?.setEditorOverlayVisibility==='function')for(const [key,value] of Object.entries(values))window.PStudio3D.setEditorOverlayVisibility(key,value);
   else localStorage.setItem('pstudio-scene-overlays',JSON.stringify(values));
  }catch(overlayError){console.warn('[PStudio Cloud] Editor overlay preferences could not be applied:',overlayError);}
  finally{syncSuppressed--;}
 }
 saveLink({projectId:pid,revision:result.revision,restoredAt:Date.now(),savedAt:Date.now(),dirty:false});selectedId=pid;syncDeletionPaused=false;localStorage.removeItem(SYNC_PAUSE_KEY);
 if(!silent)status('Cloudプロジェクトを復元しました。');
 return true;
}
async function refreshProjects(){
 const data=await api('/v1/projects');cloudProjects=Array.isArray(data.projects)?data.projects:[];
 const select=byId('pstudio-cloud-project-list');if(!select)return;
 const preferred=selectedId||linkState().projectId||'';select.replaceChildren();
 for(const p of cloudProjects){const o=document.createElement('option');o.value=p.id;o.textContent=p.name+'（'+new Date(p.updated_at*1000).toLocaleString()+'）';select.appendChild(o);}
 if(preferred&&[...select.options].some(o=>o.value===preferred))select.value=preferred;
 selectedId=select.value||'';
}
async function deleteCloudProject(){
 if(!currentUser)throw new Error('Cloudプロジェクトの削除にはログインが必要です。');
 const pid=selectedId||byId('pstudio-cloud-project-list')?.value||'';
 if(!pid)throw new Error('削除するCloudプロジェクトを選択してください。');
 const project=cloudProjects.find(item=>item.id===pid);
 const name=project?.name||'選択したプロジェクト';
 const confirmText='Cloud上の「'+name+'」を削除します。端末内のプロジェクト・コード・アセットは削除されません。この操作はCloud側では元に戻せません。';
 const accepted=typeof showPStudioConfirm==='function'?await showPStudioConfirm('Cloudプロジェクトを削除しますか？',confirmText,'Cloudから削除'):window.confirm(confirmText);
 if(!accepted)return;
 const linked=linkState().projectId===pid;
 await api('/v1/projects/'+pid,{method:'DELETE'});
 if(linked){localStorage.removeItem(LINK_KEY);localStorage.setItem(SYNC_PAUSE_KEY,currentUser.id);syncDeletionPaused=true;syncPending=false;clearTimeout(syncTimer);syncTimer=0;}
 selectedId='';await refreshProjects();
 status(linked?'Cloudから削除しました。端末内データは保持しています。自動同期は一時停止しました。':'Cloudプロジェクトを削除しました。端末内データには影響ありません。');
}
function showUser(user){
 const previousId=currentUser?.id||'';
 currentUser=user||null;
 if(previousId!==(currentUser?.id||'')){
  accountSyncReady=false;syncPending=false;clearTimeout(syncTimer);syncTimer=0;syncFailureCount=0;
 }
 syncDeletionPaused=!!currentUser&&localStorage.getItem(SYNC_PAUSE_KEY)===currentUser.id;
 if(!currentUser){clearTimeout(syncTimer);syncTimer=0;syncPending=false;}
 const signed=!!user;
 byId('pstudio-cloud-auth')?.toggleAttribute('hidden',signed);
 byId('pstudio-cloud-workspace')?.toggleAttribute('hidden',!signed);
 const label=byId('pstudio-cloud-user');if(label)label.textContent=signed?user.email:'';
 const trigger=byId('pstudio-account-trigger');if(trigger){trigger.classList.toggle('is-authenticated',signed);if(signed){const label=String(user.displayName||user.email||'P').trim();trigger.innerHTML=user.avatarUrl?'<img alt="" referrerpolicy="no-referrer">':'<span class="pstudio-avatar-fallback"></span>';const img=trigger.querySelector('img');if(img)img.src=user.avatarUrl;const fallback=trigger.querySelector('.pstudio-avatar-fallback');if(fallback)fallback.textContent=(label[0]||'P').toUpperCase();trigger.title=label;}else{trigger.textContent='ログイン';trigger.title='ログイン';}trigger.setAttribute('aria-label',signed?'アカウントメニューを開く':'ログイン');trigger.setAttribute('aria-haspopup',signed?'menu':'dialog');}
}

function localProjectHasUserContent(){
 let data=null,storedRaw=null;
 try{storedRaw=localStorage.getItem(LOCAL_PROJECT_KEY);data=storedRaw?JSON.parse(storedRaw):null;}
 catch(_){return true;}
 const clone=value=>JSON.parse(JSON.stringify(value));
 const liveFiles=typeof projectFiles!=='undefined'&&projectFiles&&typeof projectFiles==='object'?projectFiles:null;
 const liveAssets=typeof projectAssets!=='undefined'&&Array.isArray(projectAssets)?projectAssets:null;
 const liveObjects=typeof sceneObjects!=='undefined'&&Array.isArray(sceneObjects)?sceneObjects:null;
 const liveEnvironment=typeof sceneEnvironment!=='undefined'&&sceneEnvironment&&typeof sceneEnvironment==='object'?sceneEnvironment:null;
 const liveActive=typeof activeProjectFile==='string'?activeProjectFile:null;
 let liveTileMaps=null;
 try{liveTileMaps=window.PStudio2D?.serializeTileMaps?.();}catch(_){return true;}
 if(!data){
  if(storedRaw!==null)return true;
  data={
   files:liveFiles?clone(liveFiles):{},
   assets:liveAssets?clone(liveAssets):[],
   objects:liveObjects?clone(liveObjects):[],
   environment:liveEnvironment?clone(liveEnvironment):{preset:'day',timeOfDay:12,timeScale:0,weather:'clear',weatherIntensity:0,windDirection:[1,0],windSpeed:.35,transitionSeconds:2.4,windTransitionSeconds:1.6},
   tileMaps:Array.isArray(liveTileMaps)?clone(liveTileMaps):[],
   active:liveActive||'main.ps'
  };
 }
 if(!data||typeof data!=='object')return true;
 if(!Array.isArray(data.assets)||!Array.isArray(data.objects)||!Array.isArray(data.tileMaps))return true;
 if(liveFiles&&JSON.stringify(liveFiles)!==JSON.stringify(data.files))return true;
 if(liveAssets&&JSON.stringify(liveAssets)!==JSON.stringify(data.assets))return true;
 if(liveObjects&&JSON.stringify(liveObjects)!==JSON.stringify(data.objects))return true;
 if(liveEnvironment&&JSON.stringify(liveEnvironment)!==JSON.stringify(data.environment))return true;
 if(Array.isArray(liveTileMaps)&&JSON.stringify(liveTileMaps)!==JSON.stringify(data.tileMaps))return true;
 if(liveActive&&liveActive!==data.active)return true;
 const activeFile=liveFiles?.[liveActive||'']||data.files?.[data.active||''];
 if(typeof codeEditor!=='undefined'&&codeEditor&&activeFile&&['ps','python'].includes(activeFile.type)&&String(codeEditor.value??'')!==String(activeFile.content??''))return true;
 const stateFields=new Set(['files','assets','objects','environment','tileMaps','active']);
 if(Object.keys(data).some(key=>!stateFields.has(key)))return true;
 if(data.assets.length||data.tileMaps.length)return true;
 const defaultFiles={
  'main.ps':'ps "Hello, PStudio"\n',
  'player.ps':'x = 160\ny = 210\ndraw_rect(x, y, 64, 64)\n',
  'enemy.ps':'x = 620\ny = 210\ndraw_circle(x, y, 28)\n',
  'main.scene':''
 };
 const files=data.files&&typeof data.files==='object'?data.files:{};
 if(Object.keys(files).some(name=>!Object.prototype.hasOwnProperty.call(defaultFiles,name)))return true;
 for(const [name,content] of Object.entries(defaultFiles)){
  const file=files[name];
  if(!file||typeof file!=='object'||file.type!==(name==='main.scene'?'scene':'ps')||(name!=='main.scene'&&String(file.content??'')!==content)||file.locked===true||Object.keys(file).some(key=>!['type','content','locked'].includes(key)))return true;
 }
 if(data.active&&data.active!=='main.ps')return true;
 const objects=data.objects;
 const knownObjectFields=new Set(['id','name','x','y','z','rotationX','rotationY','rotationZ','w','h','sprite','script','color','shape']);
 if(objects.some(o=>!o||typeof o!=='object'||Object.keys(o).some(key=>!knownObjectFields.has(key))))return true;
 const defaults=[['player','Player',160,210,0,0,0,0,64,64,'','player.ps','#d1d5db','rect'],['enemy','Enemy',620,210,0,0,0,0,56,56,'','enemy.ps','#a1a1aa','circle']];
 const projection=objects.map(o=>[o.id,o.name,o.x,o.y,o.z||0,o.rotationX||0,o.rotationY||0,o.rotationZ||0,o.w,o.h,o.sprite||'',o.script||'',o.color||'',o.shape||'']);
 if(JSON.stringify(projection)!==JSON.stringify(defaults))return true;
 const sceneContent=String(files['main.scene']?.content||'');
 if(sceneContent){
  let sceneDocument;
  try{sceneDocument=JSON.parse(sceneContent);}catch(_){return true;}
  const expectedScene={width:960,height:540,objects,environment:data.environment||{}};
  if(JSON.stringify(sceneDocument)!==JSON.stringify(expectedScene))return true;
 }
 const env=data.environment||{};
 const knownEnvironmentFields=new Set(['preset','timeOfDay','timeScale','weather','weatherIntensity','windDirection','windSpeed','transitionSeconds','windTransitionSeconds']);
 if(Object.keys(env).some(key=>!knownEnvironmentFields.has(key)))return true;
 if((env.preset||'day')!=='day'||Number(env.timeOfDay??12)!==12||Number(env.timeScale||0)!==0||(env.weather||'clear')!=='clear'||Number(env.weatherIntensity||0)!==0||Number(env.windSpeed??.35)!==.35||JSON.stringify(env.windDirection||[1,0])!==JSON.stringify([1,0])||Number(env.transitionSeconds??2.4)!==2.4||Number(env.windTransitionSeconds??1.6)!==1.6)return true;
 return false;
}
async function prepareAccountState(){
 if(!currentUser)return false;
 const owner=localStorage.getItem(OWNER_KEY)||'',saved=rawLinkState();
 if(owner&&owner!==currentUser.id){accountSwitchBlocked=true;status('この端末には別のアカウントのローカルデータがあります。誤同期を防ぐためCloudの自動保存・自動復元を停止しました。ローカルデータは削除していません。');return false;}
 if(saved.projectId&&saved.accountId&&saved.accountId!==currentUser.id){accountSwitchBlocked=true;status('Cloudリンクの所有アカウントが現在のログインと一致しません。データ保護のため同期を停止しました。');return false;}
 if(saved.projectId&&!saved.accountId){
  try{await api('/v1/projects/'+saved.projectId);saveLink({...saved,dirty:!!saved.dirty});}
  catch(error){if(String(error.message||error).includes('PROJECT_NOT_FOUND')){accountSwitchBlocked=true;status('以前のCloudリンクの所有者を確認できません。データの混在を防ぐため同期を停止しました。ローカルデータは保持しています。');return false;}throw error;}
 }else if(!owner){localStorage.setItem(OWNER_KEY,currentUser.id);}
 accountSwitchBlocked=false;return true;
}
function scheduleAutoSync(){
 if(syncSuppressed||!currentUser||accountSwitchBlocked||syncDeletionPaused)return;
 syncPending=true;
 const saved=linkState();saveLink({...saved,dirty:true,dirtyAt:Date.now()});
 if(!accountSyncReady)return;
 clearTimeout(syncTimer);syncTimer=setTimeout(()=>flushAutoSync(),SYNC_DEBOUNCE_MS);
}
async function flushAutoSync(){
 if(!syncPending||!currentUser||!accountSyncReady||accountSwitchBlocked||syncDeletionPaused)return;
 if(busy||syncInFlight){clearTimeout(syncTimer);syncTimer=setTimeout(()=>flushAutoSync(),1000);return;}
 syncPending=false;
 syncInFlight=(async()=>{
  try{await saveCloud({silent:true});syncFailureCount=0;status('Cloudに自動保存しました。');}
  catch(error){
   syncPending=true;
   const message=String(error?.message||error);
   status(message.includes('別の端末')||message.includes('上書きしません')?message:'端末には保存済みです。Cloud同期に失敗しました。再接続後に再試行します。'+message);
   if(message.includes('別の端末')||message.includes('上書きしません')){syncPending=false;return;}
   syncFailureCount++;
   if(syncFailureCount<=5){const delay=Math.min(30000,2000*Math.pow(2,syncFailureCount-1));clearTimeout(syncTimer);syncTimer=setTimeout(()=>flushAutoSync(),delay);}
  }finally{syncInFlight=null;}
 })();
 await syncInFlight;
}
async function syncAccountOnLogin(){
 if(!currentUser)return;
 if(!await prepareAccountState())return;
 accountSyncReady=true;
 if(localStorage.getItem(SYNC_PAUSE_KEY)===currentUser.id){syncDeletionPaused=true;status('Cloudプロジェクトを削除したため自動同期を停止しています。ローカルデータは残っています。保存または既存プロジェクトの復元で同期を再開できます。');return;}
 syncDeletionPaused=false;
 const saved=linkState(),hasLocal=localProjectHasUserContent();
 if(saved.projectId){
  const remote=await api('/v1/projects/'+saved.projectId);
  if(remote.revision===Number(saved.revision)){
   if(saved.dirty){syncPending=true;clearTimeout(syncTimer);syncTimer=setTimeout(()=>flushAutoSync(),250);}
   else status('Cloudアカウントに接続しました。プロジェクトは同期済みです。');
   return;
  }
  if(saved.dirty){try{await saveCloud({silent:true});status('未同期データを照合し、Cloud保存状態を安全に回復しました。');}catch(error){const message=String(error?.message||error);if(message.includes('上書きしません')){status(message+' 端末側のバックアップを作成してから復元してください。');return;}throw error;}return;}
  await restoreCloud(saved.projectId,{silent:true,automatic:true});
  status('別の端末で保存された最新プロジェクトをCloudから復元しました。');
  return;
 }
 if(cloudProjects.length){
  if(hasLocal){
   await saveCloud({silent:true,forceNew:true});
   status('既存のCloudプロジェクトを上書きせず、この端末のプロジェクトを別データとしてCloudに保存しました。');
  }else{
   await restoreCloud(cloudProjects[0].id,{silent:true,automatic:true});
   status('前回のプロジェクトをCloudから自動復元しました。');
  }
 }else if(hasLocal){
  await saveCloud({silent:true,forceNew:true});
  status('この端末のプロジェクトをCloudアカウントへ初回保存しました。');
 }else{
  status('Cloudアカウントに接続しました。編集内容は自動保存されます。');
 }
}

async function refreshSession(){
 let d;
 try{d=await api('/v1/auth/me');}
 catch(_){csrf='';showUser(null);return false;}
 csrf=d.csrfToken||'';
 showUser(d.user);
 try{await refreshProjects();await syncAccountOnLogin();}
 catch(error){accountSyncReady=false;status('ログインは完了していますが、Cloud同期の確認に失敗しました。端末内データは保持しています。'+(error.message||''));}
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
 .pstudio-otp-code{font-size:24px!important;font-weight:800;letter-spacing:.28em;text-align:center;font-variant-numeric:tabular-nums}
 .pstudio-otp-actions{display:grid;gap:8px;margin-top:14px}
 .pstudio-otp-secondary{min-height:38px;border:1px solid #465466;border-radius:8px;background:#202a36;color:#cbd5e1;font-size:12px;font-weight:650}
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
 '<section id="pstudio-cloud-auth"><p class="pstudio-account-subtitle">ログインなしでも開発できます。ゲストデータはこの端末に保存され、別端末では復元できません。ログインまたは新規登録すると、プロジェクトをCloudに自動保存して別端末から復元できます。</p>'+
 '<div class="pstudio-account-tabs" id="pstudio-account-tabs" role="tablist" aria-label="アカウント操作"><button id="pstudio-account-login-tab" type="button" role="tab" aria-selected="true">ログイン</button><button id="pstudio-account-register-tab" type="button" role="tab" aria-selected="false">新規登録</button></div>'+
 '<button class="pstudio-account-resend" id="pstudio-cloud-resend" type="button">認証コードを再送</button>'+
 '<form id="pstudio-account-form"><label for="pstudio-cloud-email">メールアドレス</label><input id="pstudio-cloud-email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required><label for="pstudio-cloud-password">パスワード</label><input id="pstudio-cloud-password" type="password" autocomplete="current-password" minlength="10" maxlength="128" placeholder="10〜128文字" required><button class="pstudio-account-primary" id="pstudio-cloud-login" data-pstudio-cloud-action type="submit">ログイン</button></form>'+
 '<div class="pstudio-social" aria-label="外部アカウントでログイン">'+
 '<button type="button" data-pstudio-oauth="google" aria-label="Googleでログイン" title="Google"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v2.77h3.87c2.27-2.09 3.57-5.17 3.57-8.41Z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.87-3c-1.07.72-2.44 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.09A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.27a12 12 0 0 0 0 10.76l4-3.09Z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.81l3.44-3.44A11.52 11.52 0 0 0 12 0 12 12 0 0 0 1.27 6.62l4 3.09C6.22 6.86 8.87 4.75 12 4.75Z"/></svg></button>'+
 '<button type="button" data-pstudio-oauth="x" aria-label="Xでログイン" title="X"><b>𝕏</b></button>'+
 '<button type="button" data-pstudio-oauth="github" aria-label="GitHubでログイン" title="GitHub"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.92.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.12-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.29-2.61 5.23-5.1 5.51.4.35.75 1.03.75 2.08v3.09c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg></button>'+
 '<button type="button" data-pstudio-oauth="discord" aria-label="Discordでログイン" title="Discord"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#7289da" d="M19.7 5.1a18 18 0 0 0-4.4-1.4l-.5 1a16.7 16.7 0 0 0-5.6 0l-.5-1a18 18 0 0 0-4.4 1.4C1.5 9.2.7 13.2 1.1 17.2a18 18 0 0 0 5.4 2.7l1.2-2a11 11 0 0 1-1.9-.9l.5-.4a12.8 12.8 0 0 0 11.4 0l.5.4a11 11 0 0 1-1.9.9l1.2 2a18 18 0 0 0 5.4-2.7c.5-4.7-.8-8.7-3.2-12.1ZM8.8 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.4 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg></button>'+
 '</div>'+
 '<section id="pstudio-cloud-verify" hidden><p class="pstudio-account-subtitle">メールに届いた8桁の認証コードを入力してください。コードは10分間有効です。</p><label for="pstudio-cloud-verify-email">メールアドレス</label><input id="pstudio-cloud-verify-email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required><label for="pstudio-cloud-verify-code">8桁の認証コード</label><input id="pstudio-cloud-verify-code" class="pstudio-otp-code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" placeholder="00000000" required><div class="pstudio-otp-actions"><button class="pstudio-account-primary" id="pstudio-cloud-verify-submit" data-pstudio-cloud-action type="button">認証して登録を完了</button><button class="pstudio-otp-secondary" id="pstudio-cloud-verify-resend" type="button">認証コードを再送</button><button class="pstudio-otp-secondary" id="pstudio-cloud-verify-back" type="button">戻る</button></div></section>'+
 '</section>'+
 '<section id="pstudio-cloud-workspace" hidden><p class="pstudio-account-section-title">アカウントにログイン中</p><div class="pstudio-account-user" id="pstudio-cloud-user"></div><div class="pstudio-account-divider"></div><p class="pstudio-account-section-title">プロジェクト同期</p><p class="pstudio-account-muted">自動保存・ログイン時の復元に対応しています。暫定上限はアカウント合計180 MB、Cloudプロジェクトは最大20件です。</p><label for="pstudio-cloud-project-list">保存済みプロジェクト</label><select id="pstudio-cloud-project-list"></select><div class="pstudio-account-actions"><button class="primary" id="pstudio-cloud-save" data-pstudio-cloud-action type="button">現在のプロジェクトを保存</button><button id="pstudio-cloud-restore" data-pstudio-cloud-action type="button">選択したプロジェクトを復元</button><button id="pstudio-cloud-refresh" data-pstudio-cloud-action type="button">一覧を更新</button><button id="pstudio-cloud-delete" data-pstudio-cloud-action type="button">Cloudから削除</button></div></section>'+
 '</div></section>';
 document.body.appendChild(backdrop);
 const menu=document.createElement('div');menu.className='pstudio-account-menu';menu.id='pstudio-account-menu';menu.hidden=true;menu.setAttribute('role','menu');menu.innerHTML='<div class="pstudio-account-menu-head" id="pstudio-account-menu-user"></div><button type="button" role="menuitem" id="pstudio-account-menu-settings">アカウント設定</button><button type="button" role="menuitem" class="danger" id="pstudio-account-menu-logout">ログアウト</button>';document.body.appendChild(menu);
 const trigger=document.createElement('button');trigger.type='button';trigger.className='header-action primary pstudio-account-trigger';trigger.id='pstudio-account-trigger';trigger.textContent='ログイン';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','pstudio-account-dialog');
 trigger.addEventListener('click',()=>{if(currentUser){const r=trigger.getBoundingClientRect();menu.style.top=Math.min(window.innerHeight-150,r.bottom+8)+'px';menu.style.left=Math.max(8,Math.min(window.innerWidth-220,r.right-210))+'px';byId('pstudio-account-menu-user').textContent=currentUser.displayName||currentUser.email||'PStudio アカウント';menu.hidden=!menu.hidden;}else{backdrop.hidden=false;refreshSession();}});
 document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&e.target!==trigger)menu.hidden=true;});
 byId('pstudio-account-menu-settings').addEventListener('click',()=>{menu.hidden=true;backdrop.hidden=false;refreshSession();});
 byId('pstudio-account-menu-logout').addEventListener('click',()=>run(async()=>{menu.hidden=true;if(syncInFlight)await syncInFlight;if(syncPending){if(typeof saveActiveProjectFile==='function'&&saveActiveProjectFile(false)===false)throw new Error('端末内保存に失敗したため、安全のためログアウトを中止しました。');const saved=linkState();if(saved.projectId)saveLink({...saved,dirty:true,dirtyAt:Date.now()});clearTimeout(syncTimer);syncTimer=0;syncPending=false;}await api('/v1/auth/logout',{method:'POST'});csrf='';showUser(null);setMode('login');status('ログアウトしました。端末内データは保持されています。次回ログイン時にCloud同期を再開します。');}));
 document.querySelector('.mobile-menu')?.after(trigger);
 const close=()=>{backdrop.hidden=true;};
 byId('pstudio-account-close').addEventListener('click',close);
 backdrop.addEventListener('click',e=>{if(e.target===backdrop)close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!backdrop.hidden)close();});
 const loginTab=byId('pstudio-account-login-tab'),registerTab=byId('pstudio-account-register-tab'),submit=byId('pstudio-cloud-login'),password=byId('pstudio-cloud-password'),resend=byId('pstudio-cloud-resend');
 let mode='login';
 const setMode=next=>{if(oauthTicket)return;mode=next==='register'?'register':'login';const registering=mode==='register';password.minLength=10;password.placeholder='10〜128文字';loginTab.setAttribute('aria-selected',String(!registering));registerTab.setAttribute('aria-selected',String(registering));submit.textContent=registering?'アカウントを作成':'ログイン';password.autocomplete=registering?'new-password':'current-password';resend.hidden=false;const social=backdrop.querySelector('.pstudio-social');if(social)social.setAttribute('aria-label',registering?'外部アカウントで新規登録':'外部アカウントでログイン');backdrop.querySelectorAll('[data-pstudio-oauth]').forEach(button=>{const provider=button.dataset.pstudioOauth,label=({google:'Google',github:'GitHub',x:'X',discord:'Discord'})[provider]||provider;button.setAttribute('aria-label',label+(registering?'で新規登録':'でログイン'));button.title=label+(registering?'で新規登録':'でログイン');});};
 setAccountMode=setMode;
 loginTab.addEventListener('click',()=>setMode('login'));registerTab.addEventListener('click',()=>setMode('register'));
 const showVerification=email=>{byId('pstudio-cloud-auth').querySelector('.pstudio-account-subtitle').hidden=true;byId('pstudio-account-tabs').hidden=true;byId('pstudio-cloud-resend').hidden=true;byId('pstudio-account-form').hidden=true;backdrop.querySelector('.pstudio-social').hidden=true;byId('pstudio-cloud-verify').hidden=false;byId('pstudio-cloud-verify-email').value=email||byId('pstudio-cloud-email').value.trim();byId('pstudio-cloud-verify-code').value='';byId('pstudio-cloud-verify-code').focus();};
 showVerificationPanel=showVerification;
 const hideVerification=()=>{byId('pstudio-cloud-verify').hidden=true;byId('pstudio-cloud-auth').querySelector('.pstudio-account-subtitle').hidden=false;byId('pstudio-account-tabs').hidden=false;byId('pstudio-cloud-resend').hidden=false;byId('pstudio-account-form').hidden=false;backdrop.querySelector('.pstudio-social').hidden=false;};
 byId('pstudio-cloud-verify-back').addEventListener('click',hideVerification);
 byId('pstudio-cloud-verify-resend').addEventListener('click',()=>run(async()=>{const email=byId('pstudio-cloud-verify-email').value.trim();if(!email)throw new Error('メールアドレスを入力してください。');await api('/v1/auth/resend-verification',{method:'POST',json:{email}});byId('pstudio-cloud-verify-code').value='';status('新しい認証コードを送信しました。古いコードは使用できません。');}));
 byId('pstudio-cloud-verify-submit').addEventListener('click',()=>run(async()=>{const email=byId('pstudio-cloud-verify-email').value.trim(),code=byId('pstudio-cloud-verify-code').value.trim();if(!email)throw new Error('メールアドレスを入力してください。');if(!/^[0-9]{8}$/.test(code))throw new Error('8桁の数字を入力してください。');const result=await api('/v1/auth/verify-code',{method:'POST',json:{email,code}});csrf=result.csrfToken||'';showUser(result.user);hideVerification();try{await refreshProjects();await syncAccountOnLogin();status('メールアドレスの確認が完了し、アカウントにログインしました。');}catch(error){accountSyncReady=false;status('認証とログインは完了しましたが、Cloud同期の確認に失敗しました。'+(error.message||''));}}));
 byId('pstudio-cloud-resend').addEventListener('click',()=>run(async()=>{const email=byId('pstudio-cloud-email').value.trim();if(!email)throw new Error('メールアドレスを入力してください。');await api('/v1/auth/resend-verification',{method:'POST',json:{email}});showVerification(email);status('認証コードを再送しました。受信トレイをご確認ください。');}));
 byId('pstudio-account-form').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
  const credentials={email:byId('pstudio-cloud-email').value.trim(),password:password.value};
  if(oauthTicket){
   await api('/v1/auth/oauth/complete-registration',{method:'POST',json:{ticket:oauthTicket,email:credentials.email}});
   oauthTicket='';password.required=true;password.hidden=false;if(password.previousElementSibling)password.previousElementSibling.hidden=false;
   backdrop.querySelector('.pstudio-social').hidden=false;submit.textContent=mode==='register'?'アカウントを作成':'ログイン';
   showVerification(credentials.email);status('8桁の認証コードをメールで送信しました。PStudioに戻って入力してください。');return;
  }
  if(mode==='register'){
   await api('/v1/auth/register',{method:'POST',json:credentials});
   showVerification(credentials.email);status('8桁の認証コードをメールで送信しました。PStudioに戻って入力してください。');
  }else{
   const d=await api('/v1/auth/login',{method:'POST',json:credentials});
   csrf=d.csrfToken||'';showUser(d.user);
   try{await refreshProjects();await syncAccountOnLogin();status('ログインしました。');}
   catch(syncError){accountSyncReady=false;status('ログインは完了しましたが、Cloud同期の確認に失敗しました。端末内データは保持しています。'+(syncError.message||''));}
  }
 });});
 byId('pstudio-cloud-save').addEventListener('click',()=>run(async()=>{if(syncInFlight)await syncInFlight;await saveCloud();}));
 byId('pstudio-cloud-restore').addEventListener('click',()=>run(async()=>{const id=byId('pstudio-cloud-project-list').value;if(!id)throw new Error('復元するプロジェクトを選択してください。');if(syncInFlight)await syncInFlight;const hadPending=syncPending||linkState().dirty===true;clearTimeout(syncTimer);syncTimer=0;syncPending=false;try{await restoreCloud(id);}catch(error){if(hadPending)scheduleAutoSync();throw error;}}));
 byId('pstudio-cloud-refresh').addEventListener('click',()=>run(refreshProjects));
 byId('pstudio-cloud-delete').addEventListener('click',()=>run(async()=>{if(syncInFlight)await syncInFlight;await deleteCloudProject();}));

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
async function init(){panel();const params=new URLSearchParams(window.location.search),result=params.get('pstudio_oauth');let fragment=new URLSearchParams(window.location.hash.replace(/^#/,'')),exchangeCode=fragment.get('pstudio_oauth_code'),exchangeError='',exchangeSucceeded=false;if(exchangeCode){fragment.delete('pstudio_oauth_code');const remaining=fragment.toString();history.replaceState({},document.title,window.location.pathname+window.location.search+(remaining?'#'+remaining:''));try{await api('/v1/auth/oauth/exchange',{method:'POST',json:{code:exchangeCode}});exchangeSucceeded=true;}catch(error){exchangeError=error.message||'セッションの受け渡しに失敗しました。';}}const sessionReady=await refreshSession();if(result||exchangeCode){const backdrop=byId('pstudio-account-dialog');if(backdrop)backdrop.hidden=false;const error=params.get('oauth_error')||'';if(result==='email_required'){const ticket=params.get('ticket')||'';const email=byId('pstudio-cloud-email'),password=byId('pstudio-cloud-password'),submit=byId('pstudio-cloud-login'),social=backdrop?.querySelector('.pstudio-social');oauthTicket=ticket;setAccountMode?.('register');email.required=true;email.value='';email.focus();password.required=false;password.hidden=true;if(password.previousElementSibling)password.previousElementSibling.hidden=true;if(social)social.hidden=true;submit.textContent='確認メールを送信';status('この外部アカウントからメールアドレスを取得できませんでした。確認メールを受け取れるアドレスを入力してください。');params.delete('pstudio_oauth');params.delete('ticket');params.delete('provider');const q=params.toString();history.replaceState({},document.title,window.location.pathname+(q?'?'+q:''));return;}const messages={invalid_email:'メールアドレスの形式を確認してください。',email_not_verified:'メールアドレスの確認が完了していません。確認メールをご確認ください。',email_delivery_failed:'確認メールを送信できませんでした。ログイン画面から認証メールを再送してください。',email_quota_exceeded:'本日のメール送信上限に達しました。時間をおいてから認証メールを再送してください。',account_not_found:'このGoogle・GitHubアカウントはまだ登録されていません。新規登録に切り替えてください。',account_exists:'このGoogle・GitHubアカウントは既に登録されています。ログインに切り替えてください。',email_exists:'このメールアドレスは既に使用されています。ログインするか、別のアカウントを使用してください。',invalid_state:'認証状態を確認できませんでした。ログインを最初からやり直してください。',provider_denied:'プロバイダー側でログインがキャンセルされました。',token_exchange_failed:'認証コードをトークンに交換できませんでした。OAuth設定を確認してください。',client_credentials_invalid:'OAuth Client IDまたはClient Secretが拒否されました。Cloudflare Workerの登録値を確認してください。',redirect_uri_mismatch:'OAuth Callback URLが一致しません。プロバイダー側とCloudflare WorkerのURLを照合してください。',authorization_code_invalid:'認証コードが無効または期限切れです。ログインを最初からやり直してください。',provider_rejected:'プロバイダーがトークン交換を拒否しました。OAuthアプリ設定を確認してください。',profile_failed:'プロバイダーからアカウント情報を取得できませんでした。必要な権限を確認してください。',database_error:'アカウント情報の保存に失敗しました。時間をおいて再試行してください。'};if(result==='verification_sent'){showVerificationPanel?.('');status('8桁の認証コードをメールで送信しました。登録に使用したメールアドレスとコードを入力してください。');}else if(exchangeSucceeded&&sessionReady)status('外部アカウントでログインしました。');else if(exchangeError)status('外部ログイン後のセッション確立に失敗しました。'+exchangeError);else if(result==='exchange')status('ログイン引き継ぎコードを確認できません。最初からやり直してください。');else if(result==='success')status(sessionReady?'外部アカウントでログインしました。':'ログインセッションを確認できません。もう一度ログインしてください。');else if(result==='not_configured')status('このログイン方法はまだ設定されていません。');else status(messages[error]||('外部アカウントでのログインに失敗しました。原因コード: '+(error||'unknown')));params.delete('pstudio_oauth');params.delete('provider');params.delete('oauth_error');const query=params.toString();history.replaceState({},document.title,window.location.pathname+(query?'?'+query:'')+window.location.hash);}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('pstudio-project-persisted',scheduleAutoSync);
window.addEventListener('pstudio-project-dirty',scheduleAutoSync);
window.addEventListener('pstudio-language-changed',scheduleAutoSync);
window.addEventListener('pstudio-scene-overlays-changed',scheduleAutoSync);
window.addEventListener('pstudio-asset-stored',scheduleAutoSync);
window.addEventListener('pstudio-asset-removed',scheduleAutoSync);
document.addEventListener('click',event=>{const purchase=event.target?.closest?.('[data-plan-purchase]');if(!purchase)return;if(!window.PStudioCloud?.requireLogin('プラン購入')){event.preventDefault();event.stopImmediatePropagation();}} ,true);
window.PStudioCloud={apiOrigin:API,refreshSession,save:()=>run(async()=>{if(syncInFlight)await syncInFlight;await saveCloud();}),refreshProjects:()=>run(refreshProjects),isAuthenticated:()=>!!currentUser,requireLogin(action='この操作'){if(currentUser&&!accountSwitchBlocked)return true;const backdrop=byId('pstudio-account-dialog');if(backdrop)backdrop.hidden=false;byId('pstudio-account-login-tab')?.click();status(String(action)+'にはログインが必要です。ログインまたは新規登録してください。');return false;}};
})();