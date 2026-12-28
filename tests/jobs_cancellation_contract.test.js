const test = require('node:test');
const assert = require('node:assert/strict');
require('../static/pstudio_jobs.js');

function deferred() {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
}

test('cancelling a running job does not release its concurrency slot before settlement', async () => {
  const gate = deferred();
  const started = [];
  const first = PStudioJobs.submit(async () => {
    started.push('first');
    await gate.promise; // Deliberately ignores AbortSignal until task settles.
    return 'first-result';
  });
  const second = PStudioJobs.submit(async () => {
    started.push('second');
    await gate.promise;
    return 'second-result';
  });
  const third = PStudioJobs.submit(async () => {
    started.push('third');
    return 'third-result';
  });

  assert.deepEqual(started, ['first', 'second']);
  assert.equal(PStudioJobs.stats().running, 2);
  assert.equal(PStudioJobs.stats().queued, 1);

  assert.equal(first.cancel('test cancellation'), true);
  // Cancellation is cooperative: an abort request is not task termination.
  assert.equal(PStudioJobs.stats().running, 2);
  assert.deepEqual(started, ['first', 'second']);

  gate.resolve();
  const results = await Promise.allSettled([first.promise, second.promise, third.promise]);
  assert.equal(results[0].status, 'rejected');
  assert.equal(results[1].status, 'fulfilled');
  assert.equal(results[2].status, 'fulfilled');
  assert.deepEqual(started, ['first', 'second', 'third']);
  assert.equal(PStudioJobs.stats().running, 0);
  assert.equal(PStudioJobs.stats().queued, 0);
});
