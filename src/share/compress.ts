// Text ⇄ a short, URL-safe string, for share links that carry a whole TOML
// file (decision 28e). ZisK's 78 kB file becomes about 5,400 characters.
//
//   compress:   text → UTF-8 bytes → DEFLATE → base64url
//   decompress: the reverse
//
// CompressionStream is built into browsers (and Node), so this costs no
// download. It's a stream API, hence async: bytes go in one end and come
// out the other in chunks. "deflate-raw" is DEFLATE without the gzip or
// zlib header, the smallest form. base64url is base64 with "-" and "_"
// instead of "+" and "/", and no "=" padding: nothing needs escaping in a
// URL.

/** Links decompress at most this much: a tiny link can't make the page inflate gigabytes. */
const MAX_TEXT_BYTES = 2_000_000

export async function compressText(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return toBase64Url(bytes)
}

/** Throws on damaged input or output over the limit. */
export async function decompressText(encoded: string): Promise<string> {
  const stream = new Blob([fromBase64Url(encoded)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_TEXT_BYTES) {
      await reader.cancel()
      throw new Error('The TOML in this link is too large.')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}
