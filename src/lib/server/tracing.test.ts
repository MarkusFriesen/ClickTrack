import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error -- Next.js ships its bundled picomatch (the matcher it uses for these patterns) without types
import picomatch from 'next/dist/compiled/picomatch';
import nextConfig from '../../../next.config';

// Next.js applies outputFileTracingExcludes with `contains: true`: a pattern matches when it occurs anywhere
// in a traced path. An earlier pattern, './data/**', therefore also removed node_modules/form-data from the
// production image, and every API route failed there while typecheck, lint and tests all passed.

const patterns = Object.values(nextConfig.outputFileTracingExcludes ?? {}).flat();
const excluded = picomatch(patterns, { contains: true, dot: true });

test('tracing excludes keep the local data folder out of the build', () => {
  assert.ok(patterns.length > 0);
  for (const p of [
    '../../../../data/clicktrack.sqlite',
    '../../../../data/clicktrack.sqlite-wal',
    '../../../../data/clicktrack.sqlite-shm',
    '../../../../data/countdown.wav',
    '../../../../data/hub/4711.json',
  ]) {
    assert.equal(excluded(p), true, p);
  }
});

test('tracing excludes do not remove dependencies the server needs', () => {
  for (const p of [
    '../../../../node_modules/form-data/lib/form_data.js',
    '../../../../node_modules/form-data/package.json',
    '../../../../node_modules/axios/dist/node/axios.cjs',
    '../../../../node_modules/@churchtools/churchtools-client/dist/churchtools-client.js',
    '../../../../node_modules/mime-db/db.json',
    '../../../../node_modules/tough-cookie/dist/index.cjs',
    '../../../../node_modules/next/dist/server/next-server.js',
  ]) {
    assert.equal(excluded(p), false, p);
  }
});
