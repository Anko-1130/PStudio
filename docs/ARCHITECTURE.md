# PStudio Architecture and Audit Notes

This document records the current repository structure and the responsibilities of each subsystem. It is intended to be the shared technical reference for future PStudio work. Update it whenever an API contract, ownership boundary, or execution path changes.

## Product direction

PStudio is a general-purpose game development environment. Its core is not tied to a particular game, IP, genre, or combat system. The intended scope includes 2D and 3D games, action games, RPGs, simulations, puzzle games, visual novels, and large-world projects.

Core engine systems belong in PStudio. Game-specific experiments and reference rules must remain outside the default runtime unless they are deliberately generalized and reviewed.

## Two separate ps execution paths

### Normal ps programs

`templates/index.html` sends source code to Flask `/run` or `/compile`.

`app.py` owns the normal language pipeline:

1. `tokenize()` creates indentation-aware tokens.
2. `parse()` builds the ps AST.
3. `validate_ast()` checks the AST and allowed built-ins.
4. `generate_cpp()` emits C++17.
5. `/run` compiles with `g++ -std=c++17` and executes a temporary binary.
6. `/compile` returns generated C++ without executing it.
- Branch/loop-assigned variables are hoisted into their owning C++ function scope using checked optional storage; an unset value raises a runtime error rather than becoming an invalid out-of-scope reference.
- C++ range-loop variable types use iterator `value_type`, including proxy iterators such as `std::vector<bool>`.
- ps division uses floating-point semantics in both the C++ backend and the retained PS interpreter; prefix increment/decrement update their target.

The normal ps path and the browser game-script path are intentionally distinct. Do not add game-only APIs to normal C++ generation without defining their C++ semantics.

### Browser game scripts

When Play is pressed, `static/pstudio_engine.js` sends the project's ps scripts to `/game/prepare`.

`app.py` parses and validates those scripts with `allow_game=True`, then returns ASTs. The browser runtime executes the ASTs locally:

- `start()` runs once per attached Game Object when a game starts.
- `update(dt)` runs from the browser animation loop.
- `on_collision(other)` is dispatched on collision-enter.
- ECS `ScriptLifecycle` and `ScriptState` Components own per-object script lifecycle and global variables; `ScriptSystemState` owns per-Entity `.ps` System locals. The runtime service continues to execute ASTs and schedule browser callbacks.

Do not send a server request every frame. Preserve the division between server-side parsing/validation and client-side game execution.

## Repository map

### Server and language

- `app.py`: Flask routes, ps lexer/parser/validator, C++17 generator, game-script preparation, retained PS interpreter, process limits. The PS token regex and indentation regex are compiled once per worker; tokenization accumulates UTF-16 editor columns as the regex iterator advances, visiting each code point once without repeated prefix encoding or a per-character offset array.
- `network.py`: standalone HTTP/HTTPS/JSON helper. It is not currently a browser game-script API.
- `requirements.txt`: Python runtime dependencies.
- `Procfile`: Gunicorn web-process entrypoint.

### IDE and game runtime

- `templates/index.html`: IDE, navigation, project explorer, source editor, scene view, Inspector, asset import, project backup, language switching.
- `static/pstudio_engine.js`: 2D preview, browser game-script interpreter, game lifecycle, input, render-command generation and game-loop scheduling. The per-frame Scene Object owner index and filtered physics-command map are reused scratch Maps; owner lookup for collected draw commands is indexed rather than repeatedly scanning the Scene Object array.
- `static/pstudio_3d_engine.js`: Three.js renderer, GLTF/GLB loading, model instances, materials, camera controls, shadows, HDR/IBL, preset-driven solar elevation, moonlight, Rayleigh/Mie physical sky, twilight enhancement and procedural fallback, adaptive height-aware volumetric fog/clouds, depth-aware PBR water plus an isolated, downscaled planar Mirror Water reflection pass, SH probes, UV lightmaps, LOD, BVH-accelerated CPU raycasts, occlusion, GPU particle rendering, instancing and world chunks.
- `static/pstudio_physics.js`: fixed-step physics, capsule character controller, static collision geometry and moving-platform state.
- `static/pstudio_ecs.js`: ECS Entity/Component storage, typed schemas, persistent Scene Component serialization, lifecycle bridging and deterministic System scheduling.
- `static/pstudio_ecs_*.js`: domain bridges for Input, Audio, Collision, Gameplay, Physics, Rendering, Streaming, Time, UI, VFX, Materials, Scene, Script, Modules and Inspector; these adapt ECS state to the existing platform, renderer and editor services.
- `static/pstudio_gameplay.js`: retains the public ps gameplay API and no-ECS fallback; while ECS is available, the compatibility surface delegates migrated state and definitions to `PStudioECSGameplay`.
- `static/pstudio_game_ui.js`: in-game HUD and DOM panels.
- `static/pstudio_assets.js`: IndexedDB-backed binary model-asset storage.

### Shared infrastructure

