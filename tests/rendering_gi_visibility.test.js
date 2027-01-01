const test = require('node:test');
const assert = require('node:assert/strict');

const gi = import('../static/pstudio_graphics_gi.mjs');

test('SH multi-bounce visibility is directional: target/source entries are not mirrored', async () => {
  const { solvePStudioSHMultiBounce } = await gi;
  const dark = new Array(27).fill(0);
  const lit = new Array(27).fill(0);
  lit[0] = 1;
  lit[1] = 1;
  lit[2] = 1;

  const probes = [
    { position: [0, 0, 0], coefficients: dark, albedo: [1, 1, 1] },
    { position: [1, 0, 0], coefficients: lit, albedo: [1, 1, 1] }
  ];
  const common = { probes, bounces: 1, bounceEnergy: 0.5, radius: 2 };

  const openTowardProbeZero = solvePStudioSHMultiBounce({
    ...common,
    visibility: [[1, 1], [0, 1]]
  });
  const blockedTowardProbeZero = solvePStudioSHMultiBounce({
    ...common,
    visibility: [[1, 0], [1, 1]]
  });

  assert.ok(
    openTowardProbeZero.probes[0].coefficients[0] > 0,
    'visibility[target=0][source=1] must permit transport into probe 0'
  );
  assert.equal(
    blockedTowardProbeZero.probes[0].coefficients[0],
    0,
    'blocking the reverse matrix entry must prevent transport into probe 0'
  );
  assert.equal(
    openTowardProbeZero.probes[1].coefficients[0],
    1,
    'a probe must retain its own first-bounce coefficient'
  );
});
