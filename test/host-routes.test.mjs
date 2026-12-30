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

test('Host routes require DSH auth and the plugin header, keep secrets server-side, and price a local session', async () => {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-pm-host-'))
  const originalFetch = globalThis.fetch
  const originalNow = Date.now
  const originalHome = process.env.DSH_HOME
  const calls = []
  const disposers = []
  let platformFailure = false
  let platformDelayMs = 0
  let nowMs = FIXED_NOW
  let routes

  try {
    process.env.DSH_HOME = tempHome
    Date.now = () => nowMs

    // A real compressed session log validates path resolution and pricing end to end.
    const sessionDir = join(tempHome, 'sessions', 'project', 'session-a')
    mkdirSync(sessionDir, { recursive: true })
    const event = {
      type: 'assistant/message',
      time: Date.UTC(2026, 11, 29, 5, 0), // 13:00 Beijing, off-peak
      data: {
        turn: 1,
        step: 1,
        message: {
          role: 'assistant',
          source: { kind: 'model', provider: 'deepseek-account', model: 'deepseek-flash' },
          text: 'PRIVATE_MESSAGE_SHOULD_NOT_LEAK',
        },
        usage: { inputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 },
      },
    }
    writeFileSync(
      join(sessionDir, 'session.v4.jsonl.zstd'),
      zstdCompressSync(Buffer.from(JSON.stringify(event) + '\n', 'utf8')),
    )

    globalThis.fetch = async (input, init = {}) => {
      const raw = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url)
      const url = new URL(raw)
      calls.push({
        url: raw,
        headers: Object.fromEntries(new Headers(init.headers || {}).entries()),
        redirect: init.redirect,
      })
      if (url.hostname === 'api-docs.deepseek.com') {
        return new Response(
          '<p>北京时间周一至周五（不含中国法定节假日）9:00 - 12:00、14:00 - 18:00 为高峰时段。</p>',
          { status: 200, headers: { 'content-type': 'text/html' } },
        )
      }
      if (url.hostname === 'fastly.jsdelivr.net' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'raw.githubusercontent.com') {
        const year = Number((url.pathname.match(/(\d{4})\.json$/) || [])[1]) || 2026
        return jsonResponse({
          year,
          days: year === 2026 ? [{ date: '2026-01-01', name: '元旦', isOffDay: true }] : [],
        })
      }
      if (url.hostname === 'platform.example') {
        if (platformFailure) throw new Error('simulated platform outage')
        if (platformDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, platformDelayMs))
        const start = Number(url.searchParams.get('start'))
        const end = Number(url.searchParams.get('end'))
        const buckets = []
        for (let time = start; time < end; time += 3600) buckets.push({ time, usage: {} })
        return jsonResponse({
          code: 0,
          data: { biz_code: 0, biz_data: { series: [{ model: 'deepseek-flash', buckets }] } },
        })
      }
      if (url.hostname === 'api.deepseek.com') {
        return jsonResponse({
          balance_infos: [{
            currency: 'CNY',
            granted_balance: '0.50',
            topped_up_balance: '9.50',
            total_balance: '10.00',
          }],
        })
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
        return {
          status: 'credential-stored',
          links: {
            topUpUrl: 'https://platform.deepseek.com/top_up',
            usageUrl: 'https://user:pass@platform.deepseek.com/usage',
          },
        }
      },
      async getPlatformSession() {
        return {
          token: 'secret-platform-token',
          origin: 'https://platform.example',
          requestHeaders: { 'x-dsh-test': 'ok' },
        }
      },
    }
    const credentials = {
      async resolve(ref) {
        return ref === 'DEEPSEEK_API_KEY' ? { value: 'sk-host-secret' } : null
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
      rulesRefreshMs: 3_600_000,
      calendarRefreshMs: 3_600_000,
      rulesPageUrl: 'ftp://evil.example/pricing',
      rulesUrl: 'javascript:alert(1)',
      apiKeyRefs: ['DEEPSEEK_API_KEY', 'bad\nref', 'x'.repeat(129)],
    })

    // Let the background public-data refresh settle before inspecting state.
    const until = originalNow() + 2_000
    while (calls.length < 4 && originalNow() < until) await new Promise((resolve) => setTimeout(resolve, 10))
    await new Promise((resolve) => setTimeout(resolve, 40))

    const stateRoute = routes.get('/dsh-pocket-money/api/state')
    const sessionRoute = routes.get('/dsh-pocket-money/api/session')
    assert.ok(stateRoute)
    assert.ok(sessionRoute)
    assert.equal(stateRoute.auth, 'required')
    assert.equal(sessionRoute.auth, 'required')
    assert.equal(calls.some((call) => /evil\.example/.test(call.url)), false)

    async function dispatch(route, request = {}) {
      const response = createResponseRecorder()
      await route.handler({
        method: request.method || 'GET',
        url: request.url || route.path,
        headers: request.headers || {},
      }, response)
      let json = null
      try { json = response.body === '' ? null : JSON.parse(response.body) } catch { /* non-JSON */ }
      return { ...response, json }
    }

    // Cross-site simple requests and wrong methods are rejected before work starts.
    let response = await dispatch(stateRoute)
    assert.equal(response.status, 403)
    assert.deepEqual(response.json, { ok: false, error: 'FORBIDDEN' })
    response = await dispatch(stateRoute, { method: 'POST', headers: CLIENT_HEADER })
    assert.equal(response.status, 405)
    assert.equal(response.headers.allow, 'GET')

    response = await dispatch(stateRoute, { headers: CLIENT_HEADER })
    assert.equal(response.status, 200)
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.equal(response.headers['x-content-type-options'], 'nosniff')
    assert.equal(response.headers['cross-origin-resource-policy'], 'same-origin')
    assert.equal(response.headers['referrer-policy'], 'no-referrer')
    assert.equal(response.headers['x-frame-options'], 'DENY')
    assert.equal(response.headers['x-permitted-cross-domain-policies'], 'none')
    const state = response.json
    assert.equal(state.ok, true)
    assert.deepEqual(state.links, { topUpUrl: 'https://platform.deepseek.com/top_up' })
    assert.equal(state.balance.total, 13)
    assert.equal(state.balance.toppedUp, 12.34)
    assert.equal(state.balance.granted, 0.66)
    assert.equal(state.usage.today.ok, true, JSON.stringify(state.usage.today))
    assert.equal(state.usage.month.ok, true, JSON.stringify(state.usage.month))
    assert.deepEqual(state.sources.map((source) => source.id), ['account', 'api:DEEPSEEK_API_KEY'])
    for (const secret of ['secret-platform-token', 'sk-host-secret', 'user:pass', 'PRIVATE_MESSAGE_SHOULD_NOT_LEAK']) {
      assert.equal(response.body.includes(secret), false)
    }

    // Switching to the API-key source uses the Host credential but never returns it.
    response = await dispatch(stateRoute, {
      url: `/dsh-pocket-money/api/state?source=${encodeURIComponent('api:DEEPSEEK_API_KEY')}`,
      headers: CLIENT_HEADER,
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.activeSourceId, 'api:DEEPSEEK_API_KEY')
    assert.equal(response.json.balance.total, 10)
    const balanceCall = calls.find((call) => call.url === 'https://api.deepseek.com/user/balance')
    assert.ok(balanceCall)
    assert.equal(balanceCall.headers.authorization, 'Bearer sk-host-secret')
    const platformCall = calls.find((call) => call.url.startsWith('https://platform.example/'))
    assert.ok(platformCall)
    assert.equal(platformCall.headers['x-dsh-auth-token'], 'secret-platform-token')
    assert.equal(balanceCall.redirect, 'error')
    assert.equal(platformCall.redirect, 'error')
    assert.equal(response.body.includes('sk-host-secret'), false)
    assert.equal(response.body.includes('secret-platform-token'), false)

    // Two overlapping state refreshes share one upstream fetch; both callers
    // must receive the final decorated usage values, not raw in-flight promises.
    nowMs += 5_000
    platformDelayMs = 60
    const [firstConcurrent, secondConcurrent] = await Promise.all([
      dispatch(stateRoute, { url: '/dsh-pocket-money/api/state?refresh=1', headers: CLIENT_HEADER }),
      dispatch(stateRoute, { url: '/dsh-pocket-money/api/state?refresh=1', headers: CLIENT_HEADER }),
    ])
    platformDelayMs = 0
    for (const concurrent of [firstConcurrent, secondConcurrent]) {
      assert.equal(concurrent.status, 200)
      assert.equal(concurrent.json.usage.today.ok, true)
      assert.equal(concurrent.json.usage.today.amount, 0)
      assert.equal(typeof concurrent.json.usage.today.rangeKey, 'string')
      assert.equal(concurrent.json.usage.month.ok, true)
      assert.equal(concurrent.json.usage.month.amount, 0)
      assert.equal('value' in concurrent.json.usage.month, false)
    }

    response = await dispatch(sessionRoute)
    assert.equal(response.status, 403)
    response = await dispatch(sessionRoute, {
      url: `/dsh-pocket-money/api/session?sessionId=${encodeURIComponent('../outside')}`,
      headers: CLIENT_HEADER,
    })
    assert.equal(response.status, 400)
    assert.deepEqual(response.json, { ok: false, error: 'INVALID_SESSION' })
    response = await dispatch(sessionRoute, {
      url: '/dsh-pocket-money/api/session?sessionId=missing',
      headers: CLIENT_HEADER,
    })
    assert.equal(response.status, 200)
    assert.deepEqual(response.json, { ok: false, error: 'SESSION_NOT_FOUND' })
    response = await dispatch(sessionRoute, {
      url: '/dsh-pocket-money/api/session?sessionId=session-a',
      headers: CLIENT_HEADER,
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.ok, true)
    assert.equal(response.json.total, 1)
    assert.equal(response.json.rows[0].cost, 1)
    assert.equal(response.body.includes('PRIVATE_MESSAGE_SHOULD_NOT_LEAK'), false)

    // Crossing Beijing midnight must not reuse yesterday as today's usage or
    // fold yesterday into the month twice. A failed new day fails closed.
    nowMs = Date.UTC(2026, 11, 29, 16, 1) // 2026-12-30 00:01 Beijing
    platformFailure = true
    response = await dispatch(stateRoute, {
      url: '/dsh-pocket-money/api/state?refresh=1',
      headers: CLIENT_HEADER,
    })
    assert.equal(response.status, 200)
    assert.equal(response.json.usage.today.ok, false)
    assert.equal(response.json.usage.today.amount, undefined)
    assert.equal(response.json.usage.today.stale, false)
    assert.equal(response.json.usage.month.ok, false)

    nowMs += 5_000
    platformFailure = false
    response = await dispatch(stateRoute, {
      url: '/dsh-pocket-money/api/state?refresh=1',
      headers: CLIENT_HEADER,
    })
    assert.equal(response.json.usage.today.ok, true)
    assert.equal(response.json.usage.month.ok, true)
    assert.equal(response.json.usage.month.amount, 0)

    // The only persisted data is public rules/calendar data, never account secrets.
    const cache = readFileSync(join(tempHome, 'dsh-pocket-money', 'cache.json'), 'utf8')
    for (const secret of ['secret-platform-token', 'sk-host-secret', 'user:pass']) {
      assert.equal(cache.includes(secret), false)
    }
    assert.ok(JSON.parse(cache).calendars['2026'].length > 0)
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