- `static/pstudio_events.js`: namespaced event dispatch and subscriptions. Once-fired and manually removed AbortSignal subscriptions detach their abort handler immediately, preventing completed listener registrations from retaining cleanup closures.
- `static/pstudio_platform.js`: browser capability, storage and scheduling facade.
- `static/pstudio_jobs.js`: cooperative asynchronous job queue. It is not a Web Worker pool; synchronous CPU work still blocks the main thread. Cancellation of a running job is cooperative: `cancel()` requests abort, but its concurrency slot remains occupied until the task settles; queued jobs are removed and rejected immediately.
- `static/pstudio_modules.js`: dependency-aware module registry. Most engine scripts are still loaded as core scripts, not dynamically unloaded modules.
- `static/pstudio_resources.js`: CPU/GPU resource registry, leases, LRU accounting and budget trimming. Its counters are not total browser or physical GPU memory measurements.
- `static/pstudio_graphics_resource_core.mjs` and `static/pstudio_graphics_shader_core.mjs`: independent PGEI resource/shader ownership, staged GPU-resource restoration and staged shader recompilation. CPU copies for GPU rehydration are opt-in (`retainCpuCopy`); ordinary GPU resources do not silently acquire a second CPU-sized copy. Retained CPU shadows are included in the Resource Core CPU budget, with a per-resource default of 16 MiB and a hard configurable ceiling of 64 MiB. CPU-owned geometry buffers instead restore from their retained Geometry Core lease. PGEI's small persistent Material/Atmosphere/Water uniform buffers retain a bounded 1 MiB recovery shadow so updates are not lost after device replacement.
- PGEI backend recovery stages replacement shaders, GPU resources, pipelines and lighting uploads on a candidate backend before committing. Resource recovery uses a reversible three-phase commit: preflight every transaction, activate all replacement handles while retaining previous handles, then finalize old-handle disposal only after all activations succeed. Failed activation rolls back in reverse order; the Resource Core lock is always released. It pauses compute dispatch, locks lighting/cluster mutations, rejects pre-existing in-flight compute or lighting uploads, and pauses scene submission. On candidate failure it releases staged allocations and retains the previously active backend. The source-level tests use deterministic mock backends; they do not certify physical GPU/device-loss behavior.

### Examples, references and tests

- `examples/`: small 2D and 3D RPG sample scripts and a starter scene.
- `archive/`: intentionally unloaded experimental reference material. It is not part of PStudio Core.
- `tests/`: Python, C++17 integration, and Node.js regression suites.
- `.github/workflows/ci.yml`: automated test workflow for pushes and pull requests.

## Core runtime ownership boundaries

- The IDE owns project serialization, selected object state, Inspector fields and calls into the renderer.
- The game runtime owns ps callback state and emits frame render commands.
- `draw_mirror_water` is a browser game-script API (5–7 arguments) and remains separate from the legacy `draw_water` command; the IDE's persistent Mirror Water object uses the same renderer command path. The scene viewport exposes independently persisted Grid, Axes and Origin overlays; editor helpers are hidden during Play and excluded from planar water reflections.
- The 3D renderer owns Three.js resources and rendering caches.
- `PStudioPhysics` retains fixed-step integration, contact generation and collision resolution; ECS `PhysicsBody` owns persistent body configuration while `PhysicsState` / `PhysicsTransform` expose gameplay-facing runtime snapshots.
- ECS is authoritative for migrated game-world Entity/Component state and deterministic gameplay Systems. Scene Object/project adapters and public ps APIs remain compatibility surfaces; the no-ECS fallback remains available when the bridge is unavailable. GPU/Three.js resources, DOM, asset storage, async jobs and browser frame scheduling remain service-owned.
- The resource manager can coordinate registered resources, but it does not intercept every Three.js allocation or track total device memory.

Keep these boundaries explicit. Avoid silently duplicating ownership of transforms, physics bodies, model resources, or game state.

## Rendering and physics contracts

### Rendering

