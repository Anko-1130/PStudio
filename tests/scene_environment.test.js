const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const presets = require(path.join(root, 'static', 'pstudio_scene_environment.js'));
const renderer = fs.readFileSync(path.join(root, 'static', 'pstudio_3d_engine.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'static', 'pstudio_engine.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'templates', 'index.html'), 'utf8');
const materials = fs.readFileSync(path.join(root, 'static/pstudio_ecs_materials.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.py'), 'utf8');

test('scene environment module defines four independent environment presets', () => {
  const items = presets.listPresets();
  assert.deepEqual(items.map(item => item.name), ['day', 'dusk', 'night', 'studio']);
  for (const { name } of items) {
    const profile = presets.getPreset(name);
    for (const field of [
      'skyTop', 'skyMid', 'horizon', 'ground', 'fogColor', 'fogNear', 'fogFar',
      'lightColor', 'lightIntensity', 'lightX', 'lightY', 'lightZ',
      'hemisphereSky', 'hemisphereGround', 'hemisphereIntensity', 'environmentIntensity'
    ]) assert.ok(Object.prototype.hasOwnProperty.call(profile, field), name + ': ' + field);
    assert.ok(profile.fogFar > profile.fogNear, name + ' fog range');
    assert.ok(profile.lightIntensity > 0, name + ' key light intensity');
    assert.ok(profile.hemisphereIntensity > 0, name + ' hemisphere intensity');
  }
  const mutableCopy=presets.getPreset('day');
  mutableCopy.skyTop='#FFFFFF';
  assert.notEqual(mutableCopy.skyTop,presets.getPreset('day').skyTop,'editing a returned profile must not mutate the internal preset');
});

test('scene environment preset normalization defaults invalid and missing names to daytime', () => {
  assert.equal(presets.normalizePreset(undefined), 'day');
  assert.equal(presets.normalizePreset(null), 'day');
  assert.equal(presets.normalizePreset('not-a-preset'), 'day');
  assert.equal(presets.normalizePreset('NIGHT'), 'night');
  assert.deepEqual(
    ['day', 'dusk', 'night', 'studio'].map(name => presets.normalizePreset(name)),
    ['day', 'dusk', 'night', 'studio']
  );
});

