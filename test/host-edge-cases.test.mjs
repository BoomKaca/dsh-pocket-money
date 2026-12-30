import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { apply } from '../index.js'

const FIXED_NOW = Date.UTC(2026, 11, 29, 2, 0) // 10:00 Beijing, Tuesday
const CLIENT_HEADER = { 'x-dsh-pocket-money-client': 'web' }

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function createResponseRecorder() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers = {}) {
      this.status = status
      this.headers = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]))
    },
    end(body = '') {
      this.body = String(body)
    },
  }
}

function messageEvent(turn, step, time, usage) {
  return {
    type: 'assistant/message',
    time,
    data: {
      turn,
      step,
      message: {
        role: 'assistant',
        source: { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' },
        text: 'PRIVATE_SESSION_TEXT_MUST_NOT_LEAK',
      },
      usage,
    },
  }
}

test('Host edge cases: remote rules, signed-out usage, stale balances, oversized responses and corrupt session logs', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-pm-edge-'))
  const originalFetch = globalThis.fetch
  const originalNow = Date.now
  const originalHome = process.env.DSH_HOME
  const calls = []
  const disposers = []
  let nowMs = FIXED_NOW
  let apiMode = 'ok'
  let routes

  try {
    process.env.DSH_HOME = tempHome
    Date.now = () => nowMs

    const sessionsRoot = join(tempHome, 'sessions', 'project')
    const goodDir = join(sessionsRoot, 'session-good')
    const corruptDir = join(sessionsRoot, 'session-corrupt')
    mkdirSync(goodDir, { recursive: true })
    mkdirSync(corruptDir, { recursive: true })
    const goodLog = join(goodDir, 'session.v4.jsonl.zstd')
    writeFileSync(goodLog, zstdCompressSync(Buffer.from(JSON.stringify(messageEvent(
      1, 1, Date.UTC(2026, 11, 29, 5, 0),
      { inputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 },
    )) + '\n', 'utf8')))
    writeFileSync(join(corruptDir, 'session.v4.jsonl.zstd'), 'not a zstd frame')

    globalThis.fetch = async (input, init = {}) => {
      const raw = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url)
      const url = new URL(raw)
      calls.push({
        url: raw,
        headers: Object.fromEntries(new Headers(init.headers || {}).entries()),
        redirect: init.redirect,
      })
      if (url.hostname === 'rules.example') {
        return jsonResponse({ peakWindows: [[600, 660]], peakDays: [1, 2, 3, 4, 5] })
      }
      if (url.hostname === 'fastly.jsdelivr.net' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'raw.githubusercontent.com') {
        const year = Number((url.pathname.match(/(\d{4})\.json$/) || [])[1]) || 2026
        return jsonResponse({ year, days: [{ date: `${year}-01-01`, name: '元旦', isOffDay: true }] })
      }
      if (url.hostname === 'api.deepseek.com') {
        if (apiMode === 'oversized') {
          return new Response(JSON.stringify({
            balance_infos: [{ currency: 'CNY', granted_balance: '0.50', topped_up_balance: '9.50', total_balance: '10.00' }],
            padding: 'x'.repeat(70_000),
          }), { status: 200, headers: { 'content-type': 'application/json' } })
        }
        return jsonResponse({
          balance_infos: [{ currency: 'CNY', granted_balance: '0.50', topped_up_balance: '9.50', total_balance: '10.00' }],
        })
      }
      if (url.hostname === 'api-docs.deepseek.com') {
        throw new Error('official pricing page must not be requested when rulesUrl succeeds')
      }
      throw new Error('unexpected outbound fetch: ' + raw)
    }

    const account = {
      async getBalance() {
        return {
          status: 'ready',
          value: [{ currency: 'CNY', balance: '12.34' }],
          bonusWallets: [{ currency: 'CNY', balance: '0.66' }],
        }
      },
      async getState() {
        return { links: { topUpUrl: 'http://insecure.example/top_up' } }
      },
      async getPlatformSession() {
        return null
      },
    }
    const credentials = {
      async resolve(ref) {
        return ref === 'DEEPSEEK_API_KEY' ? { value: 'sk-edge-secret' } : null
      },
    }

    routes = new Map()
    const ctx = {
      effect(callback) {
        const dispose = callback()
        if (typeof dispose === 'function') disposers.push(dispose)
        return dispose
      },
      get(name) {
        if (name === 'deepseekAccount') return account
        if (name === 'credentials') return credentials
        return undefined
      },
      webServer: {
        register(route) {
          routes.set(route.path, route)
          return () => routes.delete(route.path)
        },
      },
    }

    apply(ctx, {
      rulesUrl: 'https://rules.example/rules.json',
      rulesRefreshMs: 3_600_000,
      calendarRefreshMs: 3_600_000,
      apiKeyRefs: ['DEEPSEEK_API_KEY'],
      balanceCacheMs: 1_000,
      forceMinGapMs: 0,
    })

    const until = originalNow() + 2_000
    while (calls.length < 4 && originalNow() < until) await new Promise((resolve) => setTimeout(resolve, 10))
    await new Promise((resolve) => setTimeout(resolve, 40))

    const stateRoute = routes.get('/dsh-pocket-money/api/state')
    const sessionRoute = routes.get('/dsh-pocket-money/api/session')
    assert.ok(stateRoute)
    assert.ok(sessionRoute)

    async function dispatch(route, request = {}) {
      const response = createResponseRecorder()
      await route.handler({
        method: 'GET',
        url: request.url || route.path,
        headers: request.headers || CLIENT_HEADER,
      }, response)
      let json = null
      try { json = response.body === '' ? null : JSON.parse(response.body) } catch { /* non-JSON */ }
      return { ...response, json }
    }

    // A configured rules JSON wins over the official page, and an unauthenticated
    // Platform session yields SIGNED_OUT usage without hiding account balance.
    let response = await dispatch(stateRoute)
    assert.equal(response.status, 200)
    assert.deepEqual(response.json.rules.peakWindows, [[600, 660]])
    assert.equal(response.json.rules.source, 'remote-json')
    assert.equal(calls.some((call) => call.url.includes('api-docs.deepseek.com')), false)
    assert.equal(response.json.links.topUpUrl, null)
    assert.equal(response.json.usage.today.ok, false)
    assert.equal(response.json.usage.today.code, 'SIGNED_OUT')
    assert.equal(response.json.usage.month.ok, false)
    assert.equal(response.json.usage.month.code, 'SIGNED_OUT')
    assert.equal(response.json.balance.total, 13)
    assert.deepEqual(response.json.sources.map((source) => source.id), ['account', 'api:DEEPSEEK_API_KEY'])

    // API-key balance uses the Host credential and keeps last-known values on
    // a later oversized upstream response.
    response = await dispatch(stateRoute, { url: '/dsh-pocket-money/api/state?source=api%3ADEEPSEEK_API_KEY' })
    assert.equal(response.status, 200)
    assert.equal(response.json.activeSourceId, 'api:DEEPSEEK_API_KEY')
    assert.equal(response.json.balance.total, 10)
    const apiCall = calls.find((call) => call.url === 'https://api.deepseek.com/user/balance')
    assert.ok(apiCall)
    assert.equal(apiCall.headers.authorization, 'Bearer sk-edge-secret')
    assert.equal(apiCall.redirect, 'error')
    assert.equal(response.body.includes('sk-edge-secret'), false)

    apiMode = 'oversized'
    nowMs += 2_000
    response = await dispatch(stateRoute, {
      url: '/dsh-pocket-money/api/state?source=api%3ADEEPSEEK_API_KEY&refresh=1',
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.balance.status, 'failed')
    assert.equal(response.json.balance.stale, true)
    assert.equal(response.json.balance.total, 10)
    assert.equal(response.body.includes('sk-edge-secret'), false)

    // Corrupt logs fail closed; a previously valid result may be returned as
    // stale after a later decompression failure.
    response = await dispatch(sessionRoute, { url: '/dsh-pocket-money/api/session?sessionId=session-corrupt' })
    assert.equal(response.status, 200)
    assert.deepEqual(response.json, { ok: false, error: 'SESSION_UNAVAILABLE' })

    response = await dispatch(sessionRoute, { url: '/dsh-pocket-money/api/session?sessionId=session-good' })
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    assert.equal(response.json.total, 1)
    writeFileSync(goodLog, 'now corrupt')
    response = await dispatch(sessionRoute, { url: '/dsh-pocket-money/api/session?sessionId=session-good' })
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    assert.equal(response.json.stale, true)
    assert.equal(response.json.total, 1)
    assert.equal(response.body.includes('PRIVATE_SESSION_TEXT_MUST_NOT_LEAK'), false)

    const cache = readFileSync(join(tempHome, 'dsh-pocket-money', 'cache.json'), 'utf8')
    assert.equal(cache.includes('sk-edge-secret'), false)
    assert.equal(cache.includes('PRIVATE_SESSION_TEXT_MUST_NOT_LEAK'), false)
    assert.ok(JSON.parse(cache).rules.peakWindows[0][0] === 600)

    // Account-state errors degrade to a missing top-up link; a failed balance
    // query keeps the last-known account values and marks them stale.
    account.getState = async () => { throw new Error('account storage unavailable') }
    response = await dispatch(stateRoute, { url: '/dsh-pocket-money/api/state?refresh=1' })
    assert.equal(response.status, 200)
    assert.equal(response.json.links.topUpUrl, null)
    assert.equal(response.json.balance.status, 'ready')
    account.getBalance = async () => ({ status: 'failed' })
    nowMs += 2_000
    response = await dispatch(stateRoute, { url: '/dsh-pocket-money/api/state?refresh=1' })
    assert.equal(response.status, 200)
    assert.equal(response.json.balance.status, 'failed')
    assert.equal(response.json.balance.stale, true)
    assert.equal(response.json.balance.total, 13)
  } finally {
    for (const dispose of disposers) {
      try { dispose() } catch { /* test cleanup */ }
    }
    globalThis.fetch = originalFetch
    Date.now = originalNow
    if (originalHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = originalHome
    rmSync(tempHome, { recursive: true, force: true })
  }
})
