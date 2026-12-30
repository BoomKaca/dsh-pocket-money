import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultRules, isPeakAt, nextSwitchAt, beijingParts, beijingDateRange,
  normalizeRules, parsePricingRulesFromHtml, priceForModel, usageEventCost,
} from '../lib/rules.js'

const rules = defaultRules()
const holidays = {
  '2026-01-01': '元旦',
  '2026-10-01': '国庆节',
}

test('peak windows follow Beijing weekdays and exclude holidays', () => {
  // 2026-12-29 is a Tuesday: 10:00 Beijing is peak, 13:00 is off-peak.
  assert.equal(isPeakAt(Date.UTC(2026, 11, 29, 2, 0), rules, holidays), true)
  assert.equal(isPeakAt(Date.UTC(2026, 11, 29, 5, 0), rules, holidays), false)
  // Saturday 10:00 Beijing is off-peak.
  assert.equal(isPeakAt(Date.UTC(2026, 11, 26, 2, 0), rules, holidays), false)
  // Holiday Thursday 10:00 Beijing is off-peak.
  assert.equal(isPeakAt(Date.UTC(2026, 9, 1, 2, 0), rules, holidays), false)
})

test('next switch finds lunch, evening and weekend boundaries', () => {
  const lunch = Date.UTC(2026, 11, 29, 3, 30) // 11:30 Beijing
  assert.equal(nextSwitchAt(lunch, rules, holidays), Date.UTC(2026, 11, 29, 4, 0))
  const afternoon = Date.UTC(2026, 11, 29, 8, 0) // 16:00 Beijing
  assert.equal(nextSwitchAt(afternoon, rules, holidays), Date.UTC(2026, 11, 29, 10, 0))
  const fridayEvening = Date.UTC(2026, 11, 25, 10, 0) // Friday 18:00 Beijing
  assert.equal(nextSwitchAt(fridayEvening, rules, holidays), Date.UTC(2026, 11, 28, 1, 0)) // Monday 09:00
})

test('beijing parts and date ranges use UTC+8', () => {
  const parts = beijingParts(Date.UTC(2026, 11, 29, 16, 30))
  assert.equal(parts.dateKey, '2026-12-30')
  assert.equal(parts.hour, 0)
  const today = beijingDateRange(Date.UTC(2026, 11, 29, 5, 0), 'today')
  assert.equal(today.startMs, Date.UTC(2026, 11, 28, 16, 0))
  assert.equal(today.endMs, Date.UTC(2026, 11, 29, 16, 0))
  const month = beijingDateRange(Date.UTC(2026, 11, 29, 5, 0), 'month')
  assert.equal(month.startMs, Date.UTC(2026, 10, 30, 16, 0))
})

test('price table picks flash/pro and unknown models return null', () => {
  assert.equal(priceForModel('deepseek-flash'), priceForModel('deepseek-chat'))
  assert.equal(priceForModel('deepseek-v4-pro'), priceForModel('deepseek-v4-pro'))
  assert.notEqual(priceForModel('deepseek-flash'), priceForModel('deepseek-v4-pro'))
  assert.equal(priceForModel('some-unknown-model'), null)
  const peak = usageEventCost({ inputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }, priceForModel('deepseek-flash'), true)
  assert.equal(peak, 2)
})

test('official page sync extracts only the sentence with the weekday rule', () => {
  const html = '<p>空闲时段价格为高峰时段价格的一半。</p><p>北京时间周一至周五（不含中国法定节假日）9:00 - 12:00、14:00 - 18:00 为高峰时段；其余时段，包括周末及中国法定节假日全天均为空闲时段。</p>'
  const parsed = parsePricingRulesFromHtml(html)
  assert.ok(parsed)
  assert.deepEqual(parsed.peakWindows, [[540, 720], [840, 1080]])
  assert.equal(parsed.source, 'official-page')
  const changed = parsePricingRulesFromHtml('<p>北京时间周一至周五（不含中国法定节假日）9:30 - 11:30、14:00 - 17:00 为高峰时段。</p>')
  assert.deepEqual(changed.peakWindows, [[570, 690], [840, 1020]])
  assert.equal(parsePricingRulesFromHtml('<p>nothing here</p>'), null)
})

test('normalizeRules rejects malformed and overlapping rules', () => {
  assert.ok(normalizeRules({ peakWindows: [[540, 720]] }))
  assert.equal(normalizeRules({ peakWindows: [[720, 540]] }), null)
  assert.equal(normalizeRules({ peakWindows: [[540, 720], [700, 800]] }), null)
  assert.equal(normalizeRules({ peakWindows: [[540, 720]], timezoneOffsetMinutes: 0 }), null)
  assert.equal(normalizeRules(null), null)
})

test('normalizeRules bounds array and label sizes from remote data', () => {
  assert.equal(normalizeRules({ peakWindows: [[540, 720]], peakDays: Array.from({ length: 15 }, () => 1) }), null)
  const normalized = normalizeRules({ peakWindows: [[540, 720]], source: 'x'.repeat(200) }, 'official-page')
  assert.equal(normalized.source.length, 64)
  assert.equal(normalized.source, 'x'.repeat(64))
  assert.equal(priceForModel('some-' + 'x'.repeat(500) + '-flash'), null)
})
