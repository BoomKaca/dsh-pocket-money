import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultRules } from '../lib/rules.js'
import { analyzeSessionEvents } from '../lib/session-cost.js'

const rules = defaultRules()
const holidays = {}

function message(turn, step, time, model, usage) {
  return {
    type: 'assistant/message',
    time,
    data: {
      turn,
      step,
      message: { role: 'assistant', source: { kind: 'model', provider: 'deepseek-account', model } },
      usage,
    },
  }
}

test('prices each settlement at its own peak/off-peak instant', () => {
  const events = [
    { type: 'request/header', time: 1, data: { header: { config: { provider: 'deepseek-account', model: 'deepseek-flash' } } } },
    // 10:00 Beijing Tuesday: peak, miss 2/M + output 8/M
    message(1, 1, Date.UTC(2026, 11, 29, 2, 0), 'deepseek-flash', { inputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 100_000 }),
    // 13:00 Beijing Tuesday: off-peak, miss 1/M + output 4/M
    message(1, 2, Date.UTC(2026, 11, 29, 5, 0), 'deepseek-flash', { inputTokens: 500_000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 50_000 }),
  ]
  const result = analyzeSessionEvents(events, { rules, holidays })
  assert.equal(result.ok, true)
  assert.equal(result.turns, 1)
  assert.equal(result.calls, 2)
  assert.equal(result.rows.length, 1)
  assert.ok(Math.abs(result.total - 3.5) < 1e-9)
  assert.ok(Math.abs(result.rows[0].cost - 3.5) < 1e-9)
})

test('groups turns, sums cache buckets and marks unpriced models', () => {
  const events = [
    message(1, 1, Date.UTC(2026, 11, 29, 5, 0), 'deepseek-flash', { inputTokens: 100_000, cacheReadTokens: 400_000, cacheWriteTokens: 100_000, outputTokens: 50_000 }),
    message(2, 1, Date.UTC(2026, 11, 29, 5, 1), 'some-unknown-model', { inputTokens: 123, outputTokens: 45 }),
  ]
  const result = analyzeSessionEvents(events, { rules, holidays })
  assert.equal(result.turns, 2)
  assert.equal(result.partial, true)
  assert.deepEqual(result.unknownModels, ['some-unknown-model'])
  // turn 1 off-peak: miss (100k+100k)*1/M + hit 400k*0.02/M + out 50k*4/M
  assert.ok(Math.abs(result.rows[0].cost - (0.2 + 0.008 + 0.2)) < 1e-9)
  assert.equal(result.rows[1].priced, false)
  assert.equal(result.rows[1].cost, null)
})

test('a retry sample for the same turn/step replaces the earlier sample', () => {
  const events = [
    message(1, 1, Date.UTC(2026, 11, 29, 5, 0), 'deepseek-flash', { inputTokens: 1_000_000, outputTokens: 0 }),
    { type: 'llm/retry-started', data: { turn: 1, step: 1 } },
    message(1, 1, Date.UTC(2026, 11, 29, 5, 0), 'deepseek-flash', { inputTokens: 250_000, outputTokens: 0 }),
  ]
  const result = analyzeSessionEvents(events, { rules, holidays })
  assert.equal(result.calls, 1)
  assert.ok(Math.abs(result.total - 0.25) < 1e-9)
})
