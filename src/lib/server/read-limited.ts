/**
 * Reads a body with a hard size limit, counting the bytes: a chunked body has no Content-Length to go by. Returns null
 * (and stops reading) if it is larger.
 */
export async function readLimited(source: Response | Request, maxBytes: number): Promise<Buffer | null> {
  const declared = Number(source.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!source.body) return Buffer.alloc(0);

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader: ReadableStreamDefaultReader<Uint8Array> = source.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}