- The visible scene-editor sky is a 2048×1024 preset panorama with aligned solar direction, layered day/dusk cirrus, and a detailed night Milky Way/star/moon treatment. Night uses seam-safe multi-octave noise for galactic filaments and dust lanes with a slightly darker blue-black base; nebula generation is half-resolution before upscaling. Static and volumetric cloud layers are disabled in studio mode; decorative cloud banks are restricted to day/dusk. Day/dusk/studio retain the Three.js Rayleigh/Mie Sky model for PMREM lighting only, with a sky-local exposure compensation; the global renderer exposure is not reduced. A matching panorama PMREM is the fallback. The distant ground grid adapts density/opacity and safely disposes its material array; editor orbit stays above the ground plane while gameplay camera motion retains its wider pitch range.
- Regular baked SH probe volumes are stored in x-fastest grid order and sampled with trilinear interpolation; sparse/legacy probe sets use the bounded inverse-distance fallback. Per-object SH blends are cached and recomputed only after object movement or a probe-generation change. SH coefficients are sanitized at the runtime and TSL GPU-upload boundaries: non-finite inputs become zero and finite magnitudes are bounded to ±10,000 before temporal blending, decay or uniform upload, preventing invalid bake data from propagating NaNs/Infinities into PBR materials.
- The optional Dynamic GI switch requires a baked SH probe volume. It incrementally captures one probe at a time from existing dynamic point/spot lights using a CubeCamera and LightProbeGenerator, then adds those SH coefficients to the static probe field. This is a raster-captured, one-bounce diffuse-light approximation, not hardware ray tracing, full DDGI, or complete multi-bounce dynamic GI. Capture cadence is headroom-aware and implemented in the separate `pstudio_rendering_gi.mjs` runtime module. Light changes dirty only probes inside the old/new light influence regions; captured SH coefficients are temporally blended in place, and removed-light contributions fade out before being retired. The module owns pure, GPU-independent probe scheduling and SH smoothing helpers so these rules stay small and unit-testable independently of the renderer. Ultra uses a 192px cube capture while lower profiles use smaller targets; at most one probe capture is serviced per main render frame.
- Rendering telemetry exposes frame interval/FPS estimates, frame p95, CPU render-submission time, GPU timer-query time when available, draw calls, triangles, geometry/texture counts and estimated resource memory. GPU timer-query support depends on `EXT_disjoint_timer_query_webgl2`; CPU render-submission time is not total CPU frame time, GPU memory figures are resource-registry estimates, and GPU frame-budget percentage is not total GPU utilization.
- Per-frame render counters and CPU/GPU render timings are snapshotted before the optional off-screen Dynamic GI CubeCamera capture. The capture can still affect observed frame pacing, but it is excluded from main-scene render-submit/GPU timing and draw-call counters.
- Continuous dynamic resolution uses fresh asynchronous GPU timer-query samples when available. If GPU timing is unavailable, disjoint or stale, visible-page frame pacing may propose a lower drawing-buffer scale only through a reversible 30-sample A/B trial against the preceding 30-sample reference. The lower scale is retained only when mean frame interval improves by at least 2.5%; otherwise the previous scale is restored and further fallback downscales are blocked until the quality profile resets. Background-tab pauses, initial frames and long scheduling stalls are rejected. Frame pacing is never treated as GPU time and never lowers pass quality. The active measurement and validation state are exposed in performance diagnostics.
- Post-processing failures use a fail-open policy: a failing God Rays pass first retries through the existing Bloom fallback; if the composer still fails, the renderer switches to direct scene rendering instead of propagating the post-processing exception. The fallback state and bounded error reason are exposed in render statistics. Reapplying a quality preset or explicitly changing a post-processing effect retries the composer; a failed composer is not retried every frame.
- The production WebGPU bridge uses the shared `pstudio_rendering_migration.mjs` scene-session API; the former standalone compatibility-lab UI and module have been retired. It performs strict material preflight, initializes the WebGPU backend, converts supported built-in MeshBasic/Lambert/Phong/Toon/Matcap/Normal/Standard/Physical, LineBasic/LineDashed, Points and Sprite materials into matching r187 NodeMaterials, applies the native NPR Toon lighting model, and runs the TSL RenderPipeline. Explicit external GLSL adapters are registered through `window.PStudioRenderingMigration.registerPStudioTSLMaterialAdapter(id, { matches, create })`; the source material sets `userData.pstudioTSLAdapterId = id`, and `create(context)` must return a Three.js NodeMaterial. Unknown or unregistered ShaderMaterial/custom hooks remain rejected by preflight rather than being silently dropped. Shared-material identity, transactional rollback, adapter disposal and WebGL2 source-material restoration are preserved.
- The WebGPU scene-session path builds one seamless equirectangular radiance map from the immutable shared environment state. That exact `DataTexture` is used twice: sampled by a TSL sky dome through `equirectUV` and assigned to `scene.environment` for PBR image-based lighting. The map contains the preset horizon/top/ground palette, directional sun and moon contributions, stable night stars, and a periodic multi-octave static cloud field for day/dusk. Longitude noise wraps at the equirectangular seam. The map is regenerated only on explicit preset changes, never in the frame loop; the production scene-session selects 512px on very low-memory devices and 1024px otherwise. Sky geometry follows the camera with depth writes/tests disabled and is disposed with the session. This is a static sky/IBL/cloud-radiance stage, not yet the full Rayleigh/Mie physical-sky, view-dependent volumetric cloud, height fog, water/reflection or lighting/GI/shadow parity port; those effects remain gated for later TSL work.
- The shared frame-budget broker (`pstudio_rendering_budget.js`) changes mirror-reflection interval/resolution, Dynamic GI capture permission/cadence, and volumetric cloud/fog/contact-shadow step counts only from fresh GPU timer samples. It returns a reusable state object without per-frame allocations. Frame interval, CPU submission time and browser scheduling are not accepted as GPU load. Camera motion raises reflection priority; dynamic scenes refresh at a short cadence, while static scenes reuse cached planar reflections for 24 frames. Explicit memory-safety guards remain separate from the adaptive frame-budget broker. This prevents independent subsystems from making conflicting quality decisions and exposes the allocation in performance diagnostics.
- Touch input is treated as input-capability telemetry, not a proxy for GPU capability. The selected quality preset and authored scene density do not change because an input device is touch-enabled. Actual drawing-buffer resolution remains bounded by exposed texture-size, pixel and memory limits; a separate, observable emergency memory-safety guard may suppress effects only when required. Diagnostics expose the active render effects and any memory-safety restriction.
- Scene lighting and atmospheric settings are normalized once by the GPU-independent `pstudio_rendering_environment.js` module into an immutable shared environment state. The same normalized sun direction, sun color, fog density/height/anisotropy, cloud density/coverage/detail/base/top, and water reflection tint/absorption are applied to cloud, volumetric fog, contact-shadow, and water material uniforms when a scene environment preset changes. The TSL pipeline composes shared beauty/depth/normal/metal-roughness attachments with AO, SSR, contact shadows, volumetric clouds/fog, God Rays, Bloom and anti-aliasing. TRAA adds a velocity MRT only while temporal reprojection is enabled; switching between TRAA and SMAA spatial AA reconfigures the MRT and rolls back on failure. Water depth prepass and ReflectorNode are integrated as separate TSL passes. The production bridge uses its isolated migration canvas during staged promotion and does not replace the visible editor scene before compatibility gates pass.
- The production renderer still keeps WebGL2 as the visible default until the live scene passes the compatibility gate and a supported WebGPU device successfully initializes on its separate canvas. The bridge provides staged promotion and WebGL2 recovery on WebGPU initialization failure or device loss. TSL foundations now include Forward+ ClusteredLightsNode PBR, 9-coefficient SH irradiance and GPU probe capture, terrain/foliage/water, NPR Toon, celestial materials, GPU particles/trails, volumetric atmosphere, post-processing and CSM. This is an implementation/automated-regression milestone, not a declaration of hardware parity: browser/device image comparison, frame-time and memory profiling, long-duration stability and device-loss recovery still require real WebGPU hardware. The production-ready flag intentionally remains false until those checks are completed. The import map pins matching Three.js r187 core, addons, TSL and WebGPU entries; the GLTF worker uses a self-contained r187 ESM bundle and r187-matched Meshopt, KTX2 and Draco modules.
- Generated terrain meshes use a dedicated height/slope/noise PBR shader layer. It is attached only to the procedural terrain material path; imported GLTF material preservation and existing water/foliage shader hooks remain separate.
- The Three.js dependency smoke suite imports the installed r187 core, GLTF/loader and post-processing addons, the TSL and WebGPU entry points and `three-mesh-bvh` before the JavaScript regression suite. This validates package exports and module loading but does not replace real-browser rendering or Android GPU profiling.
- The BVH accelerator is pinned to `three-mesh-bvh` 0.10.0; geometry builds use the current `targetLeafSize` option rather than the deprecated `maxLeafTris` name.
- High/ultra quality profiles enable GTAO when the addon is available. Shadow-map allocation is capped by the active WebGL `MAX_TEXTURE_SIZE` and device-memory class, including during adaptive quality changes.
- Foliage standard/physical materials add a directional, double-sided backlight transmission term using the existing `directionalLights` uniforms. The feature is material-local, keeps the original wind deformation hook, and can be tuned through GLTF `userData` extras.
- Contact shadows are a depth-aware, short-range screen-space ray march using the renderer's existing depth prepass. They are enabled by default for high/ultra profiles, disabled on mobile/balanced, obey adaptive/memory safety, and can be overridden with `PStudio3D.setContactShadows`. This effect is limited to visible depth data and is not a replacement for CSM or a full ray-traced shadow solution.

