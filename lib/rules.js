/**
 * Pure time, pricing and rule helpers for 零花钱 / dsh-pocket-money.
 *
 * All instants are epoch milliseconds. Billing rules are evaluated in Beijing
 * time (UTC+8), independent of the machine's local timezone. No I/O lives in
 * this module so the same helpers are unit-testable offline.
 */

export const BEIJING_OFFSET_MINUTES = 480
export const DAY_MS = 86_400_000
export const BEIJING_OFFSET_MS = BEIJING_OFFSET_MINUTES * 60_000

/** Peak windows in Beijing minutes-of-day: 09:00–12:00 and 14:00–18:00. */
export const DEFAULT_PEAK_WINDOWS = Object.freeze([
  Object.freeze([9 * 60, 12 * 60]),
  Object.freeze([14 * 60, 18 * 60]),
])

/** JS weekdays, Sunday=0 … Saturday=6. Monday–Friday are peak candidates. */
export const DEFAULT_PEAK_DAYS = Object.freeze([1, 2, 3, 4, 5])

/**
 * CNY per million tokens: [off-peak, peak].
 * Source: DeepSeek official Models & Pricing page, verified 2026-12-29.
 *   deepseek-flash  hit 0.02/0.04, miss 1/2,   output 4/8
 *   deepseek-v4-pro hit 0.15/0.30, miss 4.5/9, output 13.5/27
 */
export const PRICE_TABLE = Object.freeze({
  flash: Object.freeze({
    hit: Object.freeze([0.02, 0.04]),
    miss: Object.freeze([1, 2]),
    out: Object.freeze([4, 8]),
  }),
  pro: Object.freeze({
    hit: Object.freeze([0.15, 0.3]),
    miss: Object.freeze([4.5, 9]),
    out: Object.freeze([13.5, 27]),
  }),
})

const FLASH_ALIASES = new Set([
  'deepseek-chat',
  'deepseek-reasoner',
  'deepseek-v3',
  'deepseek-v3.2',
  'deepseek-v4-flash',
  'deepseek-v4-flash-vision-exp',
])

/** Built-in fallback rules used offline or when the online refresh fails. */
export function defaultRules() {
  return {
    peakWindows: DEFAULT_PEAK_WINDOWS.map((window) => [...window]),
    peakDays: [...DEFAULT_PEAK_DAYS],
    timezoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    source: 'builtin',
    updatedAt: null,
  }
}

/**
 * Validate and normalize a rules object (remote JSON or parsed official page).
 * Only the Beijing timezone is supported; unsupported shapes return null and
 * callers keep the previous good rules.
 * @param {unknown} input
 * @param {string} source
 */
export function normalizeRules(input, source = 'remote') {
  if (!input || typeof input !== 'object') return null
  const windowsInput = input.peakWindows ?? input.windows
  if (!Array.isArray(windowsInput) || windowsInput.length === 0 || windowsInput.length > 6) return null
  const windows = []
  for (const window of windowsInput) {
    if (!Array.isArray(window) || window.length !== 2) return null
    const start = Number(window[0])
    const end = Number(window[1])
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null
    if (start < 0 || end > 1440 || start >= end) return null
    windows.push([start, end])
  }
  windows.sort((a, b) => a[0] - b[0])
  for (let index = 1; index < windows.length; index += 1) {
    if (windows[index][0] < windows[index - 1][1]) return null
  }
  const daysInput = input.peakDays ?? input.peak_days ?? DEFAULT_PEAK_DAYS
  if (!Array.isArray(daysInput) || daysInput.length === 0 || daysInput.length > 14) return null
  const peakDays = [...new Set(daysInput.map(Number))]
  if (peakDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) return null
  peakDays.sort((a, b) => a - b)
  const offset = input.timezoneOffsetMinutes === undefined ? BEIJING_OFFSET_MINUTES : Number(input.timezoneOffsetMinutes)
  if (offset !== BEIJING_OFFSET_MINUTES) return null
  return {
    peakWindows: windows,
    peakDays,
    timezoneOffsetMinutes: BEIJING_OFFSET_MINUTES,
    source: typeof input.source === 'string' && input.source.trim() !== ''
      ? input.source.trim().slice(0, 64)
      : String(source).slice(0, 64),
    updatedAt: Number.isFinite(Number(input.updatedAt)) ? Number(input.updatedAt) : null,
  }
}

