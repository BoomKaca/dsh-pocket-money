/**
 * 零花钱 / dsh-pocket-money — Host half.
 *
 * Owns every read that touches DeepSeek credentials or account data:
 *   - balance: ctx.deepseekAccount.getBalance (account) or DEEPSEEK_API_KEY API
 *   - today / this month usage: the signed-in account's official Platform usage,
 *     requested on the Host with getPlatformSession() and never sent to the page
 *   - peak rules: official pricing page (or an optional public rules JSON URL)
 *   - calendar: public holiday-cn data (cached on disk, with built-in fallback)
 *   - current conversation cost: parsed from the durable session log
 *
 * The browser only receives sanitized numbers, labels, times and error codes.
 *
 * Attribution: the account metadata shape is adapted from dsh-quota-inline 0.1.2
 * (MIT, © 2026 pidongqianqian); see THIRD_PARTY_NOTICES.md. No endorsement is implied.
 */
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'
import { beijingDateRange, beijingParts, defaultRules, normalizeRules, parsePricingRulesFromHtml } from './lib/rules.js'
import {
  readJsonLimited, readTextLimited, realRootOf, resolveInsideRoot,
  safeExternalUrl, safeFetchUrl, sanitizeSessionId,
} from './lib/safety.js'
import { analyzeSessionEvents } from './lib/session-cost.js'
import { summarizePlatformUsage } from './lib/usage.js'

export const name = 'dsh-pocket-money'
export const inject = ['webServer']

const ROUTE_STATE = '/dsh-pocket-money/api/state'
const ROUTE_SESSION = '/dsh-pocket-money/api/session'
const DSH_VERSION = '0.4.0-rc.1'
const DEFAULT_PRICING_PAGE = 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'
const CALENDAR_MIRRORS = [
  'https://fastly.jsdelivr.net/gh/NateScarlet/holiday-cn@master/{year}.json',
  'https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/{year}.json',
  'https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/{year}.json',
]
const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url))
const CLIENT_HEADER = 'x-dsh-pocket-money-client'
const CLIENT_HEADER_VALUE = 'web'
const CACHE_FILE_LIMIT = 2_000_000
const CALENDAR_BODY_LIMIT = 512_000
const RULES_JSON_LIMIT = 256_000
const PRICING_PAGE_LIMIT = 2_000_000
const PLATFORM_USAGE_LIMIT = 4_000_000
const API_BALANCE_LIMIT = 64_000
const API_KEY_REF_LIMIT = 16
const USAGE_DAY_CACHE_LIMIT = 400

function dshHome() {
  const value = process.env.DSH_HOME
  return typeof value === 'string' && value.trim() !== '' ? value : join(homedir(), '.dsh')
}

function numberOr(value, fallback, min, max) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

function resolveOptions(config) {
  const input = config && typeof config === 'object' ? config : {}
  const refs = Array.isArray(input.apiKeyRefs) ? input.apiKeyRefs : ['DEEPSEEK_API_KEY']
  const apiKeyRefs = [...new Set(
    refs
      .filter((ref) => typeof ref === 'string')
      .map((ref) => ref.trim())
      .filter((ref) => ref.length > 0 && ref.length <= 128 && !/[\u0000-\u001f\u007f]/.test(ref)),
  )].slice(0, API_KEY_REF_LIMIT)
  const rulesPage = typeof input.rulesPageUrl === 'string' ? safeFetchUrl(input.rulesPageUrl) : null
  const rulesJson = typeof input.rulesUrl === 'string' ? safeFetchUrl(input.rulesUrl) : null
  return {
    balanceCacheMs: numberOr(input.balanceCacheMs, 30_000, 1_000, 3_600_000),
    usageCacheMs: numberOr(input.usageCacheMs, 60_000, 5_000, 3_600_000),
    forceMinGapMs: numberOr(input.forceMinGapMs, 4_000, 0, 60_000),
    pollMs: numberOr(input.pollMs, 60_000, 10_000, 3_600_000),
    rulesRefreshMs: numberOr(input.rulesRefreshMs, 6 * 3_600_000, 60_000, 7 * 24 * 3_600_000),
    calendarRefreshMs: numberOr(input.calendarRefreshMs, 6 * 3_600_000, 60_000, 7 * 24 * 3_600_000),
    rulesPageUrl: rulesPage || DEFAULT_PRICING_PAGE,
    rulesUrl: rulesJson || '',
    apiKeyRefs,
    colorBase: numberOr(input.colorBase, 10, 0.5, 100_000),
    colorStep: numberOr(input.colorStep, 0.5, 0.1, 10_000),
    maxSessionCache: numberOr(input.maxSessionCache, 32, 1, 200),
  }
}