- Preserve source GLTF materials and their textures unless an explicit material override or supported lighting feature requires a controlled change.
- Preserve animation clips, skinning, hierarchy, morph data and model transforms. Generic automatic instancing only combines opaque, static, same-geometry/same-material nodes; animated ancestry, skinning, morph targets, transparent/transmissive materials, water/wind roles, custom shadow materials and baked per-object probe lighting are excluded.
- Generic repeated static nodes are grouped by geometry, material, stream chunk, render order, layer mask and shadow flags. Their transforms are stored relative to the owning model/stream chunk; their instance buffers use static usage. Explicit foliage/tree batches retain dynamic transforms and their existing update path.
- Keep quality features enabled according to the selected quality profile; do not mask performance problems by silently downgrading quality.
- Automatic LOD must retain source geometry and must not override explicit named GLTF LODs. Generated LOD levels are shared per source geometry and are owned/disposed with the cached model asset, not with an individual scene instance.
- BVH generation is deferred to browser idle time for sufficiently large geometry; small geometry is left on normal raycasting, and failed BVH builds are not retried continuously. Raycasting remains correct through the Three.js fallback.
- KTX2Loader/Basis Universal transcoding supports assets that already contain KHR_texture_basisu. It does not encode ordinary PNG/JPEG images into KTX2 at runtime; asset encoding is a separate import/build step and must not silently resample or discard source detail.
- Model import and GLB preparation emit phase/progress events. Progress is reported only where a real byte/item count exists; IndexedDB persistence is represented as a phase because the current browser storage API does not expose byte-level write progress.
- Occlusion is optional CPU ray-based visibility testing accelerated by BVH when available; it is not hardware GPU occlusion queries.
- Spatial SH probe GI and its iterative diffuse bounces are approximations, not physically complete dynamic path tracing.
- UV lightmaps use a per-triangle atlas and probe-derived diffuse irradiance. They are not a seam-aware UV unwrap or full direct-shadow bake.
- World chunk streaming currently follows the 3D camera path; a generic 2D partition scheduler is not yet implemented.

### Physics

- Physics uses a fixed simulation step with a bounded accumulator.
- The character controller is capsule-focused and does not claim to be a fully general rigid-body solver.
- Static collision includes planes, boxes, triangle colliders, generated terrain and sampled GLB model triangles.
- Moving-platform state must be discarded when the platform/collider leaves the active scene.
- Static terrain/model collider geometry should be cached when its source geometry and transform are unchanged, then pruned when no longer active.

## Server execution safeguards

Current limits in `app.py`:

- HTTP request body: 2 MiB.
- Normal ps source: 512 KiB.
- Normal ps stdin: 128 KiB.
- Concurrent `/run` requests per Python process: 2.
- C++ compilation timeout: 30 seconds.
- Program execution timeout: 30 seconds.
- Captured stdout: 1 MiB.
- Captured stderr: 256 KiB.
- The retained PS interpreter has a 100,000 AST/loop-step budget per top-level execution and a 1 MiB accumulated-output limit. Nested function calls share the active execution budget.

These measures bound inputs, runtime duration, captured output and in-process concurrency. They do **not** create an operating-system sandbox, memory cgroup, syscall filter, or network isolation for generated binaries.

## Current high-priority risks and boundaries

These are audit findings to keep visible rather than silently implying they are solved:

1. **Discord integration retirement:** Discord Bot runtime, PS Discord built-ins, public routes, and related dependencies have been removed from the product scope. This is an intentional feature removal, not an implemented multi-tenant Discord service. Do not reintroduce the integration without a separate security design, authentication, tenant ownership, and secret-management review.
2. **Normal C++ process isolation (P1):** source generation is constrained by the ps grammar and the child process has time/output caps, but it is not isolated with OS-level memory, filesystem, syscall or network restrictions. Do not treat the endpoint as a hostile multi-tenant code sandbox.
3. **Network runtime reachability:** `network.py` now enforces public-IP-only DNS resolution, pins the validated sockaddr to the connection to prevent DNS rebinding, revalidates every HTTP(S) redirect, disables environment proxies, strips sensitive headers across origins, and bounds timeout/response bytes. Regression coverage is in `tests/test_network_security.py`. The helper remains deliberately unexposed through normal PS built-ins and public browser game-script APIs; keep that boundary until a separate capability/quotas design is reviewed.
4. **Browser validation:** source/Node tests do not replace real WebGL, Android touch input, IndexedDB quota, GLTF texture loading, Render deployment or browser GPU validation.
5. **World-scale limitations:** physics and chunk streaming have documented constraints; avoid advertising them as a complete general physics engine or a fully generalized 2D/3D world streaming system.