function pad2(value) {
  return value < 10 ? `0${value}` : String(value)
}

/**
 * Split an instant into Beijing calendar fields.
 * @param {number} instantMs
 */
export function beijingParts(instantMs) {
  const shifted = new Date(instantMs + BEIJING_OFFSET_MS)
  const year = shifted.getUTCFullYear()
  const month = shifted.getUTCMonth() + 1
  const day = shifted.getUTCDate()
  const hour = shifted.getUTCHours()
  const minute = shifted.getUTCMinutes()
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: shifted.getUTCDay(),
    minuteOfDay: hour * 60 + minute,
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
    dayStartMs: Date.UTC(year, month - 1, day) - BEIJING_OFFSET_MS,
  }
}

/** @returns {string} holiday name, or '' when the date is not a holiday. */
export function holidayName(holidays, dateKey) {
  if (!holidays || typeof holidays !== 'object') return ''
  if (holidays instanceof Map) return holidays.get(dateKey) || ''
  return Object.prototype.hasOwnProperty.call(holidays, dateKey) ? String(holidays[dateKey] || '') : ''
}

export function isHoliday(holidays, dateKey) {
  if (!holidays || typeof holidays !== 'object') return false
  if (holidays instanceof Map) return holidays.has(dateKey)
  return Object.prototype.hasOwnProperty.call(holidays, dateKey)
}

/**
 * Whether the peak tariff applies at an instant.
 * Weekends and Chinese statutory holidays are off-peak all day.
 */
export function isPeakAt(instantMs, rules = defaultRules(), holidays = {}) {
  const parts = beijingParts(instantMs)
  if (!rules.peakDays.includes(parts.weekday)) return false
  if (isHoliday(holidays, parts.dateKey)) return false
  return rules.peakWindows.some(([start, end]) => parts.minuteOfDay >= start && parts.minuteOfDay < end)
}

/**
 * Find the next instant the tariff changes (within ~3 weeks).
 * @returns {number|null} epoch milliseconds, or null when no change exists.
 */
export function nextSwitchAt(instantMs, rules = defaultRules(), holidays = {}) {
  const current = isPeakAt(instantMs, rules, holidays)
  const { dayStartMs } = beijingParts(instantMs)
  const candidates = []
  for (let day = 0; day < 22; day += 1) {
    const base = dayStartMs + day * DAY_MS
    candidates.push(base)
    for (const [start, end] of rules.peakWindows) {
      candidates.push(base + start * 60_000, base + end * 60_000)
    }
  }
  candidates.sort((a, b) => a - b)
  for (const at of candidates) {
    if (at <= instantMs) continue
    if (isPeakAt(at, rules, holidays) !== current) return at
  }
  return null
}

/**
 * Compact period state for UI and tests.
 */
export function statusAt(instantMs, rules = defaultRules(), holidays = {}) {
  const parts = beijingParts(instantMs)
  const next = nextSwitchAt(instantMs, rules, holidays)
  return {
    period: isPeakAt(instantMs, rules, holidays) ? 'peak' : 'off-peak',
    nextSwitchAt: next,
    msUntilSwitch: next === null ? null : Math.max(0, next - instantMs),
    dateKey: parts.dateKey,
    holiday: holidayName(holidays, parts.dateKey),
    year: parts.year,
  }
}

/**
 * Beijing calendar range for "today" or "this month", in epoch seconds.
 * Both ranges end at the start of the next Beijing day, so today is included.
 * @param {number} instantMs
 * @param {'today'|'month'} kind
 */
