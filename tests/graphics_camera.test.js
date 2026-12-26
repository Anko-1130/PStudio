'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createPStudioGraphicsCamera } = require('../static/pstudio_graphics_camera.mjs');

function transform(matrix, point) {
  const [x, y, z, w] = point;
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12] * w,
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13] * w,
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14] * w,
    matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15] * w
  ];
}
function divideByW(value) { return value.slice(0, 3).map(component => component / value[3]); }

test('PGEI perspective camera produces independent view matrices and WebGPU depth in [0, 1]', () => {
  const camera = createPStudioGraphicsCamera({
    position: [0, 0, 3], target: [0, 0, 0],
    viewport: { width: 1600, height: 900, pixelRatio: 1.5 },
    near: 0.1, far: 100, fov: 60
  });
  const view = camera.getView();
  assert.equal(view.viewMatrix[14], -3);
  assert.equal(view.viewport.width, 1600);
  assert.equal(view.cameraPosition[2], 3);
  const nearClip = divideByW(transform(view.projectionMatrix, [0, 0, -0.1, 1]));
  const farClip = divideByW(transform(view.projectionMatrix, [0, 0, -100, 1]));
  assert.ok(Math.abs(nearClip[2]) < 1e-6);
  assert.ok(Math.abs(farClip[2] - 1) < 1e-6);
});

test('PGEI camera updates pose, projection mode and viewport without external camera types', () => {
  const camera = createPStudioGraphicsCamera({ viewport: { width: 800, height: 600 } });
  camera.setPose({ position: [4, 2, 5], target: [1, 0, 0] });
  assert.deepEqual(camera.getState().position, [4, 2, 5]);
  const perspective = camera.getView();
  camera.setOrthographic({ height: 20, near: 0.5, far: 200 });
  const orthographic = camera.getView();
  assert.notDeepEqual(orthographic.projectionMatrix, perspective.projectionMatrix);
  camera.setViewport({ width: 1920, height: 1080, pixelRatio: 2 });
  assert.equal(camera.getView().viewport.pixelRatio, 2);
  camera.setPerspective({ fov: 45 });
  assert.equal(camera.getState().type, 'perspective');
});

test('PGEI camera rejects invalid clipping planes, degenerate look direction and parallel up vectors', () => {
  assert.throws(() => createPStudioGraphicsCamera({ near: 0, far: 10 }), /0 < near < far/);
  assert.throws(() => createPStudioGraphicsCamera({ position: [0, 0, 0], target: [0, 0, 0] }), /must be different/);
  const camera = createPStudioGraphicsCamera();
  assert.throws(() => camera.setPose({ position: [0, 1, 0], target: [0, 0, 0], up: [0, 1, 0] }), /right axis/);
});


test('PGEI camera rejects invalid updates without corrupting the previous camera state', () => {
  const camera = createPStudioGraphicsCamera({ position: [0, 0, 4], target: [0, 0, 0] });
  const before = camera.getState();
  assert.throws(() => camera.setPose({ position: [0, 2, 0], target: [0, 0, 0], up: [0, 1, 0] }), /right axis/);
  assert.deepEqual(camera.getState().position, before.position);
  assert.deepEqual(camera.getState().target, before.target);
  assert.throws(() => camera.setPerspective({ fov: 180 }), /between 1 and 179/);
  assert.equal(camera.getState().type, before.type);
  assert.equal(camera.getState().fov, before.fov);
});


test('PGEI orthographic projection maps viewport bounds and clipping planes to WebGPU NDC', () => {
  const camera = createPStudioGraphicsCamera({
    position: [0, 0, 3], target: [0, 0, 0],
    viewport: { width: 800, height: 400, pixelRatio: 1 },
    near: 0.5, far: 50,
    type: 'orthographic', orthographicHeight: 20
  });
  const projection = camera.getView().projectionMatrix;
  const project = point => divideByW(transform(projection, [...point, 1]));

  // Aspect ratio 2 gives an orthographic width of 40 and height of 20.
  assert.ok(Math.abs(project([-20, 0, -0.5])[0] + 1) < 1e-6);
  assert.ok(Math.abs(project([20, 0, -0.5])[0] - 1) < 1e-6);
  assert.ok(Math.abs(project([0, -10, -0.5])[1] + 1) < 1e-6);
  assert.ok(Math.abs(project([0, 10, -0.5])[1] - 1) < 1e-6);

  // WebGPU clip depth is [0, 1]: near maps to 0, far maps to 1.
  assert.ok(Math.abs(project([0, 0, -0.5])[2]) < 1e-6);
  assert.ok(Math.abs(project([0, 0, -50])[2] - 1) < 1e-6);
});