## Test commands

From the repository root:

```bash
python -m unittest discover -s tests -p "test_*.py" -v
node --test tests/*.test.js
```

The GitHub Actions workflow runs both suites. Python tests include actual generated C++17 compilation/execution when `g++` is installed. Passing these suites does not establish Android/WebGL or Render deployment correctness.

## Change discipline

For future modifications:

1. Fetch the current file and SHA before editing.
2. Identify the owning subsystem and its public API/compatibility contract.
3. Reproduce the bug or add a focused regression test first.
4. Make the smallest change that fixes the root cause without reducing quality.
5. Run the relevant focused tests and the complete CI suite.
6. Inspect the resulting commit and current branch state.
7. Record limitations and untested environments honestly.
8. Keep this document and README aligned with the actual code.


## GLTF asset display path

The asset UI stores GLB and bundled JSON glTF data in IndexedDB under the original asset name. GLB is decoded by `static/pstudio_gltf_worker.js`; JSON glTF is loaded by the renderer-compatible Three.js GLTFLoader using a Blob URL because the worker parser intentionally validates the GLB 2.0 binary header. The renderer then reconstructs/instances the scene, prepares textures, and renders it.

Worker hydration failures can use the main-thread GLTFLoader fallback when the input is not structurally invalid and the failure does not indicate memory exhaustion. Model errors are surfaced as `pstudio-model-error` events, with retry/status APIs owned by `PStudio3D`. The editor's “added to scene” message confirms scene registration only; it does not claim that asynchronous model loading or GPU preparation has completed.

## ECS Migration Reference

### Cinematic game-script APIs

The four Step 4 APIs remain browser-game-runtime-only and are registered in `GAME_FUNCTIONS` for `validate_ast(..., allow_game=True)`. They do not enter the regular C++17 built-in table:

- `camera_shake(intensity, duration)` delegates a bounded transient impulse to `PStudio3D.cameraShake()`; the renderer applies it only while drawing and restores the authored camera transform after the frame.
- `set_time_scale(scale)` sets the browser runtime's simulation multiplier. The scaled `dt` is shared by script callbacks, ECS, physics and render-command clocks; wall-clock browser APIs and audio playback are deliberately unaffected.
- `draw_trail(target_id, color, width, duration)` resolves a scene object by id or name and emits a world-space trail sample. The renderer owns bounded ribbon geometry and disposes expired/evicted effects.
- `set_color_grading(exposure, contrast, saturation, temperature, vignette, film_grain)` uses a neutral-by-default scene-linear pass on both WebGL2 and PGEI TSL. The TSL node is composed after scene effects and before anti-aliasing/output conversion; values are bounded and the control is forwarded through the production host/runtime/bridge rather than silently falling back to the legacy renderer.
- `set_god_rays(enabled, intensity, decay)` toggles a screen-space radial light-shaft pass before OutputPass. The optional decay parameter is clamped to 0.8–0.995 and is propagated to both WebGL2 and PGEI TSL. Two-argument calls retain the 0.965 default. Missing or failed God Rays rendering falls back to the existing Bloom pass where available.

The trail pool is capped at 64 effects × 48 samples. The screen-space God Rays shader uses 20 texture samples per output pixel; desktop/mobile GPU compile, frame-time and visual equivalence checks remain real-device quality gates. A failed optional God Rays pass must not prevent the base renderer or other post-processing from running.

### ps ECS declarations and runtime bridge

The parser recognizes contextual top-level `component Name` and `system Name(ComponentA, ComponentB)` declarations without reserving those words as lexer keywords. Thus existing variables named `component` and `system` remain valid. Member access/assignment is represented by explicit AST nodes and validated against the declared Component fields. The browser runtime registers project Components and Systems with `PStudioECS`, then uses the existing scheduler and sparse-set iteration API.

The initial bridge policy attaches every declared custom Component to every Scene Game Object at Play start. System IDs are deterministically namespaced by source filename and declared system name. Component definitions and system references are validated across all .ps files in `/game/prepare`. Stop and failed-start paths unregister dynamic Systems, clear scene mirrors, then unregister custom Component types in dependency-safe order.

This stage does not replace legacy object scripts, PStudioPhysics ownership, renderer state, collision or gameplay systems. The built-in Transform is still synchronized between ECS and Scene Object fields. Native code generation must preserve the same Component schemas and System ordering without implying that JavaScript renderer/physics backends have been ported.

### Native build boundary

The normal `/compile` path continues to generate C++17 for the existing console-program subset. Browser game ASTs also contain renderer, input, asset and physics calls whose semantics currently live in JavaScript/Three.js, so they are not passed wholesale to `generate_cpp()`. `/native/ecs/export` is a separate project-level generator: it validates Component/System declarations across `.ps` files and packages a constrained C++17 ECS runtime, generated Component structs/System callbacks, a sample `main.cpp` and CMake build files. The current native System subset supports member data access/assignment, local scalar values, arithmetic/logical expressions, conditional/while/range loops, `len` and `range`. Unsupported game APIs or helper calls are rejected during export. The generated CMake package can be built with a local Windows/macOS C++17 toolchain or Android NDK CMake toolchain, but it is an ECS module/sample executable rather than a complete game. Native rendering, GLB loading, input/audio, physics and broader gameplay backends remain necessary before complete `.exe`, `.app` or APK game exports can be claimed.

## ECS and Physics frame contract

