import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AUTO_AVATAR_THRESHOLD, WARM_THRESHOLD, ALERT_THRESHOLD,
  pressureState, resolveAvatar, displayPercent, compactTokens,
} from '../src/shared/telemetry.ts'
import { foldTelemetry, initTelemetryState, telemetryView } from '../src/host/fold.ts'
import { clearLive, getLiveSnapshot, publishLive, subscribeLive } from '../src/client/live.ts'
import { statusCaption } from '../src/client/captions.ts'
import { petMood } from '../src/client/pet-mood.ts'

test('pressure thresholds are unrounded and inclusive as specified', () => {
  assert.equal(pressureState(null), 'unknown')
  assert.equal(pressureState(0), 'calm')
  assert.equal(pressureState(59.999), 'calm')
  assert.equal(pressureState(60), 'warm')
  assert.equal(pressureState(85), 'warm')
  assert.equal(pressureState(85.0001), 'alert')
  assert.equal(pressureState(99), 'alert')
  assert.equal(pressureState(10, true), 'alert')
  assert.equal(pressureState(null, true), 'alert')
  assert.deepEqual([AUTO_AVATAR_THRESHOLD, WARM_THRESHOLD, ALERT_THRESHOLD], [40, 60, 85])
})

test('Auto uses Child below 40 and Girl at the boundary or during reasoning', () => {
  assert.equal(resolveAvatar('auto', null, false), 'child')
  assert.equal(resolveAvatar('auto', 0, false), 'child')
  assert.equal(resolveAvatar('auto', 39.999, false), 'child')
  assert.equal(resolveAvatar('auto', 40, false), 'girl')
  assert.equal(resolveAvatar('auto', 12, true), 'girl')
  assert.equal(resolveAvatar('auto', 39, true), 'girl')
  assert.equal(resolveAvatar('girl', 0, false), 'girl')
  assert.equal(resolveAvatar('child', 90, true), 'child')
})

test('presentation helpers keep unknown explicit and compact large counts', () => {
  assert.equal(displayPercent(null), '—')
  assert.equal(displayPercent(0), '0%')
  assert.equal(displayPercent(39.6), '40%')
  assert.equal(compactTokens(0), '0')
  assert.equal(compactTokens(999), '999')
  assert.equal(compactTokens(1000), '1k')
  assert.equal(compactTokens(12_345), '12k')
  assert.equal(compactTokens(128_000), '128k')
  assert.equal(compactTokens(1_000_000), '1M')
  assert.equal(compactTokens(1_250_000), '1.3M')
})

test('view pressure reacts to high load and to the compaction pulse', () => {
  const state = initTelemetryState()
  const request = [{ type: 'request/header', seq: 1, time: 1, data: { header: { config: { provider: 'deepseek', model: 'deepseek-chat' }, tools: [] }, reason: 'initial' } }, { type: 'request/context', seq: 2, time: 2, data: { provider: 'deepseek', model: 'deepseek-chat', contextWindow: 1000 } }]
  const usage = { type: 'assistant/message', seq: 3, time: 3, surfaceOp: 'append', data: { turn: 1, step: 1, usage: { inputTokens: 850, outputTokens: 2 }, stream: [], message: { role: 'assistant', content: [] } } }
  const loaded = foldTelemetry(foldTelemetry(state, request[0]), request[1])
  const settled = foldTelemetry(foldTelemetry(loaded, usage), { type: 'compaction/end', seq: 4, time: 4, data: { compactionId: 'none', turn: null } })
  assert.equal(telemetryView(settled).pressure, 'alert')
})

test('live avatar bridge takes the latest session and ignores a late unmount', () => {
  const a = Symbol('a'), b = Symbol('b')
  let calls = 0
  const off = subscribeLive(() => { calls += 1 })
  const calm = { sessionId: 'session-a', utilizationPct: 25, reasoning: false, cacheHitRate: 0.8, pressure: 'calm', compactPulse: false }
  publishLive(a, calm)
  assert.deepEqual(getLiveSnapshot(), calm)
  assert.equal(calls, 1)
  publishLive(a, calm)
  assert.equal(calls, 1)
  publishLive(b, { ...calm, sessionId: 'session-b', utilizationPct: 40, reasoning: true })
  assert.equal(calls, 2)
  clearLive(a)
  assert.equal(getLiveSnapshot().sessionId, 'session-b')
  assert.equal(getLiveSnapshot().reasoning, true)
  clearLive(b)
  assert.deepEqual(getLiveSnapshot(), {
    sessionId: null, utilizationPct: null, reasoning: false,
    cacheHitRate: null, pressure: 'unknown', compactPulse: false,
  })
  assert.equal(calls, 3)
  off()
  publishLive(a, { ...calm, utilizationPct: 10 })
  assert.equal(calls, 3)
  clearLive(a)
})

test('bilingual status captions react to real context states', () => {
  const t = key => key
  const fresh = { sessionId: null, utilizationPct: null, cacheHitRate: null, pressure: 'unknown', compactPulse: false }
  assert.equal(statusCaption(fresh, t), 'captionFresh')
  assert.equal(statusCaption({ ...fresh, sessionId: 'a', utilizationPct: 30, cacheHitRate: 0.95, pressure: 'calm' }, t), 'captionCacheHigh')
  assert.equal(statusCaption({ ...fresh, sessionId: 'a', utilizationPct: 65, cacheHitRate: 0.95, pressure: 'warm' }, t), 'captionPressureWarm')
  assert.equal(statusCaption({ ...fresh, sessionId: 'a', utilizationPct: 91, cacheHitRate: 0.95, pressure: 'alert' }, t), 'captionPressureHigh')
  assert.equal(statusCaption({ ...fresh, sessionId: 'a', utilizationPct: 30, cacheHitRate: 0.95, pressure: 'alert', compactPulse: true }, t), 'captionCompacted')
  assert.equal(statusCaption({ ...fresh, sessionId: 'a', utilizationPct: 30, cacheHitRate: 0.5, pressure: 'calm' }, t), 'captionCalm')
})

test('chibi companion prioritizes interaction and real agent states', () => {
  const base = { sessionId: null, utilizationPct: null, reasoning: false, cacheHitRate: null, pressure: 'unknown', compactPulse: false }
  assert.equal(petMood(base), 'fresh')
  assert.equal(petMood(base, true), 'pat')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 20, cacheHitRate: .95, pressure: 'calm' }), 'cache')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 20, reasoning: true, pressure: 'calm' }), 'thinking')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 70, pressure: 'warm' }), 'warm')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 90, pressure: 'alert', reasoning: true }), 'pressure')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 30, pressure: 'calm' }), 'calm')
  assert.equal(petMood({ ...base, sessionId: 's', utilizationPct: 30, pressure: 'alert', compactPulse: true, reasoning: true }), 'compact')
})
