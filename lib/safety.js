/**
 * Small, dependency-free safety helpers shared by the Host and its tests.
 * Kept separate from business logic so boundary checks can be exercised
 * without booting DSH or touching the user's account.
 */
import { realpathSync } from 'node:fs'
import { isAbsolute, relative, sep } from 'node:path'

const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

/** Accept only an opaque DSH session id, never a path or dot traversal. */
export function sanitizeSessionId(value) {
  return typeof value === 'string' && SESSION_ID.test(value) ? value : null
}

function parseUrl(value, allowHttp) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return null
  try {
    const url = new URL(trimmed)
    const allowed = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')
    if (!allowed) return null
    if (url.username !== '' || url.password !== '') return null
    return url
  } catch {
    return null
  }
}

/**
 * A user-facing external link. Official DeepSeek links are HTTPS; anything
 * else (javascript:, data:, plaintext HTTP, embedded credentials) is dropped.
 */
export function safeExternalUrl(value) {
  const url = parseUrl(value, false)
  return url === null ? null : url.href
}

/**
 * A URL the Host is explicitly configured to fetch. Rules mirrors may be
 * plain HTTP for a local/intranet mirror, but must still be http(s) and
 * credential-free. Credential-bearing DeepSeek API calls use their own fixed
 * https origins and redirect: 'error' instead of this helper.
 */
export function safeFetchUrl(value) {
  const url = parseUrl(value, true)
  return url === null ? null : url.href
}

/**
 * Read a response body without ever buffering more than maxBytes. Checks an
 * advertised Content-Length first, then enforces the limit on the decoded
 * stream as well (compressed responses can lie about the declared length).
 * @param {Response} response
 * @param {number} maxBytes
 * @returns {Promise<string>}
 */
export async function readTextLimited(response, maxBytes) {
  if (!response || typeof response !== 'object') throw new TypeError('invalid response')
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : 0
  if (limit <= 0) throw new RangeError('invalid limit')
  const declaredRaw = response.headers && typeof response.headers.get === 'function'
    ? response.headers.get('content-length')
    : null
  if (declaredRaw !== null) {
    const declared = Number(declaredRaw)
    if (Number.isFinite(declared) && declared > limit) throw new Error('RESPONSE_TOO_LARGE')
  }
  const body = response.body
  if (!body || typeof body.getReader !== 'function') {
    const text = await response.text()
    if (Buffer.byteLength(text, 'utf8') > limit) throw new Error('RESPONSE_TOO_LARGE')
    return text
  }
  const reader = body.getReader()
  const chunks = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      const chunk = Buffer.from(value)
      total += chunk.length
      if (total > limit) {
        try { await reader.cancel() } catch { /* stream already closed */ }
        throw new Error('RESPONSE_TOO_LARGE')
      }
      chunks.push(chunk)
    }
  } finally {
    try { reader.releaseLock() } catch { /* already released */ }
  }
  return Buffer.concat(chunks, total).toString('utf8')
}

/** readTextLimited + JSON.parse; a truncated or oversized body fails closed. */
export async function readJsonLimited(response, maxBytes) {
  return JSON.parse(await readTextLimited(response, maxBytes))
}

/** Resolve the sessions root once; null means the directory is absent. */
export function realRootOf(root) {
  try {
    return realpathSync(root)
  } catch {
    return null
  }
}

/**
 * Resolve a candidate path and require that its real location stays below the
 * real sessions root. This blocks symlink-based escapes from the log tree.
 * @param {string} realRoot already resolved by realRootOf
 * @param {string} candidate
 */
export function resolveInsideRoot(realRoot, candidate) {
  if (typeof realRoot !== 'string' || typeof candidate !== 'string') return null
  try {
    const real = realpathSync(candidate)
    const rel = relative(realRoot, real)
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null
    return real
  } catch {
    return null
  }
}