export function beijingDateRange(instantMs, kind = 'today') {
  const parts = beijingParts(instantMs)
  const startMs = kind === 'month'
    ? Date.UTC(parts.year, parts.month - 1, 1) - BEIJING_OFFSET_MS
    : parts.dayStartMs
  const endMs = parts.dayStartMs + DAY_MS
  return {
    startMs,
    endMs,
    startSec: Math.floor(startMs / 1000),
    endSec: Math.floor(endMs / 1000),
    dateKey: parts.dateKey,
  }
}

/**
 * Published CNY price row for a model name, or null when unknown.
 * Unknown models deliberately return null so callers can mark a partial estimate.
 */
export function priceForModel(model) {
  const name = String(model ?? '').trim().toLowerCase().slice(0, 200)
  if (name === '') return null
  if (/(^|[-_/])pro($|[-_/])/.test(name) || name.includes('deepseek-v4-pro')) return PRICE_TABLE.pro
  if (name.includes('flash') || FLASH_ALIASES.has(name)) return PRICE_TABLE.flash
  return null
}

/**
 * Cost of one session usage sample. `usage.inputTokens` is uncached input;
 * cache writes are billed at the miss rate, cache reads at the hit rate.
 */
export function usageEventCost(usage, price, peak) {
  const tier = peak ? 1 : 0
  const read = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0)
  const miss = read(usage?.inputTokens) + read(usage?.cacheWriteTokens)
  return (
    miss * price.miss[tier]
    + read(usage?.cacheReadTokens) * price.hit[tier]
    + read(usage?.outputTokens) * price.out[tier]
  ) / 1_000_000
}

/** Cost of one Platform usage bucket (already split into hit/miss/output tokens). */
export function platformBucketCost(hit, miss, out, price, peak) {
  const tier = peak ? 1 : 0
  return (hit * price.hit[tier] + miss * price.miss[tier] + out * price.out[tier]) / 1_000_000
}

export function roundMoney(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  return Math.round(numeric * 1_000_000) / 1_000_000
}

/** Extract readable text from the Docusaurus pricing HTML. */
export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Best-effort sync of the peak windows from the official pricing page.
 * Returns normalized rules only when the page still states the known
 * Monday–Friday / holiday rule and at least one valid time range; otherwise
 * null lets the caller keep the previous good rules.
 */
export function parsePricingRulesFromHtml(html) {
  const text = stripHtml(html)
  // The page also says "高峰时段价格的一半" in the pricing table, so scan every
  // occurrence and keep the one whose sentence states the weekday rule and
  // contains actual time ranges.
  const pattern = /(\d{1,2})[:：](\d{2})\s*[-–—~至到]\s*(\d{1,2})[:：](\d{2})/g
  let searchFrom = 0
  while (searchFrom < text.length) {
    const marker = text.indexOf('为高峰时段', searchFrom)
    if (marker < 0) break
    searchFrom = marker + 1
    const segment = text.slice(Math.max(0, marker - 360), marker + 16)
    if (!/周一至周五/.test(segment)) continue
    if (!/法定节假日/.test(segment)) continue
    const ranges = []
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(segment)) !== null) {
      const start = Number(match[1]) * 60 + Number(match[2])
      const end = Number(match[3]) * 60 + Number(match[4])
      if (start >= 0 && end <= 1440 && start < end) ranges.push([start, end])
    }
    if (ranges.length === 0 || ranges.length > 4) continue
    const unique = []
    for (const range of ranges) {
      if (!unique.some((seen) => seen[0] === range[0] && seen[1] === range[1])) unique.push(range)
    }
    unique.sort((a, b) => a[0] - b[0])
    let overlap = false
    for (let index = 1; index < unique.length; index += 1) {
      if (unique[index][0] < unique[index - 1][1]) overlap = true
    }
    if (overlap) continue
    return normalizeRules({ peakWindows: unique, peakDays: DEFAULT_PEAK_DAYS }, 'official-page')
  }
  return null
}