For each runtime frame:
1. Run ECS Systems in the `update` phase.
2. Run `prePhysics` Systems to create/configure bodies from ECS PhysicsBody Components.
3. Run the existing per-Scene-Object ps callbacks and generate render/Physics commands.
4. Run ECS `postUpdate` Systems. The gameplay AI Controller evaluates AI state and writes MovementIntent; the Movement Intent Resolver applies it to Physics before simulation.
5. Run the fixed-step `PStudioPhysics.step()` solver.
6. Run ECS `postPhysics` Systems to copy PhysicsState and PhysicsTransform snapshots from the solver.
7. Update collision events and render.

`Transform` is synchronized with existing Scene Object fields, which include the editor's 2D pixel coordinate convention. Physics body positions are world units and are exposed through `PhysicsTransform` instead. This split is intentional until a single explicit world-transform conversion layer is adopted. Do not write Physics world-space positions directly into Scene Object Transform fields.

The built-in `Velocity` System integrates non-Physics entities into ECS Transform. Entities with a PhysicsBody are excluded so the generic velocity integrator cannot compete with the fixed-step solver. PhysicsState and PhysicsTransform are runtime-only/read-only Components and are not serialized into the project.

## Incremental gameplay-state migration

The legacy `PStudioGameplay` API remains the compatibility surface for existing ps built-ins. While Play is active, the per-Scene-Object `Health`, `Inventory`, `Equipment`, `CombatState`, `AIController` and `MovementIntent` data are stored in runtime-only ECS Components. Quest progress is stored in standalone ECS entities with `QuestProgress`; the active conversation is stored in a singleton `DialogueSession`. These Components are not serialized into editor scene objects.

The existing API names and their result types remain in place. It routes HP, inventory, equipment, cooldown, combo, quest and dialogue reads/writes to ECS when a matching Scene Object/runtime is active. At Stop, the bridge snapshots state into a compatibility store and removes standalone quest/dialogue entities before Scene Object ECS teardown; the next Play restores those snapshots. The compatibility store is not an active second writer during a Play session.

AI decisions are evaluated by the ECS `gameplay.ai-controller` System in the `postUpdate` phase. It writes `MovementIntent`; `gameplay.movement-intent` then applies the intent to the existing Physics controller before the fixed-step solver. The `gameplay.combat-state-maintenance` System expires old per-target cooldown records. Physics still owns its solver, item/weapon/quest definitions remain configuration data in the Gameplay service, and `PStudioUI` continues to own DOM presentation. Navigation node coordinates, links, blocked state and A* next-node queries are ECS-owned by standalone `NavigationNode` Entities; the Gameplay API only provides compatibility wrappers and graph-building helpers. This is an incremental state/runtime migration, not a claim that every gameplay subsystem or infrastructure service has become ECS.

## ECS World Streaming Bridge

- `WorldPartition` is a persistent Scene Object Component describing a region center, load/unload radii, explicit member Scene Object IDs and model assets to preload.
- `StreamingInterest` is a persistent Component for a moving or fixed world position. Multiple interests are supported, with per-interest priority and independent load/unload multipliers.
- ECS snapshot Systems run in `postUpdate`; `PStudioECSStreaming.sync()` updates region registration, member assignments and the interest list before Physics and rendering consume owner activation state.
- `PStudio3D` remains the owner of asynchronous model requests, generation tokens, chunk activation/suspension, GPU resource leases, cache eviction and mesh/model disposal. ECS never owns promises or renderer resources.
- Chunk re-registration updates a stable record rather than replacing it. Asset-set changes invalidate the prior generation, preserve assets shared with the replacement configuration and ignore stale async completions. Load scheduling combines multiple interest points and respects a bounded concurrent-load budget.
- Stop clears ECS streaming registrations and interest points before renderer teardown. Persistent Component data remains stored on Scene Objects and is restored on the next Play.


## ECS Visual FX Configuration Bridge

- Persistent `Environment`, `Fog`, `Water`, and `PostFX` Components describe scene-level rendering configuration; `ParticleEmitter` and `Trail` Components describe per-Scene Object effects.
- `PStudioECSVisualFX` snapshots these values through ECS Systems and translates them into the existing renderer command stream before Physics.
- `PStudio3D` remains the exclusive owner of water materials/shaders, environment textures, post-processing passes, particle simulation/buffers and trail geometry/disposal. ECS stores no Three.js objects or GPU handles.
- Legacy ps rendering built-ins remain supported. Global Environment/Fog and PostFX Component commands are inserted before script-authored commands so existing ps script overrides retain precedence.
- One-shot `emit_particles` remains a transient command, not a persistent Component; `PStudioUI` continues to own DOM presentation.


## ECS UI Intent Bridge

- A singleton `UIOverlay` Component stores which gameplay overlay is currently active (inventory, quests or dialogue) and its optional Scene Object owner.
- `PStudioGameplay` reads/writes overlay intent through `PStudioECSUI`; Game Stop clears the transient Component.
- `UIOverlay` is internal and non-persistent: it is not written into project backups or scene files.
- `PStudioUI` continues to own DOM elements, buttons, layout, accessibility and actual display. ECS does not create or retain DOM nodes.


## ECS Module Lifecycle Mirror

- Each registered `PStudioModules` entry is mirrored by a standalone runtime-only `ModuleState` Entity.
- The bridge listens to registration, state-change, enabled, disabled and unregistration events; it also rebuilds the mirror from the registry on synchronization.
- `PStudioModules` remains authoritative for dependency resolution, conflict checks, async activate/deactivate callbacks, rollback and unregister guards. ECS does not run module hooks or own module resources.
- Module state Components are internal and non-persistent; they are not written into scenes or project backups.


## Versioned ECS Scene Component Persistence

