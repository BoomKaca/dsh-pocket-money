/**
 * Per-turn conversation cost from committed session events. Pure; the Host
 * feeds parsed JSONL events and caches the result by file mtime/size.
 */
import { isPeakAt, priceForModel, roundMoney, usageEventCost } from './rules.js'

function usageOf(event) {
  const data = event?.data ?? {}
  if (event?.type === 'assistant/message' && data.usage !== undefined) {
    return { usage: data.usage, source: data.message?.source ?? null }
  }
  if (event?.type !== 'assistant/message' && event?.type !== 'assistant/attempt') return undefined
  const stream = Array.isArray(data.stream) ? data.stream : []
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const chunk = stream[index]?.chunk
    if (chunk?.type === 'usage' && chunk.usage !== undefined) {
      return { usage: chunk.usage, source: data.message?.source ?? null }
    }
    if (chunk?.usage !== undefined) return { usage: chunk.usage, source: data.message?.source ?? null }
  }
  return undefined
}

/**
 * Fold ordered session events into a total plus one row per turn.
 * @param {Array<object>} events committed session events in log order.
 * @param {{rules: object, holidays: object}} options
 */
export function analyzeSessionEvents(events, options = {}) {
  const { rules, holidays = {} } = options
  let headerModel = ''
  let provider = ''
  const samples = new Map()

  for (const event of events) {
    if (!event || typeof event !== 'object') continue
    if (event.type === 'request/header') {
      const config = event.data?.header?.config
      if (typeof config?.model === 'string' && config.model !== '') headerModel = config.model
      if (typeof config?.provider === 'string' && config.provider !== '') provider = config.provider
      continue
    }
    if (event.type === 'llm/retry-started') {
      const turn = Number(event.data?.turn ?? 0)
      const step = Number(event.data?.step ?? 0)
      samples.delete(`${turn}:${step}`)
      continue
    }
    const sample = usageOf(event)
    if (sample === undefined) continue
    const turn = Number(event.data?.turn ?? 0)
    const step = Number(event.data?.step ?? 0)
    const time = Number(event.time ?? Date.now())
    const source = sample.source && typeof sample.source === 'object' ? sample.source : null
    const rawModel = typeof source?.model === 'string' && source.model !== ''
      ? source.model
      : (headerModel || 'unknown')
    const model = rawModel.slice(0, 120)
    const sampleProvider = typeof source?.provider === 'string' && source.provider !== ''
      ? source.provider
      : provider
    const price = priceForModel(rawModel)
    const peak = isPeakAt(time, rules, holidays)
    const cost = price ? usageEventCost(sample.usage, price, peak) : 0
    const read = (value) => {
      const numeric = Number(value)
      return Number.isFinite(numeric) && numeric > 0 ? numeric : 0
    }
    samples.set(`${turn}:${step}`, {
      turn,
      step,
      time,
      model,
      provider: sampleProvider,
      priced: Boolean(price),
      peak,
      cost,
      inputTokens: read(sample.usage?.inputTokens) + read(sample.usage?.cacheWriteTokens),
      cacheWriteTokens: read(sample.usage?.cacheWriteTokens),
      cacheReadTokens: read(sample.usage?.cacheReadTokens),
      outputTokens: read(sample.usage?.outputTokens),
    })
  }

  const byTurn = new Map()
  let total = 0
  let totalTokens = 0
  const unknownModels = new Set()
  const ordered = [...samples.values()].sort((a, b) => a.time - b.time || a.turn - b.turn || a.step - b.step)
  for (const sample of ordered) {
    let row = byTurn.get(sample.turn)
    if (!row) {
      row = {
        turn: sample.turn,
        cost: 0,
        calls: 0,
        tokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        models: [],
        startedAt: sample.time,
        endedAt: sample.time,
        priced: true,
      }
      byTurn.set(sample.turn, row)
    }
    row.cost += sample.cost
    row.calls += 1
    row.tokens += sample.inputTokens + sample.cacheReadTokens + sample.outputTokens
    row.inputTokens += sample.inputTokens
    row.cacheReadTokens += sample.cacheReadTokens
    row.outputTokens += sample.outputTokens
    if (!row.models.includes(sample.model)) row.models.push(sample.model)
    if (sample.time < row.startedAt) row.startedAt = sample.time
    if (sample.time > row.endedAt) row.endedAt = sample.time
    if (!sample.priced) {
      row.priced = false
      unknownModels.add(sample.model)
    }
    total += sample.cost
    totalTokens += sample.inputTokens + sample.cacheReadTokens + sample.outputTokens
  }

  const rows = [...byTurn.values()]
    .sort((a, b) => a.turn - b.turn)
    .map((row) => ({
      ...row,
      cost: row.priced ? roundMoney(row.cost) : null,
      costEstimate: roundMoney(row.cost),
      tokens: Math.round(row.tokens),
      calls: row.calls,
    }))

  return {
    ok: true,
    currency: 'CNY',
    total: roundMoney(total),
    tokens: Math.round(totalTokens),
    calls: samples.size,
    turns: rows.length,
    rows,
    partial: unknownModels.size > 0,
    unknownModels: [...unknownModels],
  }
}
