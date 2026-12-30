import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_JSON_BYTES, readJsonObject } from './http';

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
    duplex: 'half',
  } as RequestInit);

/** Sent in pieces, without a Content-Length; counts how many pieces were read. */
function chunked(text: string, size = 1000) {
  const bytes = new TextEncoder().encode(text);
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (sent >= bytes.length) return controller.close();
        controller.enqueue(bytes.subarray(sent, sent + size));
        sent += size;
      },
    },
    { highWaterMark: 0 },
  );
  return { request: post(stream), sent: () => sent };
}

const status = (code: number) => (err: unknown) => (err as { status?: number }).status === code;

test('a JSON object is read, also in pieces', async () => {
  assert.deepEqual(await readJsonObject(post('{"a":"ä"}')), { a: 'ä' });
  assert.deepEqual(await readJsonObject(chunked('{"a":"ä"}', 6).request), { a: 'ä' });
});

test('a body over the limit is refused, whether or not it says so, and is not read to its end', async () => {
  const large = JSON.stringify({ a: 'x'.repeat(100_000) });
  await assert.rejects(readJsonObject(post(large, { 'Content-Length': String(large.length) }), 2000), status(413));
  const pieces = chunked(large);
  await assert.rejects(readJsonObject(pieces.request, 2000), status(413));
  assert.ok(pieces.sent() < 10_000);
  // the default limit of the other routes
  assert.ok(await readJsonObject(chunked(large, 50_000).request));
  const huge = JSON.stringify({ a: 'x'.repeat(MAX_JSON_BYTES) });
  await assert.rejects(readJsonObject(chunked(huge, 100_000).request), status(413));
});

test('anything but a JSON object is refused', async () => {
  for (const body of ['', '{', '[]', 'null', '1']) await assert.rejects(readJsonObject(post(body)), status(400));
  await assert.rejects(readJsonObject(post('{}', { 'Content-Type': 'text/plain' })), status(415));
});
