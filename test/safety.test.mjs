import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  readJsonLimited, readTextLimited, realRootOf, resolveInsideRoot,
  safeExternalUrl, safeFetchUrl, sanitizeSessionId,
} from '../lib/safety.js'

test('session ids are opaque labels, never paths', () => {
  assert.equal(sanitizeSessionId('session-abc_1.2'), 'session-abc_1.2')
  assert.equal(sanitizeSessionId('abc'), 'abc')
  assert.equal(sanitizeSessionId('../secret'), null)
  assert.equal(sanitizeSessionId('..\\secret'), null)
  assert.equal(sanitizeSessionId('a/b'), null)
  assert.equal(sanitizeSessionId('.hidden'), null)
  assert.equal(sanitizeSessionId('a'.repeat(129)), null)
  assert.equal(sanitizeSessionId(''), null)
  assert.equal(sanitizeSessionId(null), null)
})

test('external links require https and reject credentials or script protocols', () => {
  assert.equal(safeExternalUrl('https://platform.deepseek.com/top_up'), 'https://platform.deepseek.com/top_up')
  assert.equal(safeExternalUrl('http://platform.deepseek.com/top_up'), null)
  assert.equal(safeExternalUrl('https://user:pass@platform.deepseek.com/top_up'), null)
  assert.equal(safeExternalUrl('javascript:alert(1)'), null)
  assert.equal(safeExternalUrl('data:text/html,<h1>x</h1>'), null)
  assert.equal(safeExternalUrl('not a url'), null)

  assert.equal(safeFetchUrl('https://example.com/rules.json'), 'https://example.com/rules.json')
  assert.equal(safeFetchUrl('http://127.0.0.1:8080/rules.json'), 'http://127.0.0.1:8080/rules.json')
  assert.equal(safeFetchUrl('ftp://example.com/rules.json'), null)
  assert.equal(safeFetchUrl('file:///c:/secret'), null)
  assert.equal(safeFetchUrl('https://user:pass@example.com/rules.json'), null)
})

test('response readers enforce the byte cap for declared and streamed bodies', async () => {
  assert.equal(await readTextLimited(new Response('hello'), 5), 'hello')
  await assert.rejects(readTextLimited(new Response('hello', { headers: { 'content-length': '5' } }), 4), /RESPONSE_TOO_LARGE/)
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('123'))
      controller.enqueue(encoder.encode('456'))
      controller.close()
    },
  })
  await assert.rejects(readTextLimited(new Response(stream), 5), /RESPONSE_TOO_LARGE/)
  assert.deepEqual(await readJsonLimited(new Response('{"ok":true}'), 64), { ok: true })
})

test('session log resolution stays inside the real sessions root', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-pm-safety-'))
  try {
    const sessions = join(root, 'sessions')
    const sessionDir = join(sessions, 'project', 'session-a')
    mkdirSync(sessionDir, { recursive: true })
    const file = join(sessionDir, 'session.v4.jsonl.zstd')
    const outside = join(root, 'outside.txt')
    writeFileSync(file, 'inside')
    writeFileSync(outside, 'outside')
    const realRoot = realRootOf(sessions)
    assert.ok(realRoot)
    assert.equal(resolveInsideRoot(realRoot, file), realpathSync(file))
    assert.equal(resolveInsideRoot(realRoot, outside), null)
    assert.equal(resolveInsideRoot(realRoot, join(sessions, '..', 'outside.txt')), null)
    assert.equal(resolveInsideRoot(realRoot, sessions), null)
    assert.equal(resolveInsideRoot(realRoot, join(sessions, 'project', 'missing')), null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('directory links cannot escape the real sessions root', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-pm-junction-'))
  try {
    const sessions = join(root, 'sessions')
    const outside = join(root, 'outside')
    mkdirSync(join(sessions, 'project'), { recursive: true })
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'session.v4.jsonl.zstd'), 'outside')
    const link = join(sessions, 'project', 'escape')
    try {
      symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
    } catch (error) {
      if (error && ['EPERM', 'EACCES', 'ENOSYS', 'UNKNOWN'].includes(error.code)) {
        t.skip('directory links are not available in this environment')
        return
      }
      throw error
    }
    const realRoot = realRootOf(sessions)
    assert.equal(resolveInsideRoot(realRoot, join(link, 'session.v4.jsonl.zstd')), null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