- Scene Objects store persistent ECS data as `ecsComponentsVersion` plus an `ecsComponents` list.
- The current Component payload schema is version 1. Unversioned v0 arrays and type-keyed maps are migrated on load.
- Only persistent Components are serialized; transient runtime state such as `UIOverlay`, `ModuleState`, `PhysicsState`, `PhysicsTransform` and `AudioCommand` is excluded.
- Unknown future schema versions are left untouched and skipped by older runtimes rather than being silently downgraded.
- Scene Object position/rotation/scale remain in the existing project format; the core `Transform` and `SceneObjectRef` bridge Components are excluded from the Component payload to avoid duplicate persistence.


## ECS Gameplay Definition Entities

- `ItemDefinition`, `WeaponDefinition` and `QuestDefinition` are standalone ECS definition Entities, separate from per-Scene Object Inventory/Equipment/CombatState/QuestProgress state.
- Existing `PStudioGameplay.defineItem`, `defineWeapon` and `questDefine` APIs remain supported and write through to the ECS definition Components.
- Definition ID-to-Entity Maps are lookup caches only; definition records live in ECS.
- Definitions are runtime project configuration rebuilt by the existing ps definition calls. They are not automatically serialized into Scene Object data; project-authored data assets remain a separate content-authoring concern.


## Gameplay State and Session Persistence

- `Health`, `Inventory`, `Equipment`, `CombatState` and `AIController` are persistent Scene Object Components. On Game Stop, `PStudioECSGameplay` writes them through the same versioned `ecsComponentsVersion` serializer used by the Inspector; the legacy Map snapshot is no longer the normal persistence path.
- `QuestProgress` and `DialogueSession` are standalone, non-project-persistent ECS Entities. They remain in ECS across Game Stop/Play instead of being copied into `PStudioGameplay` Maps and reconstructed on the next start.
- `PlayerInput` stores durable per-entity key bindings and is serialized with its Scene Object. Its `ControlIntent` remains transient and is recreated by the PlayerInput Component lifecycle hook.
- A saved Scene Object with a newer unsupported Component schema is never overwritten by an older runtime. Unregistered Component records in the current supported schema are preserved for modules/plugins that are not loaded in the current session.


## Project Backup ECS Component Preservation

- Project backup import reconstructs a sanitized Scene Object model; it must explicitly copy `ecsComponentsVersion` and `ecsComponents`, otherwise all ECS-only gameplay/rendering/physics data would be silently lost.
- Legacy v0 array and type-keyed Component payloads are retained for the ECS core's migration path.
- Current supported Component payloads are copied with bounded per-object size/count limits.
- Newer future schema payloads are treated as opaque JSON and preserved without normalization or downgrade; older runtime restoration will skip them.


## ECS Rendering Authoring Configuration

- `ToonMaterial`, `MaterialOverrides`, `ShaderMaterial` and `MeshCollider` are persistent Inspector-facing Scene Object Components.
- Existing legacy Scene Object fields (`toonMaterialSettings`, `modelMaterialOverrides`, `shaderFragment`, `modelScale`, `collider`, `postProcessing`, `particleEmitter`) are migrated once into the same versioned `ecsComponents` payload and removed from the active Scene Object model.
- Inspector reads and writes ECS Components. The engine converts them to the existing `toon_material`, `model_material`, `material`, PostFX, particle-emitter and mesh-collider command paths.
- Three.js materials, shader programs/uniform buffers, GLB material instances, model triangle caches and Physics solver collision structures remain owned by PStudio3D/PStudioPhysics; ECS stores only JSON-safe authoring configuration and references.
- If a Scene Object has an unsupported future Component schema, migration and Inspector writes are blocked without mutating the saved data.


## ECS Scene Behavior and 2D Presentation

- `ScriptAttachment` stores a safe relative `.ps` project path and enabled state. The Runtime still compiles/executes ASTs and owns per-script locals/functions.
- `SpriteRenderer` stores an image asset reference, enabled flag, dimensions, tint, primitive shape, layer and sort order. AssetStore owns image bytes/decoding; Canvas/Three.js own drawing.
- `Collider2D` stores overlap/trigger intent. The Engine collision service still computes bounds/pairs and emits events.
- `Renderable.assetName` is authoritative for 3D model references; AssetStore/Renderer continue to own GLB bytes and loaded model resources.
- `EditorObjectSettings` stores persistent manipulation permission; pointer/DOM interaction remains editor-service logic.
- Legacy Scene Object fields `script`, `sprite`, `color`, `shape`, `w/h`, `model`, `modelScale`, `collider` and `manipulationEnabled` are migrated once into the versioned ECS Component payload and removed from the active Scene Object object. Future-version payloads are not modified.


## GENESIS Environment and Water Integration

GENESIS owns a GPU-independent environment controller in `static/pstudio_genesis_environment.js`. It provides a time-of-day profile interpolated across day, golden-hour dusk and night, plus normalized weather weights, wind direction/speed, rain intensity, wetness, cloud drift and derived water-wave parameters. The controller advances from the renderer frame delta and uses smoothed target transitions so a preset or weather change does not replace the current world state in one frame.