test('new scenes default to day and project persistence includes scene environment', () => {
  assert.match(html, /let sceneEnvironment=\{preset:'day',timeOfDay:12/);
  assert.match(html, /environment:sceneEnvironment/);
  assert.match(html, /function normalizeSceneEnvironment\(value\)/);
  assert.match(html, /const valid=\['day','dusk','night','studio'\]/);
});

test('old scene files without environment data remain compatible and load as daytime', () => {
  assert.match(html, /function serializeScene\(\)\{return JSON\.stringify\(\{width:960,height:540,objects:sceneObjects,environment:normalizeSceneEnvironment\(sceneEnvironment\)\}/);
  assert.match(html, /sceneEnvironment=normalizeSceneEnvironment\(data\.environment\)/);
  assert.match(html, /saved\.environment\|\|legacySceneEnvironment/);
  assert.match(html, /legacySceneEnvironment=JSON\.parse\(projectFiles\['main\.scene'\]\?\.content\|\|'null'\)\?\.environment/);
});

test('Inspector exposes all four scene presets with explicit accessible active states', () => {
  for (const name of ['day', 'dusk', 'night', 'studio']) {
    assert.match(html, new RegExp('id="scene-environment-' + name + '"'));
    assert.match(html, new RegExp("setSceneEnvironmentPreset\\('" + name + "'\\)"));
  }
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /button\.setAttribute\('aria-pressed',active\?'true':'false'\)/);
  assert.match(html, /\.environment-preset-btn\.active/);
});

test('GENESIS Inspector uses fixed named presets with weather and wind, not a manual clock',()=>{
  for(const token of [
    'genesis-weather','genesis-wind-speed','genesis-wind-direction',
    'openGenesisDemo()','syncGenesisEnvironmentToRenderer()',
    'setGenesisEnvironmentWeather','setGenesisEnvironmentWind'
  ])assert.ok(html.includes(token),token);
  for(const token of ['genesis-time-of-day','genesis-auto-cycle','setGenesisEnvironmentTime','setGenesisEnvironmentAutoCycle']){
    assert.equal(html.includes(token),false,token+' must not be exposed');
  }
  assert.match(html,/timeOfDay:clamp\(source\.timeOfDay,0,24,presetTime\)/);
  assert.match(html,/timeScale:clamp\(source\.timeScale,0,100,0\)/);
  for(const token of [
    'setGenesisEnvironment:config=>','setImmediate(config||{})','getGenesisEnvironment:',
    'function applyGenesisLiveLighting','function updateGenesisRainParticles'
  ])assert.ok(renderer.includes(token),token);
  const fx=fs.readFileSync(path.join(root,'static/pstudio_environment_fx.js'),'utf8');
  for(const token of [
    'uPStudioWaterRainIntensity','uPStudioWaterWetness','uPStudioWaterWindDirection',
    'cloudWindX','cloudWindZ','settings.rainIntensity','settings.windStrength'
  ])assert.ok(fx.includes(token),token);
});

test('renderer builds a procedural sky panorama and falls back safely if Canvas or PMREM is unavailable', () => {
  for (const token of [
    'function createProceduralSkyTexture(T,profile,resolutionScale=1,continuous=false)',
    'new T.CanvasTexture(canvas)',
    'T.EquirectangularReflectionMapping',
    'context.createLinearGradient',
    'context.createRadialGradient',
    'function applySceneEnvironmentPreset(T,presetName,hasCustomEnvironment=false,profileOverride=null,skyResolutionScale=1)',
    'Procedural atmosphere texture creation failed; a solid horizon fallback will be used',
    'Procedural sky PMREM generation failed; using the equirectangular texture directly',
    "else scene.background=new T.Color(profile.horizon||profile.skyMid||'#79BCE0')"
  ]) assert.ok(renderer.includes(token), token);
});

test('default environment configures fog, hemisphere light, sun light and existing CSM shadow path', () => {
  assert.match(renderer, /applySceneEnvironmentPreset\(T,environment\?\.preset\|\|'day'/);
  assert.match(renderer, /scene\.fog=new T\.Fog\(profile\.fogColor,profile\.fogNear,profile\.fogFar\)/);
  assert.match(renderer, /hemisphereLight\.color\.set\(profile\.hemisphereSky\)/);
  assert.match(renderer, /hemisphereLight\.groundColor\.set\(profile\.hemisphereGround\)/);
  assert.match(renderer, /light\.castShadow=true/);
  assert.match(renderer,/renderer\.shadowMap\.type=profile\.shadowMode==='vsm'&&effectsEnabled\?window\.THREE\.VSMShadowMap:window\.THREE\.PCFSoftShadowMap/);
  assert.doesNotMatch(renderer, /scene\.fog=null/);
});

test('script-authored environment commands and old ps environment APIs remain supported', () => {
  assert.match(renderer, /if\(environment\.environmentSky&&environment\.environmentGround\)/);
  assert.match(renderer, /if\(environment\.fogColor\)/);
  assert.match(renderer, /if\(Number\.isFinite\(environment\.lightIntensity\)\)/);
  assert.match(engine, /case 'set_environment': if\(a\.length===3\)/);
  assert.match(engine, /case 'set_background': if \(a\.length===1\)/);
  assert.match(engine, /case 'set_fog': if \(a\.length===3\)/);
  assert.match(engine, /case 'set_light': if \(a\.length===4\)/);
  assert.match(app, /"set_environment": 3/);
  assert.match(app, /"set_background": 1/);
  assert.match(app, /"set_fog": 3/);
  assert.match(app, /"set_light": 4/);
});

test('large editor workspace grid and selected environment are sent to the 3D renderer', () => {
  assert.ok(engine.includes('const SCENE_PREVIEW_GRID_SIZE=500'));
  assert.match(engine, /commands\.set\('__scene__',\[\{type:'grid',size:SCENE_PREVIEW_GRID_SIZE,divisions:100\},\{type:'environment',preset:sceneEnvironment\?\.preset\|\|'day'\}/);
  assert.match(html, /function setSceneEnvironmentPreset\(preset\)/);
  assert.match(html, /window\.PStudioEngine\?\.refreshSceneView\?\.\(\)/);
});

test('runtime scene environment does not force a 2D-only game into the 3D renderer', () => {
  assert.match(engine, /commands\.set\('__scene__',\[\{type:'environment',preset:sceneEnvironment\?\.preset\|\|'day'\}\]\)/);
  assert.match(engine, /const drawCommands=new Map\(\[\.\.\.activeCommands\]\.filter\(\(\[id\]\)=>id!=='__scene__'\)\)/);
  assert.match(engine, /const allDraws=draws/);
  assert.match(engine, /drawScene\(drawCommands\)/);
  assert.match(engine, /window\.PStudio3D\.render\(commands\)/);
});

test('GLB material inspector exposes sidedness, normal recalculation, roughness, metalness and emissive controls', () => {
  for (const id of [
    'obj-model-material-roughness', 'obj-model-material-metalness', 'obj-model-material-color',
    'obj-model-double-side', 'obj-model-recompute-normals',
    'obj-model-material-emissive', 'obj-model-material-emissive-intensity'
  ]) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(html, /doubleSide:!!document\.getElementById\('obj-model-double-side'\)\?\.checked/);
  assert.match(html, /recomputeNormals:!!document\.getElementById\('obj-model-recompute-normals'\)\?\.checked/);
  assert.match(html, /emissiveIntensity:Math\.max\(0,Math\.min\(8/);
  assert.match(engine, /doubleSide:override\.doubleSide,recomputeNormals:override\.recomputeNormals,emissive:override\.emissive,emissiveIntensity:override\.emissiveIntensity/);
});

test('GLB material overrides restore source defaults and use per-instance geometry clones for normal recalculation', () => {
  for (const token of [
    'materialDefaults.set(copy,{',
    'emissive:material.emissive?.clone?.()||null',
    'side:material.side??T.FrontSide',
    'material.side=override.doubleSide?window.THREE.DoubleSide:(defaults.side??window.THREE.FrontSide)',
    'material.emissive.set(override.emissive)',
    'geometryOriginals=new Map(),normalGeometryClones=new Map()',
    'const original=object.userData?.pstudioLightmapGeometry?object.geometry:',
    'normalized=original.clone()',
    'normalized.computeVertexNormals()',
    "normalized.deleteAttribute('tangent')",
    'scheduleGeometryBVH(normalized)',
    'object.geometry=normalized',
    'if(normalized&&object.geometry===normalized)object.geometry=original',
    'for(const geometry of instance.normalGeometryClones?.values?.()||[])'
  ]) assert.ok(renderer.includes(token), token);
});

test('model material instances do not capture geometry before LOD or lightmap setup', () => {
  assert.match(renderer,/normalGeometrySignature=overrides\.some\(item=>item\.recomputeNormals===true\)/);
  assert.doesNotMatch(renderer,/geometryOriginals\.set\(object,object\.geometry\)/);
  assert.match(renderer,/const original=object\.userData\?\.pstudioLightmapGeometry\?object\.geometry/);
  assert.match(renderer,/normalGeometryClones\?\.set\(original,normalized\)/);
});
test('normal overrides follow LOD and lightmap geometry revisions without per-frame mesh scans',()=>{
  assert.match(renderer,/function markModelGeometryChanged\(object\)/);
  assert.match(renderer,/object\.geometry=levels\[selected\]\.geometry;\s*markModelGeometryChanged\(object\)/);
  assert.match(renderer,/object\.geometry=working;object\.userData\.pstudioLightmapGeometry=true;markModelGeometryChanged\(object\)/);
  assert.match(renderer,/object\.geometry=working;working=null;object\.userData\.pstudioLightmapGeometry=true;markModelGeometryChanged\(object\)/);
  assert.match(renderer,/object\.geometry=object\.userData\.pstudioLightmapOriginalGeometry;markModelGeometryChanged\(object\)/);
  assert.match(renderer,/normalGeometrySignature=overrides\.some\(item=>item\.recomputeNormals===true\)\s*\?Number\(instance\.root\?\.userData\?\.pstudioGeometryRevision\)\|\|0/);
});

test('PStudio retains existing ps material API arity and does not change parser or generated code interface', () => {
  assert.match(app, /"set_model_material": 4/);
  assert.match(engine, /case 'set_model_material': if\(a\.length===4\)/);
  assert.match(engine, /case 'set_environment': if\(a\.length===3\)/);
});

test('project backups preserve scene environment presets and restore old backups as daytime',()=>{
  assert.match(html,/environment:normalizeSceneEnvironment\(sceneEnvironment\)/);
  assert.match(html,/let sourceEnvironment=archive\.project\.environment\|\|null/);
  assert.match(html,/JSON\.parse\(files\['main\.scene'\]\?\.content\|\|'null'\)\?\.environment/);
  assert.match(html,/const environment=normalizeBackupEnvironment\(sourceEnvironment\)/);
  assert.match(html,/environment\.timeOfDay=bounded\(value\.timeOfDay,0,24,fallbackTime\)/);
  assert.match(html,/environment\.windDirection=\[wx,wz\]/);
  assert.match(html,/next\.files\['main\.scene'\]\.content=JSON\.stringify\(\{width:960,height:540,objects:next\.objects,environment:next\.environment\}/);
  assert.match(html,/const nextState=\{files:next\.files,assets:next\.assets,objects:next\.objects,environment:next\.environment,tileMaps:next\.tileMaps,active:next\.active\}/);
  assert.match(html,/sceneEnvironment=next\.environment/);
  assert.match(html,/environment:sceneEnvironment/);
});
test('project backup restores sanitized GLB material overrides without trusting arbitrary input',()=>{
  assert.match(html,/sourceOverrides\.length>64/);
  assert.match(html,/sourceOverrides\.map\(override=>/);
  assert.match(html,/doubleSide:override\.doubleSide===true/);
  assert.match(html,/recomputeNormals:override\.recomputeNormals===true/);
  assert.match(html,/emissiveIntensity:bounded\(override\.emissiveIntensity,0,8\)/);
  assert.match(html,/\^\#\[0-9a-fA-F\]\{6\}\$/);
  assert.match(html,/modelMaterialOverrides=sourceOverrides\.map/);
});
test('procedural scene environment releases the unused room PMREM when switching to the preset PMREM',()=>{
  assert.match(renderer,/if\(environmentTarget\)\{environmentTarget\.dispose\?\.\(\);environmentTarget=null;\}/);
  assert.match(renderer,/scenePresetTarget=nextTarget/);
  assert.match(renderer,/scene\.environment=scenePresetTarget\.texture/);
});


test('atmosphere renderer calibrates physical-sky exposure and always draws a detailed authored panorama in the editor',()=>{
  assert.ok(html.includes("three/addons/objects/Sky.js"));
  assert.ok(html.includes("window.PStudioSky = null"));
  for(const token of [
    'new window.PStudioSky()','PStudioPhysicalSky','uniforms.sunPosition.value.copy(sunDirection).multiplyScalar(450000)',
    'enhancePhysicalSkyShader','pStudioHorizonBand','pStudioTwilight',
    'pStudioAtmosphereExposure','pStudioTwilightStrength',
    'uniforms.turbidity.value','uniforms.rayleigh.value','createPhysicalSkyEnvironmentTarget',
    'pmremGenerator.fromScene(skyScene,0.04)','scenePresetUsesPhysicalSky=!!(physicalSkyReady&&nextTarget)',
    'if(physicalSky)physicalSky.visible=false'
  ])assert.ok(renderer.includes(token),token);
  assert.ok(renderer.includes('function createProceduralSkyTexture(T,profile,resolutionScale=1,continuous=false)'));
  assert.match(renderer,/const width=Math\.max\(512,Math\.round\(2048\*scale\)\),height=Math\.max\(256,Math\.round\(1024\*scale\)\)/);
  assert.ok(renderer.includes('for(let i=0;i<12000;i++)'));
  assert.ok(renderer.includes('scene.background=scenePresetTexture'));
  assert.ok(renderer.includes('pmremGenerator.fromEquirectangular(nextTexture)'));
  assert.ok(renderer.includes('uniforms.pStudioAtmosphereExposure.value=Math.max(.1,Math.min(1,Number(profile.skyExposure)||.45))'));
});

test('night moon is a real spherical mesh with one-time surface texture creation and camera-relative placement',()=>{
  assert.match(renderer,/A dark, periodic starfield with a structured Milky Way/);
  assert.match(renderer,/for\(let i=0;i<12000;i\+\+\)/);
  assert.match(renderer,/function createMoonSurfaceTexture\(T\)/);
  assert.match(renderer,/function ensureMoonMesh\(T\)/);
  assert.match(renderer,/new T\.SphereGeometry\(1,64,48\)/);
  assert.match(renderer,/if\(moonMesh\?\.parent===scene\)return moonMesh/);
  assert.match(renderer,/function configureMoonSky\(T,profile\)/);
  assert.match(renderer,/let moonMesh=null,moonSurfaceTexture=null,moonDirection=null,moonLightDirection=null,moonIntensity=0,moonVisibilityAllowed=false/);
  assert.match(renderer,/moonVisibilityAllowed=moonIntensity>\.015&&Number\.isFinite\(Number\(profile\.starBrightness\)\)&&Number\(profile\.starBrightness\)>=\.035/);
  assert.match(renderer,/moonMesh\.visible=moonVisibilityAllowed&&moonIntensity>\.015&&!hdrBackgroundVisible/);
  assert.match(renderer,/function updateMoonSkyMesh\(\)/);
  assert.match(renderer,/moonMesh\.position\.copy\(camera\.position\)\.addScaledVector\(moonDirection,distance\)/);
  assert.match(renderer,/moonMesh\.scale\.setScalar\(radius\)/);
  assert.match(renderer,/updateMoonSkyMesh\(\)/);
  assert.doesNotMatch(renderer,/const moonRadius=48|context\.ellipse\(moon\.x/);
});
test('night moon sphere has fine surface detail, a physically plausible apparent size and a real lunar aureole',()=>{
  assert.match(renderer,/canvas\.width=1024;canvas\.height=512/);
  assert.ok(renderer.includes("for(let i=0;i<280;i++)"));
  assert.ok(renderer.includes("for(let i=0;i<900;i++)"));
  assert.ok(renderer.includes("Math.tan(0.27*Math.PI/180)"), 'the lunar disk must retain a natural ~0.54-degree apparent diameter');
  assert.match(renderer,/const glowLayers=\[/);
  assert.match(renderer,/radius:height\*\.026,stops:/);
  assert.match(renderer,/radius:height\*\.074,stops:/);
  assert.match(renderer,/radius:height\*\.148,stops:/);
  assert.match(renderer,/uMoonGlare/);
  assert.match(renderer,/mesh\.material\.uniforms\.uMoonIntensity\.value=moonIntensity/);
});
 
test('lunar surface adds maria, crater relief, a shaped terminator and subtle blue earthshine without another GPU texture',()=>{
  const start=renderer.indexOf('function createMoonSurfaceTexture(T)');
  const end=renderer.indexOf('function configureMoonSky(T,profile)',start);
  assert.ok(start>=0&&end>start,'moon surface and material implementation must remain present');
  const moonBlock=renderer.slice(start,end);
  assert.match(moonBlock,/canvas\.width=1024;canvas\.height=512/);
  assert.match(moonBlock,/const mare=smooth01\(/);
  assert.match(moonBlock,/for\(let i=0;i<22;i\+\+\)/);
  assert.match(moonBlock,/for\(let i=0;i<280;i\+\+\)/);
  assert.match(moonBlock,/for\(let i=0;i<900;i\+\+\)/);
  assert.match(moonBlock,/uniform float uEarthshineStrength/);
  assert.match(moonBlock,/vec3 earthshine=vec3\(0\.012,0\.022,0\.047\)/);
  assert.match(moonBlock,/mix\(earthshine,directColor,terminator\)/);
  assert.match(moonBlock,/float terminatorRelief=/);
  assert.match(moonBlock,/float limb=pow\(1\.0-facing,2\.7\)/);
  assert.match(moonBlock,/depthTest:true,depthWrite:true/);
  assert.equal((moonBlock.match(/new T\.CanvasTexture\(canvas\)/g)||[]).length,1,'moon continues to use one packed surface texture');
  assert.doesNotMatch(moonBlock,/WebGLRenderTarget|composer\.addPass|new FX\.ShaderPass/);
});

test('lunar surface texture precomputes periodic harmonics outside the per-pixel loop',()=>{
  const start=renderer.indexOf('function createMoonSurfaceTexture(T)');
  const end=renderer.indexOf('function ensureMoonMesh(T)',start);
  const moonTexture=renderer.slice(start,end);
  assert.match(moonTexture,/const longitudeFields=\{/);
  assert.match(moonTexture,/const latitudeFields=\[\]/);
  const pixelStart=moonTexture.indexOf('// Precompute spherical harmonics once;');
  const pixelEnd=moonTexture.indexOf('context.putImageData(image,0,0)',pixelStart);
  assert.ok(pixelStart>=0&&pixelEnd>pixelStart);
  const pixelLoop=moonTexture.slice(pixelStart,pixelEnd);
  assert.doesNotMatch(pixelLoop,/Math\.(?:sin|cos)\(/,'the 524k-pixel texture loop must not perform per-pixel trigonometry');
  assert.match(pixelLoop,/latitudeCos69MinusLon11/);
});

test('moonlight adds warm and cool atmospheric scattering, thin lit cirrus and selective star dimming in the existing panorama',()=>{
  assert.match(renderer,/radius:height\*\.026,stops:/);
  assert.match(renderer,/radius:height\*\.074,stops:/);
  assert.match(renderer,/radius:height\*\.148,stops:/);
  assert.match(renderer,/rgba\(255,239,211,0\.19\)/);
  assert.match(renderer,/for\(let i=0;i<34;i\+\+\)/);
  assert.match(renderer,/moonStarFade=1\.0-\.64\*/);
  assert.match(renderer,/moonMicroFade=1\.0-\.62\*/);
  assert.match(renderer,/uMoonOcclusion\*moonHalo\*\.58/);
  assert.match(renderer,/uMoonDirectionWorld/);
  assert.match(renderer,/uMoonOcclusion\)nightTwinkleStars\.material\.uniforms\.uMoonOcclusion\.value=moonMesh\?\.visible\?1:0/);
  assert.doesNotMatch(renderer,/moonHaloPass|lunarBloomPass/);
});

test('daylight sun is a one-time spherical photosphere with aligned direction and no stretched panorama disc',()=>{
  assert.match(renderer,/function createSunSurfaceTexture\(T\)/);
  assert.match(renderer,/function ensureSunMesh\(T\)/);
  assert.match(renderer,/new T\.SphereGeometry\(1,48,32\)/);
  assert.match(renderer,/sunMesh\.name='PStudioSunSphere'/);
  assert.match(renderer,/function configureSunSky\(T,profile\)/);
  assert.match(renderer,/function updateSunSkyMesh\(\)/);
  assert.match(renderer,/sunMesh\.position\.copy\(camera\.position\)\.addScaledVector\(sunDirection,distance\)/);
  assert.match(renderer,/sunMesh\.scale\.setScalar\(radius\)/);
  assert.match(renderer,/configureSunSky\(T,profile\)/);
  assert.match(renderer,/updateSunSkyMesh\(\)/);
  assert.doesNotMatch(renderer,/context\.arc\(sun\.x,sun\.y,sunRadius/);
});
 
test('day and dusk panoramas use a spherical photosphere, richer cloud layers and distinct warm twilight treatment',()=>{
  assert.match(renderer,/const directionUv=\(x,y,z\)=>/);
  assert.match(renderer,/const sun=directionUv\(/);
  assert.match(renderer,/Soft, broken cloud banks and fine cirrus/);
  assert.match(renderer,/pStudioWarmHorizon/);
  assert.ok(presets.getPreset('dusk').skySunY<presets.getPreset('day').skySunY);
});

test('scene viewport grid, axes and origin overlays are independently toggleable and excluded from play/reflections',()=>{
  for(const token of [
    'let editorOverlayVisibility={grid:true,axes:false,origin:true}',
    'function readEditorOverlayVisibility()',
    'function setEditorOverlayVisibility(name,visible)',
    'function getEditorOverlayVisibility()',
    'new T.AxesHelper(3.2)',
    'new T.SphereGeometry(0.075,12,8)',
    'editorAxesHelper.visible=editorOverlayVisibility.axes',
    'editorOriginMarker.visible=editorOverlayVisibility.origin',
    'hide(gridGroup);hide(editorHelperGroup);hide(selectionGroup)'
  ])assert.ok(renderer.includes(token),token);
  assert.ok(renderer.includes('gridGroup.visible=editorOverlayVisibility.grid&&!window.PStudioEngine?.isRunning?.()'));
  assert.ok(renderer.includes('editorHelperGroup.visible=!window.PStudioEngine?.isRunning?.()'));
  for(const token of ['data-scene-overlay="grid"','data-scene-overlay="axes"','data-scene-overlay="origin"','function toggleSceneOverlay(name)'])assert.ok(html.includes(token),token);
});

test('editor grid adapts density and opacity at distance and disposes GridHelper material arrays safely',()=>{
  assert.match(renderer,/function gridDivisionsForDistance\(baseDivisions,distance\)/);
  assert.match(renderer,/function updateEditorGridPresentation\(\)/);
  assert.match(renderer,/const opacity=distance>900\?\.10:distance>520\?\.13:distance>280\?\.16:distance>140\?\.19:\.22/);
  assert.match(renderer,/function disposeGrid\(grid\)/);
  assert.match(renderer,/for\(const material of gridMaterials\(grid\)\)material\?\.dispose\?\.\(\)/);
  assert.match(renderer,/for\(const grid of gridCache\.values\(\)\)\{gridGroup\.remove\(grid\);disposeGrid\(grid\);\}/);
});

test('editor orbit reaches near-vertical top-down and bottom-up views while gameplay camera keeps its full pitch range',()=>{
  assert.match(renderer,/function clampEditorOrbitPitch\(value\)/);
  assert.match(renderer,/if\(window\.PStudioEngine\?\.isRunning\?\.\(\)\)return Math\.max\(-1\.35,Math\.min\(1\.35,pitch\)\)/);
  assert.match(renderer,/const maxElevation=Math\.PI\/2-0\.002/);
  assert.match(renderer,/const minPitch=baseElevation-maxElevation/);
  assert.match(renderer,/const maxPitch=baseElevation\+maxElevation/);
  assert.match(renderer,/offset\.set\(Math\.sin\(azimuth\)\*horizontal,Math\.sin\(elevation\)\*radius/);
  assert.match(renderer,/orbitPitch=clampEditorOrbitPitch\(orbitPitch\)/);
});


test('editor ground grid is hidden while orbiting beneath its plane',()=>{
  assert.match(renderer,/const belowGridPlane=camera\.position\.y<=grid\.position\.y\+0\.05/);
  assert.match(renderer,/grid\.visible=!belowGridPlane/);
  assert.match(renderer,/if\(belowGridPlane\)continue/);
});

test('day dusk night and studio define physically distinct sun elevations and atmosphere controls',()=>{
  const day=presets.getPreset('day'),dusk=presets.getPreset('dusk'),night=presets.getPreset('night'),studio=presets.getPreset('studio');
  for(const [name,profile] of Object.entries({day,dusk,night,studio})){
    for(const field of ['starBrightness','moonGlow','sunIntensity','sunAngularRadius','sunColor','cloudDensity','cloudCoverage','cloudDetail','cloudBase','cloudTop','skySunX','skySunY','skySunZ','skyTurbidity','skyRayleigh','skyMieCoefficient','skyMieDirectionalG','skyExposure','twilightStrength','atmosphereSunColor','moonDirectionX','moonDirectionY','moonDirectionZ','moonIntensity','moonPhase','fogDensity','fogHeightFalloff','fogBaseHeight','fogAnisotropy'])
      assert.ok(Object.prototype.hasOwnProperty.call(profile,field),name+': '+field);
    assert.ok(Math.hypot(profile.skySunX,profile.skySunY,profile.skySunZ)>.9,name+' sun direction');
    assert.ok(profile.fogDensity>0,name+' fog density');
  }
  for(const profile of [day,dusk,studio]){
    assert.ok(Math.abs(profile.skySunX+profile.lightX)<.02,'visible sun and direct light X must align: '+profile.name);
    assert.ok(Math.abs(profile.skySunY+profile.lightY)<.02,'visible sun and direct light Y must align: '+profile.name);
    assert.ok(Math.abs(profile.skySunZ+profile.lightZ)<.02,'visible sun and direct light Z must align: '+profile.name);
  }
  assert.ok(day.sunIntensity>1,'day should retain a bright solar photosphere');
  assert.ok(dusk.sunIntensity>1.2,'dusk should retain a bright warm solar photosphere');
  assert.ok(dusk.sunAngularRadius>1.2&&dusk.sunAngularRadius<1.8,'the dusk sun should remain clearly visible as a cinematic horizon disc');
  assert.ok(renderer.includes("const glowRadius=sunRadius*(dusk?3.2:10)"));
  assert.match(renderer,/const horizonBand=context\.createLinearGradient/,'dusk should include a layered horizon afterglow');
  assert.ok(renderer.includes("const glowRadiusX=width*.17,glowRadiusY=height*.045"));
  assert.ok(day.cloudDetail>.75&&dusk.cloudDetail>.8,'day and dusk require high-detail layered clouds');
  assert.equal(night.sunIntensity,0);
  assert.equal(day.moonIntensity,0);
  assert.equal(dusk.moonIntensity,0);
  assert.ok(night.moonIntensity>.5,'night moon should be visible');
  assert.ok(Math.abs(night.moonDirectionX+night.lightX)<.02,'night moon and moonlight X must align');
  assert.ok(Math.abs(night.moonDirectionY+night.lightY)<.02,'night moon and moonlight Y must align');
  assert.ok(Math.abs(night.moonDirectionZ+night.lightZ)<.02,'night moon and moonlight Z must align');
  assert.ok(day.skySunY>.8,'day sun should be high in the sky');
  assert.ok(dusk.skySunY>0&&dusk.skySunY<.02,'dusk sun should sit on the visible horizon');
  assert.ok(night.skySunY<0,'night sun should be below the horizon');
  assert.equal(night.sunRadius,0,'night fallback must not draw a sun disc');
  assert.equal(night.sunGlow,0,'night fallback must not draw a solar halo');
  assert.ok(dusk.skyTurbidity>day.skyTurbidity,'dusk needs a richer aerosol scattering profile');
  assert.ok(day.skyExposure<.6,'physical daylight sky must be calibrated below PStudio global exposure');
  assert.ok(dusk.twilightStrength>.8,'dusk shader needs a deliberate warm horizon treatment');
  assert.ok(night.moonIntensity>1,'night moonlight should be stronger');
  assert.ok(night.lightIntensity>.8&&night.hemisphereIntensity>.3,'night uses stronger but balanced moonlight fill');
  assert.ok(night.starBrightness>1.4&&night.moonGlow>.6,'night lifts star brightness and lunar aureole');
  assert.ok(night.fogDensity<day.fogDensity,'night haze should be subtler than daytime haze');
});


test('day preset is upgraded to brighter physically based daylight, finer solar disk and layered cloud lighting',()=>{
  const day=presets.getPreset('day');
  assert.ok(day.lightIntensity>=2.5,'direct sun energy is lifted');
  assert.ok(day.hemisphereIntensity>=1,'daylight fill is strengthened');
  assert.ok(day.environmentIntensity>=.9,'PBR environment contribution is strengthened');
  assert.ok(day.cloudDensity>=1&&day.cloudCoverage>=.55&&day.cloudDetail>=.9,'day cloud field has dense high-detail settings');
  assert.ok(day.cloudTop>day.cloudBase+100,'day clouds span a substantial vertical volume');
  assert.ok(day.skyExposure>.5&&day.skyExposure<.6,'physical sky remains calibrated without overexposure');
  assert.ok(day.skyRayleigh>2.5&&day.skyTurbidity>=2,'daytime scattering is tuned for clear but atmospheric blue');
  assert.ok(day.sunAngularRadius>=.25&&day.sunAngularRadius<=.3,'solar disk approaches a physically plausible apparent size');
});

test('day panorama adds a fifth high-frequency cloud octave and fine cirrus without a new full-screen pass',()=>{
  assert.match(renderer,/makeNoiseGrid\(512,256\)/);
  assert.match(renderer,/const nano=sampleNoise\(grids\[4\],u,v\)/);
  assert.match(renderer,/erosion=\(1-fine\)\*detail\*\.04\+\(1-micro\)\*detail\*\.045\+\(1-nano\)\*detail\*\.055/);
  assert.match(renderer,/for\(let i=0;i<\(dusk\?112:260\);i\+\+\)/);
});
test('day panorama adds an adaptive, seamless multi-octave cumulus field without a new full-screen post-process',()=>{
  assert.match(renderer,/function drawDaytimeCloudField\(context,width,height,profile,sun\)/);
  assert.match(renderer,/resolutions=\{mobile:\[768,384\],balanced:\[1024,512\],high:\[1536,768\],maximum:\[1792,896\],ultra:\[2048,1024\]\}/);
  assert.match(renderer,/makeNoiseGrid\(32,16\),makeNoiseGrid\(64,32\),makeNoiseGrid\(128,64\),makeNoiseGrid\(256,128\),makeNoiseGrid\(512,256\)/);
  assert.match(renderer,/x1=\(x0\+1\)%grid\.width/);
  assert.match(renderer,/context\.drawImage\(cloudCanvas,0,0,width,height\)/);
  assert.match(renderer,/if\(name==='day'\|\|name==='dusk'\|\|\(continuous&&Number\(profile\.cloudDensity\)>.025&&Number\(profile\.cloudCoverage\)>.04\)\)drawDaytimeCloudField\(context,width,height,profile,sun\)/);
  assert.match(renderer,/uniform float pStudioSunAngularRadius/);
  assert.match(renderer,/pStudioSolarExponent=mix\(260\.0,155\.0/);
});

test('night preset uses a dedicated dark procedural panorama and never exposes the daylight physical-sky scattering mesh',()=>{
  const night=presets.getPreset('night');
  assert.ok(night.skyTop.toLowerCase()==='#030817');
  assert.ok(night.skyMid.toLowerCase()==='#0b1930');
  assert.ok(night.horizon.toLowerCase()==='#1b2a43');
  assert.match(renderer,/profile\.name!=='night'&&updatePhysicalSkyPreset\(T,profile\)/);
  assert.match(renderer,/if\(physicalSky\)physicalSky\.visible=false/);
  assert.match(renderer,/if\(scenePresetTexture\)scene\.background=scenePresetTexture/);
});

test('physical-sky PMREM failure activates the procedural panorama as both visible sky and available environment source',()=>{
  assert.match(renderer,/scenePresetUsesPhysicalSky=!!\(physicalSkyReady&&nextTarget\)/);
  assert.match(renderer,/try\{nextTexture=createProceduralSkyTexture\(T,profile,skyResolutionScale,!!profileOverride\);?\}/);
  assert.match(renderer,/if\(!nextTarget&&nextTexture&&pmremGenerator\)/);
  assert.match(renderer,/if\(scenePresetTexture\)scene\.background=scenePresetTexture/);
  assert.match(renderer,/else scene\.background=new T\.Color\(profile\.horizon\|\|profile\.skyMid\|\|'#79BCE0'\)/);
});


test('night sky uses a more populated, brighter starfield while preserving the navy-blue palette',()=>{
  assert.ok(renderer.includes("const starBrightness=continuous?Math.max(0,Math.min(1.8,Number(profile.starBrightness)||0)):Math.max(.75,Math.min(1.8,Number(profile.starBrightness)||1))"));
  assert.ok(renderer.includes("for(let i=0;i<12000;i++)"));
  assert.ok(renderer.includes("for(let i=0;i<2600;i++)"));
  assert.ok(renderer.includes("(.12+random()*.55+band*.2)"));
  assert.ok(renderer.includes("const alpha=(.045+random()*.09)*starBrightness*moonMicroFade*horizonFade;"));
  assert.ok(renderer.includes("nightStars:name==='night'?14600:0"));
  assert.ok(renderer.includes("nightPrimaryStars:name==='night'?12000:0"));
});

test('night sky uses a periodic multi-octave Milky Way field and a dense fine-star distribution',()=>{
  assert.match(renderer,/makeNoiseGrid=\(gridWidth,gridHeight\)=>/);
  assert.match(renderer,/sampleNoise=\(grid,u,v\)=>/);
  assert.match(renderer,/x1=\(x0\+1\)%grid\.width/);
  assert.match(renderer,/galaxyWidth=width,galaxyHeight=height/);
  assert.match(renderer,/const structure=clamp01\(/);
  assert.match(renderer,/const dust=clamp01\(/);
  assert.match(renderer,/globalCompositeOperation='screen'/);
  assert.match(renderer,/for\(let i=0;i<12000;i\+\+\)/);
  assert.match(renderer,/night:\[\[0,'#01040B'/);
  assert.ok(renderer.includes("nightStars:name==='night'?14600:0"));
});

test('night Milky Way adds high-frequency filament structure without a separate full-screen pass',()=>{
  assert.match(renderer,/makeNoiseGrid\(768,384\)/);
  assert.match(renderer,/const ultraFine=sampleNoise\(noiseGrids\[4\],u,v\)/);
  assert.match(renderer,/const fiberRidges=Math\.pow\(/);
  assert.match(renderer,/const horizonAirglow=context\.createLinearGradient\(0,height\*\.375,0,height\*\.665\)/);
  assert.match(renderer,/const lunarHorizon=context\.createRadialGradient\(0,0,0,0,0,horizonRadiusX\)/);
  assert.match(renderer,/drawWrappedX\(moonUv\.x,horizonRadiusX/);
});

test('night starfield fades continuously into the lower sky instead of ending at a hard horizontal cutoff',()=>{
  assert.match(renderer,/smoothstep01=\(a,b,value\)=>/);
  assert.match(renderer,/y=8\+random\(\)\*height\*\.515,u=x\/width,v=y\/height/);
  assert.match(renderer,/horizonFade=1-smoothstep01\(\.43,\.515,v\)/);
  assert.match(renderer,/moonStarFade\*horizonFade/);
  assert.match(renderer,/horizonFade=1-smoothstep01\(\.425,\.515,y\/height\)/);
  assert.match(renderer,/night:\[\[0,'#01040B'.*\[\.60,'#102039'\].*\[\.80,'#050D1B'/);
});

test('day and dusk clouds retain clear blue openings and avoid a uniform white haze',()=>{
  assert.match(renderer,/const threshold=\.60-coverage\*\.19/);
  assert.match(renderer,/const cloudBand=smooth\(\.105,\.205,v\)\*\(1-smooth\(\.455,\.515,v\)\)/);
  assert.match(renderer,/const duskWarmth=isDusk\?clamp01\(solarFacing\*\.48\+warmEdge\*\.35\):0/);
  assert.match(renderer,/Math\.min\(isDusk\?\.78:\.86,alpha\*\(isDusk\?\.88:\.94\)\)/);
  assert.match(renderer,/if\(name==='day'\|\|name==='dusk'\|\|\(continuous&&Number\(profile\.cloudDensity\)>.025&&Number\(profile\.cloudCoverage\)>.04\)\)drawDaytimeCloudField/);
  assert.equal(presets.getPreset('day').fogDensity,0.00145,'global day fog is deliberately unchanged');
  assert.equal(presets.getPreset('dusk').fogDensity,0.0018,'global dusk fog is deliberately unchanged');
});

test('bright night stars receive restrained diffraction flares and animated depth-tested twinkle points',()=>{
  assert.match(renderer,/six-fold diffraction flare/);
  assert.match(renderer,/function ensureNightTwinkleStars\(T\)/);
  assert.match(renderer,/function updateNightTwinkleStars\(\)/);
  assert.match(renderer,/uTime\*aSpeed\+aPhase/);
  assert.match(renderer,/depthTest:true,depthWrite:false,blending:T\.AdditiveBlending/);
  assert.match(renderer,/updateNightTwinkleStars\(\)/);
});

test('studio preset disables both painted and volumetric cloud layers',()=>{
  const cloudStart=renderer.indexOf("if(name==='day'||name==='dusk'){");
  const cloudEnd=renderer.indexOf('const glowRadius=',cloudStart);
  assert.ok(cloudStart>=0&&cloudEnd>cloudStart,'static cloud rendering must be explicitly gated by day/dusk presets');
  assert.match(renderer,/activeEnvironmentPreset='day'/);
  assert.match(renderer,/activeEnvironmentPreset=String\(profile\.name\|\|'day'\)/);
  assert.match(renderer,/cloudTierActive=!memorySafetyApplied/);
  assert.match(renderer,/volumetricCloudsEnabled=activeEnvironmentPreset!=='studio'&&!!\(cloudTier\?\.clouds&&cloudTierActive&&volumetricCloudPass\)/);
  assert.match(renderer,/volumetricCloudsEnabled=effects&&!!base\.clouds&&!!volumetricCloudPass&&activeEnvironmentPreset!=='studio'/);
  assert.match(renderer,/volumetricCloudsEnabled=!!enabled&&!memorySafetyApplied&&!!volumetricCloudPass&&activeEnvironmentPreset!=='studio'/);
  assert.equal(presets.getPreset('studio').name,'studio');
});


test('night panorama keeps full-resolution Milky Way detail and wraps its longitude seam',()=>{
  assert.match(renderer,/galaxyWidth=width,galaxyHeight=height/);
  assert.match(renderer,/texture\.wrapS=T\.RepeatWrapping;texture\.wrapT=T\.ClampToEdgeWrapping/);
  assert.match(renderer,/texture\.mapping=T\.EquirectangularReflectionMapping/);
});

test('moon keeps natural apparent angular diameter and high sphere tessellation',()=>{
  assert.match(renderer,/new T\.SphereGeometry\(1,64,48\)/);
  assert.match(renderer,/Math\.tan\(0\.27\*Math\.PI\/180\)/);
});


test('dusk atmosphere uses layered twilight scattering, a defined solar core and bounded color grain',()=>{
  assert.match(renderer,/pStudioSunAngularRadius/);
  assert.match(renderer,/pStudioSolarExponent=mix\(260\.0,155\.0/);
  assert.match(renderer,/pStudioPeachHorizon/);
  assert.match(renderer,/pStudioAtmosphereGrain\*0\.00045/);
  assert.equal(presets.getPreset('dusk').twilightStrength,1);
  assert.ok(presets.getPreset('dusk').skyRayleigh>2.8);
  assert.ok(presets.getPreset('dusk').cloudCoverage>0.45&&presets.getPreset('dusk').cloudCoverage<0.55);
});

test('day and dusk panorama solar glow and cloud layers wrap cleanly across the longitude seam',()=>{
  assert.match(renderer,/const drawWrappedX=\(x,margin,draw\)=>/);
  assert.match(renderer,/drawWrappedX\(sun\.x,width\*\.18/);
  assert.match(renderer,/drawWrappedX\(x,rx\+2/);
  assert.match(renderer,/drawWrappedX\(x,length\+4/);
  assert.match(renderer,/drawWrappedX\(sun\.x,glowRadius/);
});

test('camera world matrices are synchronized before camera-relative sky and celestial rendering',()=>{
  const drawStart=renderer.indexOf('function drawFrame()');
  const drawEnd=renderer.indexOf('function ',drawStart+20);
  const drawBlock=renderer.slice(drawStart,drawEnd);
  assert.ok(drawBlock.indexOf('camera.updateMatrixWorld(true)')>=0);
  assert.ok(drawBlock.indexOf('physicalSky.position.copy(camera.position)')>drawBlock.indexOf('camera.updateMatrixWorld(true)'));
  assert.match(drawBlock,/physicalSky\.updateMatrixWorld\(true\)/);
  assert.ok(drawBlock.indexOf('updateMoonSkyMesh()')>drawBlock.indexOf('camera.updateMatrixWorld(true)'));
  assert.ok(drawBlock.indexOf('updateSunSkyMesh()')>drawBlock.indexOf('camera.updateMatrixWorld(true)'));
});


test('dusk sun is placed in the default editor camera hemisphere and remains synchronized with direct light',()=>{
  const dusk=presets.getPreset('dusk');
  const cameraLength=Math.hypot(6,5,8);
  const cameraForward=[-6/cameraLength,-5/cameraLength,-8/cameraLength];
  const sun=[dusk.skySunX,dusk.skySunY,dusk.skySunZ];
  const sunLength=Math.hypot(...sun);
  const alignment=cameraForward.reduce((sum,value,index)=>sum+value*sun[index]/sunLength,0);
  assert.ok(alignment>0.88,'dusk sun must face the default editor camera instead of being behind it');
  assert.ok(Math.abs(dusk.skySunX+dusk.lightX)<.02);
  assert.ok(Math.abs(dusk.skySunY+dusk.lightY)<.02);
  assert.ok(Math.abs(dusk.skySunZ+dusk.lightZ)<.02);
  assert.ok(dusk.sunAngularRadius>1.2,'sun disc should be distinguishable at the 3D viewport scale');
  assert.ok(dusk.cloudCoverage<0.55,'the dusk cloud layer must not bury the solar disc');
});

test('night moon is explicitly blue-white tinted and harmonizes with the atmosphere',()=>{
  const night=presets.getPreset('night');
  assert.equal(night.moonColor,'#C7DCFF');
  assert.ok(night.moonGlow>1);
  assert.match(renderer,/uMoonTint/);
  assert.match(renderer,/float limb=pow\(1\.0-facing,2\.7\)/);
  assert.match(renderer,/uniform float uEarthshineStrength/);
  assert.match(renderer,/vec3\(0\.86,0\.94,1\.02\)/);
  assert.match(renderer,/mix\(earthshine,directColor,terminator\)/);
});


test('SH probe interpolation caches per-object coefficients and invalidates on movement or probe generation changes',()=>{
  for(const token of [
    'const objectProbeRadianceCache=new WeakMap()',
    'probeVolumeGeneration',
    'probeRadianceCacheHits++',
    'probeRadianceCacheRecomputes++',
    'cache.lastPosition.distanceToSquared(cache.position)>0.0004',
    'cache.generation!==probeVolumeGeneration',
    'dynamicProbeCache[index]'
  ])assert.ok(renderer.includes(token),token);
});

test('opt-in dynamic GI incrementally captures a rasterized one-bounce SH cache and explicitly does not claim ray tracing',()=>{
  for(const token of [
    'function serviceDynamicRadianceCache(now)',
    'function dynamicLightCacheSignature(snapshots=collectDynamicLightSnapshots())',
    'function resetDynamicProbeCache(signature)',
    'probeCaptureActive=true',
    'dynamicLights.values()',
    'DYNAMIC_PROBE_UPDATE_INTERVAL_MS',
    'setDynamicGI:enabled=>',
    'raster-captured-one-bounce-dynamic-light-sh-cache',
    'rayTraced:false',
    'Bake an SH probe volume with bakeEnvironmentGI() before enabling the dynamic radiance cache.'
  ])assert.ok(renderer.includes(token),token);
  assert.ok(html.includes('id="dynamic-gi-toggle"'));
});

test('project backup Scene Object reconstruction preserves v1 ECS Components and legacy v0 payloads', () => {
  const start = html.indexOf('function copySavedEcsComponentPayload');
  const end = html.indexOf('function validateAndBuildBackup', start + 1);
  assert.ok(start >= 0 && end > start);
  const source = html.slice(start, end);
  const copyPayload = new Function('window', source + '\nreturn copySavedEcsComponentPayload;')({
    PStudioECS: { sceneComponentSchemaVersion: 1 }
  });
  const legacyArray = { ecsComponents: [{ type: 'Health', data: { hp: 25 } }] };
  const restoredArray = copyPayload(legacyArray, {});
  assert.equal(restoredArray.ecsComponentsVersion, 0);
  assert.deepEqual(restoredArray.ecsComponents, legacyArray.ecsComponents);

  const legacyMap = { ecsComponents: { Inventory: { items: { potion: 2 } } } };
  const restoredMap = copyPayload(legacyMap, {});
  assert.equal(restoredMap.ecsComponentsVersion, 0);
  assert.deepEqual(restoredMap.ecsComponents, legacyMap.ecsComponents);

  const v1 = {
    ecsComponentsVersion: 1,
    ecsComponents: [
      { type: 'Renderable', data: { assetName: 'tree.glb', scale: 2 } },
      { type: 'PluginSettings', data: { enabled: true } }
    ]
  };
  const restoredV1 = copyPayload(v1, {});
  assert.equal(restoredV1.ecsComponentsVersion, 1);
  assert.deepEqual(restoredV1.ecsComponents, v1.ecsComponents);
});

test('project backup preserves opaque future ECS schemas and rejects malformed/current oversized payloads', () => {
  const start = html.indexOf('function copySavedEcsComponentPayload');
  const end = html.indexOf('function validateAndBuildBackup', start + 1);
  const copyPayload = new Function('window', html.slice(start, end) + '\nreturn copySavedEcsComponentPayload;')({
    PStudioECS: { sceneComponentSchemaVersion: 1 }
  });
  const future = {
    ecsComponentsVersion: 7,
    ecsComponents: { schema: 'future-map', records: [{ type: 'FutureType', data: [1, 2, 3] }] }
  };
  const copy = copyPayload(future, {});
  assert.deepEqual(copy, future);
  assert.throws(() => copyPayload({ ecsComponentsVersion: 'future', ecsComponents: [] }, {}), /version is invalid/);
  assert.throws(() => copyPayload({ ecsComponentsVersion: 1, ecsComponents: { invalid: true } }, {}), /must be an array/);
  assert.throws(() => copyPayload({ ecsComponentsVersion: 1, ecsComponents: Array.from({ length: 129 }, (_, i) => ({ type: 'C' + i, data: {} })) }, {}), /at most 128/);
  assert.throws(() => copyPayload({ ecsComponents: { a: 'x'.repeat(1024 * 1024 + 1) } }, {}), /1 MB/);
});

test('project backup normalization preserves valid time, weather, wind and transition values', () => {
  const start=html.indexOf('const normalizeBackupEnvironment=source=>{');
  const end=html.indexOf('const environment=normalizeBackupEnvironment(sourceEnvironment);',start);
  assert.ok(start>=0&&end>start);
  const helper=html.slice(start,end);
  assert.match(helper,/weatherModes=\['clear','cloudy','overcast','rain','storm'\]/);
  assert.match(helper,/timeOfDay,0,24,fallbackTime/);
  assert.match(helper,/windSpeed,0,8,\.35/);
  assert.match(helper,/transitionSeconds,\.05,60,2\.4/);
  assert.match(helper,/windTransitionSeconds,\.05,60,1\.6/);
  assert.doesNotMatch(helper,/timeOfDay:presetTime/);
});

test('scene environment normalization preserves custom time and time scale within safe bounds',()=>{
  assert.match(html,/timeOfDay:clamp\(source\.timeOfDay,0,24,presetTime\)/);
  assert.match(html,/timeScale:clamp\(source\.timeScale,0,100,0\)/);
  assert.match(html,/timeOfDay:name==='dusk'\?19:name==='night'\?23:12/);
  assert.match(html,/timeOfDay:23\.25/);
});
