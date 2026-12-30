/**
 * Fold the official DeepSeek Platform usage response into account-wide token
 * counts and an estimated CNY amount. Pure; no I/O.
 *
 * The endpoint is `/api/v0/usage/by_api_key/amount` and returns hourly buckets
 * per model. Each bucket is priced at the tariff in force at the bucket's own
 * timestamp, so a day spanning peak and off-peak is charged correctly.
 */
import { isPeakAt, platformBucketCost, priceForModel, roundMoney } from './rules.js'

function tokenCount(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0
}

/**
 * @param {unknown} raw parsed JSON from the Platform usage endpoint.
 * @param {{rules: object, holidays: object, startSec?: number, endSec?: number}} options
 */
export function summarizePlatformUsage(raw, options = {}) {
  const failure = (code) => ({ ok: false, code })
  if (!raw || typeof raw !== 'object') return failure('USAGE_SHAPE')
  if (raw.code !== undefined && Number(raw.code) !== 0) {
    return failure(Number(raw.code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const envelopeData = raw.data && typeof raw.data === 'object' ? raw.data : null
  if (envelopeData && envelopeData.biz_code !== undefined && Number(envelopeData.biz_code) !== 0) {
    return failure(Number(envelopeData.biz_code) === 40003 ? 'SESSION_EXPIRED' : 'USAGE_BUSINESS_ERROR')
  }
  const biz = envelopeData && envelopeData.biz_data !== undefined
    ? envelopeData.biz_data
    : (raw.biz_data !== undefined ? raw.biz_data : raw)
  if (!biz || typeof biz !== 'object' || !Array.isArray(biz.series)) return failure('USAGE_SHAPE')
  if (biz.series.length > 128) return failure('USAGE_SHAPE')

  const { rules, holidays = {}, startSec, endSec } = options
  let amount = 0
  let cacheHitTokens = 0
  let cacheMissTokens = 0
  let outputTokens = 0
  let requests = 0
  let unknownTokens = 0
  const unknownModels = new Set()

  for (const series of biz.series) {
    if (!series || typeof series !== 'object') continue
    const rawModel = typeof series.model === 'string' && series.model !== '' ? series.model : 'unknown'
    const model = rawModel.slice(0, 120)
    const price = priceForModel(rawModel)
    if (!Array.isArray(series.buckets)) continue
    if (series.buckets.length > 5000) return failure('USAGE_SHAPE')
    for (const bucket of series.buckets) {
      if (!bucket || typeof bucket !== 'object') continue
      const time = Number(bucket.time)
      if (!Number.isFinite(time)) continue
      if (startSec !== undefined && time < Number(startSec)) continue
      if (endSec !== undefined && time >= Number(endSec)) continue
      const usage = bucket.usage && typeof bucket.usage === 'object' ? bucket.usage : {}
      const hit = tokenCount(usage.PROMPT_CACHE_HIT_TOKEN)
      const miss = tokenCount(usage.PROMPT_CACHE_MISS_TOKEN)
      const out = tokenCount(usage.RESPONSE_TOKEN)
      const req = tokenCount(usage.REQUEST)
      cacheHitTokens += hit
      cacheMissTokens += miss
      outputTokens += out
      requests += req
      if (price) {
        const peak = isPeakAt(time * 1000, rules, holidays)
        amount += platformBucketCost(hit, miss, out, price, peak)
      } else if (hit + miss + out > 0) {
        unknownTokens += hit + miss + out
        unknownModels.add(model)
      }
    }
  }

  if (![amount, cacheHitTokens, cacheMissTokens, outputTokens, requests, unknownTokens]
    .every((value) => Number.isFinite(value))) return failure('USAGE_SHAPE')

  return {
    ok: true,
    amount: roundMoney(amount),
    requests,
    tokens: cacheHitTokens + cacheMissTokens + outputTokens,
    cacheHitTokens,
    cacheMissTokens,
    outputTokens,
    partial: unknownTokens > 0,
    unknownModels: [...unknownModels],
  }
}