The Scene Environment inspector persists this state in `.scene` and the project backup. Its one-click moonlit shrine showcase stores a fixed camera Game Object script; `PStudio3D.buildGenesisShrineDemo` creates the showcase-owned Three.js group and disposes its own geometries, materials and textures as one unit. The builder is asynchronous and uses animation-frame checkpoints during roof tiling, sakura instancing, pine batching, city construction, vortex attribute generation and packed instance uploads. The group stays detached until procedural geometry and instance data are ready, then is attached to the scene. The UI loader is closed only after runtime startup and two animation-frame callbacks following startup, ensuring the runtime's earlier-scheduled first render has had an opportunity to run. Whole-editor `renderer.compileAsync(scene,camera)` is intentionally not awaited during finalization because it can compile unrelated scene systems and monopolize weak devices; the renderer compiles the showcase materials through its normal visible-render path. A failure leaves an explanatory loader state visible, while explicit cancellation dismisses it. Cancellation invalidates the build token and releases staged resources. Shared scratch transforms, resizable `Float32Array` matrix staging, chunked direct uploads and staging-buffer release reduce transient allocation and transfer overhead. The vortex uses `InstancedBufferGeometry` with custom per-petal attributes instead of an `InstancedMesh`, avoiding an unused identity-matrix buffer for its shader-driven petals. GENESIS uses AUTO quality selection and keeps its authored object density identical across input-device classes for the same scene and preset. Planar mirror-target scale follows memory-safety and measured frame-budget state rather than touch-device labels. Roof tiles and sub-scale details are excluded from shadow casting while retaining their receiving path. The full composition is scaled by 1.24; the reference camera keeps its prior distance while the target is adjusted to make the enlarged landmarks occupy more of the viewport. The standalone `examples/GENESIS_TORII_MIRROR_V1` scripts remain a separate small benchmark fixture.

- WebGL2 remains the production rendering path. Water depth prepass, depth-aware absorption/transmission, planar reflection capture and quality budgeting remain the existing rendering owners. GENESIS adds wind-directed wave phase, procedural rain-impact rings, wetness/reflection response and a bounded GPU billboard rain system without replacing those paths.
- WebGPU receives the same environment profile through the existing renderer bridge when that backend is active. This integration does not mark WebGPU as production-ready and does not claim physical-device parity; TSL surface and water feature blockers continue to gate promotion.
- Environment state updates do not allocate new shader programs in the steady-state frame loop. WebGL2 procedural sky/IBL refresh is throttled to 1.2 seconds at 0.375 render scale during live transitions; directional/hemisphere lighting, fog, cloud and foliage/water uniforms still update every renderer frame. The WebGPU environment/IBL profile updates at 250 ms, while water TSL uniforms update per frame. Full authored preset captures retain the existing quality-tier sky texture path.
- The live TSL water update is explicitly proxied through the scene session, production runtime, production host and production bridge. Wave amplitude, wind direction/speed, rain intensity and ripple strength update retained uniform nodes; they do not compile a new shader per frame.
- All rain GPU particle resources are released when rain stops or the scene is cleared. Editor particle stepping and Play render stepping have a single owner to avoid double integration. Water/cloud/foliage state updates write existing uniforms and do not create new materials per frame.

Real GPU shader compilation, water/sky image parity, reflection stability during the camera path, rain-particle appearance, long-duration memory behavior and WebGPU device-loss recovery remain physical-device acceptance tasks.


## Independent Graphics Engine boundary (Phase 2 foundation)

The Independent Graphics Engine work introduces a vendor-neutral boundary alongside the current renderer. It is additive and does not yet replace the production renderer:

- static/pstudio_graphics_contract.mjs defines backend descriptors, frame context and lifecycle contracts without Three.js or browser globals.
- static/pstudio_graphics_hal.mjs owns backend registration, feature filtering, explicit fallback state, initialization cancellation and late-resource disposal.
- static/pstudio_graphics_engine.mjs provides a generic engine facade over an injected HAL.
- The current production renderer remains in pstudio_3d_engine.js and the existing Three.js WebGL2/WebGPU bridge. Production adapter migration is a remaining Phase 2 task.
- The detailed boundary, adapter contract and remaining work are maintained in PSTUDIO_GRAPHICS_ARCHITECTURE.md.

The new contract/HAL/facade modules must remain free of Three.js imports and browser-global dependencies. Backend adapters may depend on a concrete graphics API; the PStudio-owned contracts must not.


## Independent Graphics Engine progress (2026-11-28)

Phase 2 architecture contracts are complete at repository scope, and Phase 3 contains the first PStudio-owned Graphics Core foundation. See PSTUDIO_INDEPENDENT_GRAPHICS_ENGINE_ROADMAP.md for formal phase criteria and PSTUDIO_GRAPHICS_ARCHITECTURE.md for ownership boundaries.

The new modules are opt-in and must not be confused with the current production owner:
- PStudio3D and static/pstudio_resources.js remain the active renderer/resource owners in the production editor.
- static/pstudio_graphics_adapters.mjs wraps an existing WebGL2 renderer or a Three.js r187 WebGPU TSL scene session. It does not switch the active production canvas or take ownership unless explicitly configured.
- PStudio Graphics Core owns its own logical resource registry, shader variant registry, compute-kernel contract and light snapshot model. It must not mirror/register the same live Three.js resources a second time.
- Phase 4 owns dependency-ordered render passes, resource barriers, transient aliasing and scheduling. Do not prematurely add these responsibilities to Graphics Core.

## Audio runtime and gain mixer

- `static/pstudio_audio_spatial.js` owns the optional Web Audio HRTF panner graph. Native HTMLAudio playback remains the fallback when a Web Audio context is unavailable or blocked.
- `static/pstudio_audio_mixer.js` owns master gain, five software category buses (`music`, `sfx`, `ui`, `ambience`, `voice`), per-sound source gain and owner bus overrides. Effective playback gain is the product of source gain, master gain and category gain.
- `static/pstudio_ecs_audio.js` stores persistent `AudioEmitter` settings and transient `AudioCommand` requests. An emitter's selected bus overrides an asset's default bus; detaching the emitter restores each playing asset's original bus assignment.
- `PStudioAudioService` exposes `setMasterVolume`, `setBusVolume`, `setOwnerBus`, `clearOwnerBus` and `getMixerState` for editor/runtime integration.

This layer provides gain staging and routing only. It does not claim convolution reverb, equalization, arbitrary DSP graphs, automation, snapshots, occlusion, audio zones or platform-wide latency/quality qualification.
