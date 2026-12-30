import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultRules } from '../lib/rules.js'
import { summarizePlatformUsage } from '../lib/usage.js'

const rules = defaultRules()
const holidays = {}
const atPeak = Date.UTC(2026, 11, 29, 2, 0) / 1000 // 10:00 Beijing Tuesday
const atOffPeak = Date.UTC(2026, 11, 29, 5, 0) / 1000 // 13:00 Beijing Tuesday

function payload(time) {
  return {
    code: 0,
    data: {
      biz_code: 0,
      biz_data: {
        series: [{
          model: 'deepseek-flash',
          buckets: [{
            time,
            usage: {
              PROMPT_CACHE_HIT_TOKEN: 1_000_000,
              PROMPT_CACHE_MISS_TOKEN: 500_000,
              RESPONSE_TOKEN: 200_000,
              REQUEST: 3,
            },
          }],
        }],
      },
    },
  }
}

test('summarizes official buckets at the bucket tariff', () => {
  const peak = summarizePlatformUsage(payload(atPeak), { rules, holidays, startSec: atPeak - 10, endSec: atPeak + 10 })
  assert.equal(peak.ok, true)
  // hit 1M*0.04 + miss 0.5M*2 + out 0.2M*8 = 0.04 + 1 + 1.6
  assert.ok(Math.abs(peak.amount - 2.64) < 1e-9)
  assert.equal(peak.requests, 3)
  const off = summarizePlatformUsage(payload(atOffPeak), { rules, holidays, startSec: atOffPeak - 10, endSec: atOffPeak + 10 })
  // hit 1M*0.02 + miss 0.5M*1 + out 0.2M*4 = 0.02 + 0.5 + 0.8
  assert.ok(Math.abs(off.amount - 1.32) < 1e-9)
})

test('filters buckets outside the requested window and reports unknown models', () => {
  const raw = {
    data: {
      biz_data: {
        series: [
          { model: 'deepseek-flash', buckets: [{ time: atOffPeak, usage: { PROMPT_CACHE_HIT_TOKEN: 1, RESPONSE_TOKEN: 1 } }] },
          { model: 'mystery-model', buckets: [{ time: atOffPeak, usage: { PROMPT_CACHE_HIT_TOKEN: 100, RESPONSE_TOKEN: 50 } }] },
        ],
      },
    },
  }
  const result = summarizePlatformUsage(raw, { rules, holidays, startSec: atOffPeak - 5, endSec: atOffPeak + 5 })
  assert.equal(result.ok, true)
  assert.equal(result.partial, true)
  assert.deepEqual(result.unknownModels, ['mystery-model'])
  const outside = summarizePlatformUsage(raw, { rules, holidays, startSec: atOffPeak + 10, endSec: atOffPeak + 20 })
  assert.equal(outside.amount, 0)
  assert.equal(outside.partial, false)
})

test('business and session errors are passed through as codes', () => {
  assert.equal(summarizePlatformUsage({ code: 40003 }, { rules, holidays }).code, 'SESSION_EXPIRED')
  assert.equal(summarizePlatformUsage({ data: { biz_code: 1 } }, { rules, holidays }).code, 'USAGE_BUSINESS_ERROR')
  assert.equal(summarizePlatformUsage(null, { rules, holidays }).code, 'USAGE_SHAPE')
})

test('oversized usage envelopes fail closed instead of consuming unbounded work', () => {
  const manySeries = {
    data: { biz_data: { series: Array.from({ length: 129 }, () => ({ model: 'deepseek-flash', buckets: [] })) } },
  }
  assert.equal(summarizePlatformUsage(manySeries, { rules, holidays }).code, 'USAGE_SHAPE')
  const manyBuckets = {
    data: { biz_data: { series: [{ model: 'deepseek-flash', buckets: Array.from({ length: 5001 }, () => ({ time: atPeak, usage: {} })) }] } },
  }
  assert.equal(summarizePlatformUsage(manyBuckets, { rules, holidays }).code, 'USAGE_SHAPE')
})