function normalizeCalendarPayload(payload, year) {
  if (!payload || typeof payload !== 'object' || Number(payload.year) !== year || !Array.isArray(payload.days)) return null
  const days = []
  if (payload.days.length > 400) return null
  for (const day of payload.days) {
    if (!day || typeof day !== 'object') continue
    if (typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) continue
    if (day.isOffDay !== true) continue
    days.push({ date: day.date, name: typeof day.name === 'string' ? day.name.slice(0, 80) : '' })
  }
  return days.length > 0 ? days : null
}

function normalizeCachedDays(list) {
  if (!Array.isArray(list)) return null
  if (list.length > 400) return null
  const days = []
  for (const day of list) {
    if (!day || typeof day !== 'object') continue
    if (typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) continue
    days.push({ date: day.date, name: typeof day.name === 'string' ? day.name.slice(0, 80) : '' })
  }
  return days
}

function calendarToHolidays(calendars) {
  const holidays = Object.create(null)
  for (const days of Object.values(calendars)) {
    for (const day of days) holidays[day.date] = day.name || ''
  }
  return holidays
}

function loadBuiltinCalendars() {
  const calendars = {}
  const directory = join(PLUGIN_ROOT, 'lib', 'calendar')
  try {
    for (const file of readdirSync(directory)) {
      if (!/^\d{4}\.json$/.test(file)) continue
      try {
        const parsed = JSON.parse(readFileSync(join(directory, file), 'utf8'))
        const days = normalizeCachedDays(parsed?.days)
        if (days && days.length > 0) calendars[String(Number(file.slice(0, 4)))] = days
      } catch {
        /* skip a malformed built-in file */
      }
    }
  } catch {
    /* no built-in directory: online refresh is the only source */
  }
  return calendars
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    pragma: 'no-cache',
    'cross-origin-resource-policy': 'same-origin',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'x-permitted-cross-domain-policies': 'none',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

export function apply(ctx, config = {}) {
  const options = resolveOptions(config)
  const cacheDirectory = join(dshHome(), 'dsh-pocket-money')
  const cacheFile = join(cacheDirectory, 'cache.json')
  const sessionsRoot = join(dshHome(), 'sessions')

  const builtinCalendars = loadBuiltinCalendars()
  let calendarYears = builtinCalendars
  let rules = defaultRules()
  let rulesUpdatedAt = null
  let calendarUpdatedAt = null
  let holidays = calendarToHolidays(calendarYears)
  let disposed = false
  let refreshTimer = null
  let rulesLastAttempt = 0
  let calendarLastAttempt = 0

  // Restore public rules/calendar snapshots from the last run.
  try {
    const cached = statSync(cacheFile).size <= CACHE_FILE_LIMIT
      ? JSON.parse(readFileSync(cacheFile, 'utf8'))
      : null
    if (cached && typeof cached === 'object') {
      if (cached.rules) {
        const normalized = normalizeRules(cached.rules, cached.rules.source || 'cache')
        if (normalized) {
          normalized.updatedAt = Number(cached.rulesUpdatedAt) || normalized.updatedAt || null
          rules = normalized
          rulesUpdatedAt = normalized.updatedAt
        }
      }
      if (cached.calendars && typeof cached.calendars === 'object') {
        const merged = { ...calendarYears }
        for (const [year, list] of Object.entries(cached.calendars)) {
          if (!/^\d{4}$/.test(year)) continue
          const days = normalizeCachedDays(list)
          if (days && days.length > 0) merged[year] = days
        }
        calendarYears = merged
      }
      calendarUpdatedAt = Number(cached.calendarUpdatedAt) || null
      holidays = calendarToHolidays(calendarYears)
    }
  } catch {
    /* no cache yet */
  }

  function writeCache() {
    let temporary = null
    try {
      mkdirSync(cacheDirectory, { recursive: true, mode: 0o700 })
      const payload = JSON.stringify({
        version: 1,
        rules,
        calendars: calendarYears,
        rulesUpdatedAt,
        calendarUpdatedAt,
      })
      temporary = `${cacheFile}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
      writeFileSync(temporary, payload, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
      try {
        renameSync(temporary, cacheFile)
      } catch {
        try { unlinkSync(cacheFile) } catch { /* absent */ }
        renameSync(temporary, cacheFile)
      }
    } catch {
      if (temporary !== null) {
        try { unlinkSync(temporary) } catch { /* already renamed or absent */ }
      }
      /* cache persistence is best effort; live state stays valid */
    }
  }

  const usageCache = {
    today: { at: 0, lastAttempt: 0, key: '', value: null, lastGood: null, lastGoodKey: '', pending: null, pendingKey: '' },
    month: { at: 0, lastAttempt: 0, key: '', value: null, lastGood: null, lastGoodKey: '', pending: null, pendingKey: '' },
  }
  const usageDayCache = new Map()

  function invalidateDerivedCaches() {
    for (const cache of Object.values(usageCache)) {
      cache.key = ''
      cache.at = 0
    }
    usageDayCache.clear()
    sessionCostCache.clear()
  }

  async function fetchCalendarYear(year) {
    for (const mirror of CALENDAR_MIRRORS) {
      try {
        const url = mirror.replace('{year}', String(year))
        const response = await fetch(url, {
          headers: { accept: 'application/json', 'user-agent': 'dsh-pocket-money' },
          redirect: 'follow',
          signal: AbortSignal.timeout(12_000),
        })
        if (!response.ok) continue
        const text = await readTextLimited(response, CALENDAR_BODY_LIMIT)
        const parsed = JSON.parse(text)
        const days = normalizeCalendarPayload(parsed, year)
        if (days) return days
      } catch {
        /* try the next mirror */
      }
    }
    return null
  }

  async function refreshCalendars(force = false) {
    const now = Date.now()
    const currentYear = beijingParts(now).year
    const missing = !calendarYears[String(currentYear)]
    if (!force && !missing && now - calendarLastAttempt < options.calendarRefreshMs) return
    calendarLastAttempt = now
    const years = [currentYear - 1, currentYear, currentYear + 1]
    const fetched = await Promise.all(years.map(async (year) => [year, await fetchCalendarYear(year)]))
    if (disposed) return
    let changed = false
    for (const [year, days] of fetched) {
      if (!days || days.length === 0) continue
      const key = String(year)
      if (JSON.stringify(calendarYears[key] || null) === JSON.stringify(days)) continue
      calendarYears = { ...calendarYears, [key]: days }
      changed = true
    }
    if (changed) {
      calendarUpdatedAt = Date.now()
      holidays = calendarToHolidays(calendarYears)
      invalidateDerivedCaches()
      writeCache()
    }
  }

  async function refreshRules(force = false) {
    const now = Date.now()
    if (!force && now - rulesLastAttempt < options.rulesRefreshMs) return
    rulesLastAttempt = now
    let next = null
    if (options.rulesUrl !== '') {
      try {
        const response = await fetch(options.rulesUrl, {
          headers: { accept: 'application/json', 'user-agent': 'dsh-pocket-money' },
          redirect: 'follow',
          signal: AbortSignal.timeout(12_000),
        })
        if (response.ok) {
          const text = await readTextLimited(response, RULES_JSON_LIMIT)
          next = normalizeRules(JSON.parse(text), 'remote-json')
        }
      } catch {
        /* fall through to the official page */
      }
    }
    if (!next) {
      try {
        const response = await fetch(options.rulesPageUrl, {
          headers: { accept: 'text/html', 'user-agent': 'dsh-pocket-money' },
          redirect: 'follow',
          signal: AbortSignal.timeout(15_000),
        })
        if (response.ok) {
          const html = await readTextLimited(response, PRICING_PAGE_LIMIT)
          next = parsePricingRulesFromHtml(html)
        }
      } catch {
        /* keep previous rules */
      }
    }
    if (disposed) return
    if (next) {
      next.updatedAt = Date.now()
      rules = next
      rulesUpdatedAt = next.updatedAt
      invalidateDerivedCaches()
      writeCache()
    } else {
      rulesLastAttempt = 0 // retry at the next tick instead of waiting a full period
    }
  }

  const sessionCostCache = new Map()
  const sessionPathCache = new Map()
  const sessionPathCacheLimit = Math.max(64, options.maxSessionCache * 8)

  function rememberSessionPath(sessionId, file) {
    sessionPathCache.delete(sessionId)
    sessionPathCache.set(sessionId, file)
    while (sessionPathCache.size > sessionPathCacheLimit) {
      const oldest = sessionPathCache.keys().next().value
      if (oldest === undefined) break
      sessionPathCache.delete(oldest)
    }
  }

  function findSessionLog(sessionId) {
    const realRoot = realRootOf(sessionsRoot)
    if (realRoot === null) return undefined
    const cachedPath = sessionPathCache.get(sessionId)
    if (cachedPath) {
      const verified = resolveInsideRoot(realRoot, cachedPath)
      if (verified !== null) {
        try {
          if (statSync(verified).isFile()) return verified
        } catch {
          /* file vanished: rescan below */
        }
      }
      sessionPathCache.delete(sessionId)
    }
    let projects
    try {
      projects = readdirSync(sessionsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
    } catch {
      return undefined
    }
    const names = sessionId.startsWith('session-') ? [sessionId] : [sessionId, `session-${sessionId}`]
    for (const project of projects) {
      for (const name of names) {
        const file = join(sessionsRoot, project, name, 'session.v4.jsonl.zstd')
        const verified = resolveInsideRoot(realRoot, file)
        if (verified === null) continue
        try {
          if (statSync(verified).isFile()) {
            rememberSessionPath(sessionId, verified)
            return verified
          }
        } catch {
          /* not this project */
        }
      }
    }
    return undefined
  }

  function getSessionCost(sessionId) {
    const file = findSessionLog(sessionId)
    if (file === undefined) return { ok: false, error: 'SESSION_NOT_FOUND' }
    let stat
    try {
      stat = statSync(file)
    } catch {
      return { ok: false, error: 'SESSION_NOT_FOUND' }
    }
    const key = `${stat.size}:${stat.mtimeMs}:${rulesUpdatedAt || 0}:${calendarUpdatedAt || 0}`
    const previous = sessionCostCache.get(sessionId)
    if (previous && previous.key === key) return previous.value
    let text
    try {
      text = zstdDecompressSync(readFileSync(file)).toString('utf8')
    } catch {
      return previous ? { ...previous.value, stale: true } : { ok: false, error: 'SESSION_UNAVAILABLE' }
    }
    const events = []
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (trimmed === '') continue
      try {
        const event = JSON.parse(trimmed)
        if (event && typeof event === 'object') events.push(event)
      } catch {
        /* ignore a partially written tail line */
      }
    }
    let value
    try {
      value = analyzeSessionEvents(events, { rules, holidays })
      value.updatedAt = Date.now()
      value.fileModifiedAt = stat.mtimeMs
    } catch {
      return { ok: false, error: 'SESSION_UNAVAILABLE' }
    }
    sessionCostCache.set(sessionId, { key, value })
    while (sessionCostCache.size > options.maxSessionCache) {
      const oldest = sessionCostCache.keys().next().value
      if (oldest === undefined) break
      sessionCostCache.delete(oldest)
    }
    return value
  }

  // ---- balance sources ---------------------------------------------------

  function accountMetadata() {
    return {
      version: DSH_VERSION,
      locale: 'zh-CN',
      timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    }
  }

  function addWallet(byCurrency, currency, amount, field) {
    const code = String(currency || '').toUpperCase()
    if (code !== 'CNY' && code !== 'USD') return
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric < 0) return
    if (!byCurrency.has(code)) byCurrency.set(code, { currency: code, toppedUp: 0, granted: 0 })
    byCurrency.get(code)[field] += numeric
  }

  function walletResult(byCurrency) {
    const wallets = [...byCurrency.values()].map((row) => {
      const toppedUp = Math.round(row.toppedUp * 1_000_000) / 1_000_000
      const granted = Math.round(row.granted * 1_000_000) / 1_000_000
      return { currency: row.currency, toppedUp, granted, total: Math.round((toppedUp + granted) * 1_000_000) / 1_000_000 }
    })
    if (wallets.length === 0) return null
    const primary = wallets.find((wallet) => wallet.currency === 'CNY') || wallets[0]
    return {
      currency: primary.currency,
      total: primary.total,
      toppedUp: primary.toppedUp,
      granted: primary.granted,
      wallets,
    }
  }

  function normalizeAccountBalance(outcome) {
    if (!outcome || outcome.status !== 'ready') return null
    const byCurrency = new Map()
    for (const wallet of Array.isArray(outcome.value) ? outcome.value : []) {
      addWallet(byCurrency, wallet?.currency, wallet?.balance, 'toppedUp')
    }
    for (const wallet of Array.isArray(outcome.bonusWallets) ? outcome.bonusWallets : []) {
      addWallet(byCurrency, wallet?.currency, wallet?.balance, 'granted')
    }
    return walletResult(byCurrency)
  }

  function normalizeApiBalance(payload) {
    if (!payload || !Array.isArray(payload.balance_infos)) return null
    const byCurrency = new Map()
    for (const info of payload.balance_infos) {
      if (!info || typeof info !== 'object') continue
      const currency = String(info.currency || '').toUpperCase()
      const grantedRaw = Number(info.granted_balance)
      const toppedRaw = Number(info.topped_up_balance)
      const totalRaw = Number(info.total_balance)
      if (Number.isFinite(grantedRaw)) addWallet(byCurrency, currency, grantedRaw, 'granted')
      if (Number.isFinite(toppedRaw)) addWallet(byCurrency, currency, toppedRaw, 'toppedUp')
      else if (Number.isFinite(totalRaw)) {
        const granted = Number.isFinite(grantedRaw) ? grantedRaw : 0
        addWallet(byCurrency, currency, Math.max(0, totalRaw - granted), 'toppedUp')
      }
    }
    return walletResult(byCurrency)
  }

  const accountCache = { at: 0, lastAttempt: 0, pending: null, data: null, lastGood: null }

  async function getPlatformSessionSafe() {
    try {
      const service = ctx.get('deepseekAccount')
      if (service === undefined || typeof service.getPlatformSession !== 'function') return null
      return await service.getPlatformSession()
    } catch {
      return null
    }
  }

  async function readAccountLinks() {
    try {
      const service = ctx.get('deepseekAccount')
      if (service === undefined || typeof service.getState !== 'function') {
        return { topUpUrl: null }
      }
      const state = await service.getState()
      const links = state && state.links && typeof state.links === 'object' ? state.links : {}
      return { topUpUrl: safeExternalUrl(links.topUpUrl) }
    } catch {
      return { topUpUrl: null }
    }
  }

  async function readAccountBalance(force) {
    const now = Date.now()
    if (accountCache.data && now - accountCache.at < options.balanceCacheMs) return accountCache.data
    if (accountCache.pending) return accountCache.pending
    if (accountCache.data && now - accountCache.lastAttempt < options.forceMinGapMs) return accountCache.data
    accountCache.lastAttempt = now
    accountCache.pending = (async () => {
      try {
        const service = ctx.get('deepseekAccount')
        if (service === undefined || typeof service.getBalance !== 'function') {
          const data = { status: 'unavailable' }
          accountCache.data = data
          accountCache.at = Date.now()
          return data
        }
        let outcome
        try {
          outcome = await service.getBalance(accountMetadata())
        } catch {
          outcome = undefined
        }
        if (outcome === null) {
          const data = { status: 'signed-out' }
          accountCache.data = data
          accountCache.at = Date.now()
          return data
        }
        const normalized = normalizeAccountBalance(outcome)
        if (outcome && outcome.status === 'ready' && normalized) {
          const data = { status: 'ready', ...normalized, updatedAt: Date.now(), stale: false }
          accountCache.data = data
          accountCache.at = Date.now()
          accountCache.lastGood = { ...normalized, updatedAt: data.updatedAt }
          return data
        }
        const last = accountCache.lastGood
        const data = {
          status: 'failed',
          error: 'BALANCE_UNAVAILABLE',
          ...(last || { currency: 'CNY', total: null, toppedUp: null, granted: null, wallets: [] }),
          updatedAt: last?.updatedAt || null,
          stale: Boolean(last),
        }
        accountCache.data = data
        accountCache.at = Date.now()
        return data
      } finally {
        accountCache.pending = null
      }
    })()
    return accountCache.pending
  }

  const apiCache = new Map()

  async function resolveApiKey(ref) {
    try {
      const credentials = ctx.get('credentials')
      if (credentials === undefined || typeof credentials.resolve !== 'function') return null
      const resolved = await credentials.resolve(ref)
      return resolved && typeof resolved.value === 'string' && resolved.value !== '' ? resolved.value : null
    } catch {
      return null
    }
  }

  async function readApiBalance(ref, force, key) {
    const now = Date.now()
    let cache = apiCache.get(ref)
    if (cache === undefined) {
      cache = { at: 0, lastAttempt: 0, pending: null, data: null, lastGood: null }
      apiCache.set(ref, cache)
    }
    if (cache.data && now - cache.at < options.balanceCacheMs) return cache.data
    if (cache.pending) return cache.pending
    if (cache.data && now - cache.lastAttempt < options.forceMinGapMs) return cache.data
    cache.lastAttempt = now
    cache.pending = (async () => {
      try {
        if (typeof key !== 'string' || key === '') {
          const data = { status: 'signed-out' }
          cache.data = data
          cache.at = Date.now()
          return data
        }
        let response
        try {
          response = await fetch('https://api.deepseek.com/user/balance', {
            headers: { authorization: 'Bearer ' + key, accept: 'application/json' },
            redirect: 'error',
            signal: AbortSignal.timeout(12_000),
          })
        } catch {
          response = null
        }
        let normalized = null
        if (response && response.ok) {
          try {
            normalized = normalizeApiBalance(await readJsonLimited(response, API_BALANCE_LIMIT))
          } catch {
            normalized = null
          }
        }
        if (normalized) {
          const data = { status: 'ready', ...normalized, updatedAt: Date.now(), stale: false }
          cache.data = data
          cache.at = Date.now()
          cache.lastGood = { ...normalized, updatedAt: data.updatedAt }
          return data
        }
        const last = cache.lastGood
        const data = {
          status: 'failed',
          error: 'BALANCE_UNAVAILABLE',
          ...(last || { currency: 'CNY', total: null, toppedUp: null, granted: null, wallets: [] }),
          updatedAt: last?.updatedAt || null,
          stale: Boolean(last),
        }
        cache.data = data
        cache.at = Date.now()
        return data
      } finally {
        cache.pending = null
      }
    })()
    return cache.pending
  }

  // ---- official Platform usage (today / this month) ----------------------

  function usageFailure(code, rangeKey = '') {
    return { ok: false, code, updatedAt: Date.now(), stale: false, rangeKey }
  }

  function usageVersion() {
    return `${rulesUpdatedAt || 0}:${calendarUpdatedAt || 0}`
  }

  async function fetchUsageRange(platformSession, startSec, endSec) {
    if (!platformSession || typeof platformSession.token !== 'string' || !platformSession.origin) {
      return { ok: false, code: 'SIGNED_OUT' }
    }
    let url
    try {
      url = new URL('/api/v0/usage/by_api_key/amount', platformSession.origin)
      url.searchParams.set('start', String(startSec))
      url.searchParams.set('end', String(endSec))
      url.searchParams.set('tz', '28800')
    } catch {
      return { ok: false, code: 'USAGE_UNAVAILABLE' }
    }
    let response
    try {
      response = await fetch(url, {
        headers: {
          ...(platformSession.requestHeaders && typeof platformSession.requestHeaders === 'object'
            ? platformSession.requestHeaders
            : {}),
          'x-dsh-auth-token': platformSession.token,
          accept: 'application/json',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      return { ok: false, code: 'USAGE_UNAVAILABLE' }
    }
    if (response.status === 401 || response.status === 403) return { ok: false, code: 'SESSION_EXPIRED' }
    if (!response.ok) return { ok: false, code: 'USAGE_UNAVAILABLE' }
    let raw = null
    try {
      raw = await readJsonLimited(response, PLATFORM_USAGE_LIMIT)
    } catch {
      raw = null
    }
    const summary = summarizePlatformUsage(raw, { rules, holidays, startSec, endSec })
    if (!summary.ok) {
      return { ok: false, code: summary.code === 'SESSION_EXPIRED' ? 'SESSION_EXPIRED' : 'USAGE_UNAVAILABLE' }
    }
    return {
      ok: true,
      amount: summary.amount,
      tokens: summary.tokens,
      requests: summary.requests,
      partial: summary.partial,
      unknownModels: summary.unknownModels,
    }
  }

  async function getTodayUsage(force, platformSession) {
    const range = beijingDateRange(Date.now(), 'today')
    const key = `${range.startSec}:${range.endSec}:${usageVersion()}`
    const cache = usageCache.today
    const now = Date.now()
    if (!force && cache.value && cache.key === key && now - cache.at < options.usageCacheMs) return cache.value
    if (cache.pending && cache.pendingKey === key) return cache.pending
    if (cache.value && cache.key === key && now - cache.lastAttempt < options.forceMinGapMs) return cache.value
    cache.lastAttempt = now
    if (!platformSession || typeof platformSession.token !== 'string' || !platformSession.origin) {
      const value = usageFailure('SIGNED_OUT', key)
      cache.value = value
      cache.key = key
      cache.at = Date.now()
      return value
    }
    cache.pendingKey = key
    // Every caller (including one joining an in-flight request) receives the
    // decorated value, never the raw upstream outcome.
    const pending = (async () => {
      let outcome
      try {
        outcome = await fetchUsageRange(platformSession, range.startSec, range.endSec)
      } catch {
        outcome = { ok: false, code: 'USAGE_UNAVAILABLE' }
      }
      if (outcome.ok) {
        const value = { ...outcome, updatedAt: Date.now(), stale: false, rangeKey: key }
        cache.value = value
        cache.key = key
        cache.at = Date.now()
        cache.lastGood = value
        cache.lastGoodKey = key
        return value
      }
      // A stale fallback is only valid for the same Beijing day and rule set.
      // Showing yesterday as "today" would also make the month double count it.
      const last = cache.lastGoodKey === key ? cache.lastGood : null
      const value = last
        ? { ...last, stale: true, code: outcome.code, rangeKey: key }
        : usageFailure(outcome.code, key)
      cache.value = value
      cache.key = key
      cache.at = Date.now()
      return value
    })()
    cache.pending = pending
    try {
      return await pending
    } finally {
      if (cache.pending === pending) {
        cache.pending = null
        cache.pendingKey = ''
      }
    }
  }

  async function getMonthUsage(force, platformSession, todayValue) {
    const now = Date.now()
    const parts = beijingParts(now)
    const todayRange = beijingDateRange(now, 'today')
    const monthStartMs = Date.UTC(parts.year, parts.month - 1, 1) - 8 * 3_600_000
    const version = usageVersion()
    const todayKey = `${todayRange.startSec}:${todayRange.endSec}:${version}`
    const key = `${monthStartMs}:${todayRange.endSec}:${version}`
    const cache = usageCache.month
    if (!force && cache.value && cache.key === key && now - cache.at < options.usageCacheMs) return cache.value
    if (cache.pending && cache.pendingKey === key) return cache.pending
    if (cache.value && cache.key === key && now - cache.lastAttempt < options.forceMinGapMs) return cache.value
    cache.lastAttempt = now
    cache.pendingKey = key
    const pending = (async () => {
      let value = null
      let failure = null
      try {
        if (!platformSession || typeof platformSession.token !== 'string' || !platformSession.origin) {
          failure = 'SIGNED_OUT'
        } else {
          const today = todayValue && typeof todayValue === 'object' && todayValue.rangeKey === todayKey
            ? todayValue
            : await getTodayUsage(force, platformSession)
          if (!today.ok) {
            failure = today.code || 'USAGE_UNAVAILABLE'
          } else {
            // The platform API switches to one-bucket-per-day when the requested
            // span exceeds a day, which loses the intra-day peak split. Query each
            // completed day separately (still hourly) and cache it.
            const previousDays = Math.max(0, Math.round((todayRange.startMs - monthStartMs) / 86_400_000))
            const results = new Array(previousDays)
            const missing = []
            for (let index = 0; index < previousDays; index += 1) {
              const dayStartMs = monthStartMs + index * 86_400_000
              const dayKey = beijingParts(dayStartMs).dateKey
              const cacheKey = `${dayKey}|${version}`
              const cached = usageDayCache.get(cacheKey)
              if (cached) results[index] = cached
              else {
                missing.push({
                  index,
                  cacheKey,
                  startSec: Math.floor(dayStartMs / 1000),
                  endSec: Math.floor((dayStartMs + 86_400_000) / 1000),
                })
              }
            }
            let cursor = 0
            const worker = async () => {
              while (cursor < missing.length) {
                const item = missing[cursor]
                cursor += 1
                let result
                try {
                  result = await fetchUsageRange(platformSession, item.startSec, item.endSec)
                } catch {
                  result = { ok: false, code: 'USAGE_UNAVAILABLE' }
                }
                results[item.index] = result
                if (result.ok) {
                  usageDayCache.set(item.cacheKey, result)
                  while (usageDayCache.size > USAGE_DAY_CACHE_LIMIT) {
                    const oldest = usageDayCache.keys().next().value
                    if (oldest === undefined) break
                    usageDayCache.delete(oldest)
                  }
                }
              }
            }
            const concurrency = Math.min(4, Math.max(1, missing.length))
            await Promise.all(Array.from({ length: concurrency }, () => worker()))
            let amount = Number(today.amount) || 0
            let tokens = Number(today.tokens) || 0
            let requests = Number(today.requests) || 0
            let partial = Boolean(today.partial)
            const unknownModels = new Set(Array.isArray(today.unknownModels) ? today.unknownModels : [])
            let failedDays = 0
            let failureCode = null
            for (const result of results) {
              if (!result || !result.ok) {
                failedDays += 1
                failureCode = result?.code || 'USAGE_UNAVAILABLE'
                continue
              }
              amount += Number(result.amount) || 0
              tokens += Number(result.tokens) || 0
              requests += Number(result.requests) || 0
              if (result.partial) partial = true
              for (const model of Array.isArray(result.unknownModels) ? result.unknownModels : []) unknownModels.add(model)
            }
            if (failedDays >= previousDays && failedDays > 0) {
              failure = failureCode || 'USAGE_UNAVAILABLE'
            } else {
              value = {
                ok: true,
                amount: Math.round(amount * 1_000_000) / 1_000_000,
                tokens: Math.round(tokens),
                requests: Math.round(requests),
                partial: partial || failedDays > 0,
                incomplete: failedDays > 0,
                unknownModels: [...unknownModels],
                updatedAt: Date.now(),
                stale: Boolean(today.stale),
                rangeKey: key,
              }
            }
          }
        }
      } catch {
        failure = 'USAGE_UNAVAILABLE'
      }
      if (value) {
        cache.value = value
        cache.key = key
        cache.at = Date.now()
        cache.lastGood = value
        cache.lastGoodKey = key
        return value
      }
      const last = cache.lastGoodKey === key ? cache.lastGood : null
      const finalValue = last
        ? { ...last, stale: true, code: failure, rangeKey: key }
        : usageFailure(failure, key)
      cache.value = finalValue
      cache.key = key
      cache.at = Date.now()
      return finalValue
    })()
    cache.pending = pending
    try {
      return await pending
    } finally {
      if (cache.pending === pending) {
        cache.pending = null
        cache.pendingKey = ''
      }
    }
  }

  // ---- routes ------------------------------------------------------------

  async function buildState(preferredSource, force) {
    const account = await readAccountBalance(force)
    const platformSession = await getPlatformSessionSafe()
    const sources = []
    if (account.status === 'ready' || account.status === 'failed') {
      sources.push({ id: 'account', kind: 'account' })
    }
    const apiKeys = new Map()
    for (const ref of options.apiKeyRefs) {
      const key = await resolveApiKey(ref)
      if (key) {
        apiKeys.set(ref, key)
        sources.push({ id: `api:${ref}`, kind: 'api', ref })
      }
    }
    const active = sources.find((source) => source.id === preferredSource) || sources[0] || null
    let balance = null
    if (active) {
      balance = active.kind === 'account'
        ? account
        : await readApiBalance(active.ref, force, apiKeys.get(active.ref))
    }
    const today = await getTodayUsage(force, platformSession)
    const month = await getMonthUsage(force, platformSession, today)
    const links = await readAccountLinks()
    const calendarYearsList = Object.keys(calendarYears).map(Number).filter(Number.isFinite).sort((a, b) => a - b)
    return {
      ok: true,
      fetchedAt: Date.now(),
      pollMs: options.pollMs,
      sources,
      activeSourceId: active ? active.id : null,
      balance,
      links,
      usage: { today, month },
      rules: {
        peakWindows: rules.peakWindows.map((window) => [...window]),
        peakDays: [...rules.peakDays],
        timezoneOffsetMinutes: rules.timezoneOffsetMinutes,
        source: rules.source,
        updatedAt: rulesUpdatedAt,
      },
      calendar: {
        years: calendarYearsList,
        holidays,
        updatedAt: calendarUpdatedAt,
      },
      color: { base: options.colorBase, step: options.colorStep },
    }
  }

  ctx.effect(() => {
    void refreshRules(true)
    void refreshCalendars(true)
    const tick = () => {
      void refreshRules(false)
      void refreshCalendars(false)
    }
    refreshTimer = setInterval(tick, Math.min(30 * 60_000, options.rulesRefreshMs, options.calendarRefreshMs))
    return () => {
      disposed = true
      if (refreshTimer !== null) clearInterval(refreshTimer)
      refreshTimer = null
    }
  }, 'dsh-pocket-money: calendar and rule refresh')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_STATE,
    auth: 'required',
    handler: async (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405, { allow: 'GET' })
        res.end()
        return
      }
      if (req.headers[CLIENT_HEADER] !== CLIENT_HEADER_VALUE) {
        sendJson(res, 403, { ok: false, error: 'FORBIDDEN' })
        return
      }
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const rawSource = url.searchParams.get('source')
        const source = rawSource && rawSource.length <= 256 ? rawSource : undefined
        const force = url.searchParams.get('refresh') === '1'
        sendJson(res, 200, await buildState(source, force))
      } catch {
        sendJson(res, 500, { ok: false, error: 'unavailable' })
      }
    },
  }), 'dsh-pocket-money: state route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_SESSION,
    auth: 'required',
    handler: async (req, res) => {
      if (req.method !== 'GET') {
        res.writeHead(405, { allow: 'GET' })
        res.end()
        return
      }
      if (req.headers[CLIENT_HEADER] !== CLIENT_HEADER_VALUE) {
        sendJson(res, 403, { ok: false, error: 'FORBIDDEN' })
        return
      }
      try {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const sessionId = sanitizeSessionId(url.searchParams.get('sessionId'))
        if (sessionId === null) {
          sendJson(res, 400, { ok: false, error: 'INVALID_SESSION' })
          return
        }
        sendJson(res, 200, getSessionCost(sessionId))
      } catch {
        sendJson(res, 500, { ok: false, error: 'unavailable' })
      }
    },
  }), 'dsh-pocket-money: session cost route')
}
