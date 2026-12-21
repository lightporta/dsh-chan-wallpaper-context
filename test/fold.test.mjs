import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MAX_CONTEXT_EVENTS, MAX_SURFACE_NODES, STATE_VERSION,
  foldTelemetry, initTelemetryState, telemetryStateSchema, telemetryView, telemetryViewSchema,
} from '../src/host/fold.ts'
import { telemetryProjectionDefinition } from '../src/host/projection.ts'
import { estimateCost } from '../src/host/pricing.ts'

let seq = 0
const base = (type, data, extra = {}) => ({ type, seq: ++seq, time: 1_700_000_000_000 + seq * 1000, data, ...extra })
const user = (text, extra = {}) => base('user/message', { message: { role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } } }, { surfaceOp: 'append', ...extra })
const system = (text) => base('system/message', { turn: 0, step: 0, message: { role: 'system', content: [{ type: 'text', text }], source: { kind: 'system-prompt' } } }, { surfaceOp: 'append' })
const toolResult = (text, seqNumber) => base('tool/result', { turn: 1, step: 1, message: { role: 'tool', content: [{ type: 'text', text }], source: { kind: 'tool' } } }, { surfaceOp: 'append', ...(seqNumber ? { seq: seqNumber } : {}) })
const assistant = (parts, usage, extra = {}) => base('assistant/message', {
  turn: 1, step: 1, usage, stream: [],
  message: { role: 'assistant', content: parts, source: { kind: 'model', provider: 'deepseek', model: 'deepseek-chat' } },
}, { surfaceOp: 'append', ...extra })
const request = (provider = 'deepseek', model = 'deepseek-chat', contextWindow = 1000) => [
  base('request/header', { header: { config: { provider, model }, tools: [] }, reason: 'initial' }),
  base('request/context', { provider, model, contextWindow }),
]
const run = (events, initial = initTelemetryState()) => events.reduce(foldTelemetry, initial)

test('empty session has explicit unknowns, zero turns, and valid schemas', () => {
  const state = initTelemetryState()
  assert.equal(state.stateVersion, STATE_VERSION)
  const view = telemetryProjectionDefinition.wire.view(state)
  assert.equal(view.usedTokens, null)
  assert.equal(view.contextLimit, null)
  assert.equal(view.utilizationPct, null)
  assert.equal(view.cacheHitRate, null)
  assert.equal(view.turnCount, 0)
  assert.equal(view.estimatedCost, null)
  assert.equal(view.pressure, 'unknown')
  assert.deepEqual(view.categories, {
    system: 0, tools: 0, user: 0, assistantReasoning: 0, assistantAnswer: 0, toolResults: 0, freeHeadroom: null,
  })
  assert.doesNotThrow(() => telemetryStateSchema.parse(state))
  assert.doesNotThrow(() => telemetryViewSchema.parse(view))
  assert.throws(() => telemetryStateSchema.parse({ stateVersion: 1 }))
  assert.throws(() => telemetryViewSchema.parse({ key: 'wrong' }))
})

test('surface categories separate reasoning, answers, tool calls, tools, user and results', () => {
  const events = [
    ...request(),
    base('request/header', { header: { config: { provider: 'deepseek', model: 'deepseek-chat' }, tools: [{ name: 'read', description: 'Read a file', parameters: { type: 'object' } }] }, reason: 'change' }),
    system('abcd'),
    base('developer/message', { turn: 0, step: 0, message: { role: 'developer', content: [{ type: 'text', text: '12345678' }], source: { kind: 'tool-registry' } } }, { surfaceOp: 'append' }),
    user('12345678'),
    assistant([{ type: 'reasoning', text: '12345678' }, { type: 'text', text: 'abcd' }, { type: 'tool-call', id: 'x', name: 'read', arguments: '{}' }], { inputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 10 }),
    toolResult('abcd'),
  ]
  const state = run(events)
  const view = telemetryProjectionDefinition.wire.view(state)
  // system: 5; developer: blocks(4+2) + 4 = 10; user: 6 + 4 = 10.
  assert.equal(view.categories.system, 15)
  assert.equal(view.categories.user, 10)
  // reasoning: 2 + 4; answer includes role framing 4 + text 5 + tool call 6.
  assert.equal(view.categories.assistantReasoning, 6)
  assert.equal(view.categories.assistantAnswer, 15)
  assert.equal(view.categories.toolResults, 9)
  // JSON of the single tool schema is 100ish chars; it is reported independently of surface.
  assert.ok(view.categories.tools > 0)
  assert.equal(view.categories.freeHeadroom, 1000 - view.usedTokens)
  assert.ok(view.coverage.categories === 'estimated')
  assert.equal(view.turnCount, 0)
  assert.equal(view.costCurrency, 'USD')
  assert.ok(view.estimatedCost > 0)
})

test('provider pressure anchors projected occupancy and uses cache-weighted hit rate', () => {
  const events = [
    ...request('deepseek', 'deepseek-reasoner', 1000),
    user('12345678'),
    assistant([{ type: 'reasoning', text: 'abcd' }, { type: 'text', text: 'abcd' }], {
      inputTokens: 100, cacheReadTokens: 50, cacheWriteTokens: 10, outputTokens: 20, reasoningTokens: 12,
    }),
  ]
  const state = run(events)
  const view = telemetryProjectionDefinition.wire.view(state)
  assert.equal(state.pressureTokens, 160)
  assert.equal(view.usedTokens, 174) // 160 prompt + 14 surface delta since the sample
  assert.equal(view.utilizationPct, 17.4)
  assert.equal(view.cacheHitRate, 50 / 160)
  assert.equal(view.categories.assistantReasoning, 5) // reasoning block 1+4, no double-counting output
  assert.equal(view.categories.assistantAnswer, 4 + 5)
  assert.equal(view.categories.freeHeadroom, 826)
  assert.equal(view.coverage.occupancy, 'mixed')
  assert.equal(view.coverage.cache, 'complete')
})

test('missing cache fields stay partial and missing limits remain unknown', () => {
  const a = assistant([{ type: 'text', text: 'abcd' }], { inputTokens: 20, outputTokens: 2 })
  const state = run([...request('deepseek', 'deepseek-chat', undefined), a, base('request/context', { provider: 'deepseek', model: 'deepseek-chat' })])
  const view = telemetryView(state)
  assert.equal(view.contextLimit, null)
  assert.equal(view.utilizationPct, null)
  assert.equal(view.pressure, 'unknown')
  assert.equal(view.cacheHitRate, 0)
  assert.equal(view.coverage.cache, 'partial')
  assert.equal(view.categories.freeHeadroom, null)
})

test('same-step usage replaces, a retry adds, and stream usage is the fallback', () => {
  const sample = (usage, extra = {}) => base('assistant/message', {
    turn: 1, step: 1, usage,
    message: { role: 'assistant', content: [{ type: 'text', text: 'x' }] },
    stream: [{ type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 80, outputTokens: 7, cacheReadTokens: 10, cacheWriteTokens: 0 } } }],
  }, { surfaceOp: 'append', ...extra })
  const first = run([...request(), sample({ inputTokens: 100, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 })])
  const replaced = foldTelemetry(first, sample({ inputTokens: 120, outputTokens: 6, cacheReadTokens: 20, cacheWriteTokens: 4 }))
  assert.equal(replaced.usage.inputTokens, 120)
  assert.equal(replaced.usage.outputTokens, 6)
  assert.equal(replaced.usage.samples, 1)
  const retried = foldTelemetry(replaced, base('llm/retry-started', { turn: 1, step: 1 }))
  const settled = foldTelemetry(retried, base('assistant/attempt', {
    turn: 1, step: 1, stream: [{ type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 80, outputTokens: 7, cacheReadTokens: 10, cacheWriteTokens: 0 } } }],
  }))
  assert.equal(settled.usage.inputTokens, 200)
  assert.equal(settled.usage.cacheReadTokens, 30)
  assert.equal(settled.usage.outputTokens, 13)
  assert.equal(settled.usage.samples, 2)
  assert.equal(telemetryView(settled).cacheHitRate, 30 / 234)
  // Unrelated retry does not clear the latest replacement slot.
  assert.equal(foldTelemetry(settled, base('llm/retry-started', { turn: 9, step: 9 })), settled)
})

test('surface replace, compaction end and pulse follow actual deltas', () => {
  const firstUser = user('abcdefghijkl')
  const events = [
    ...request(),
    firstUser,
    assistant([{ type: 'text', text: 'done' }], { inputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 4 }),
    base('compaction/summary', {
      compactionId: 'c1', shadowedRange: { start: firstUser.seq, end: firstUser.seq }, shadowedSeqs: [firstUser.seq],
      shadowedTokenCount: 11, summary: [], provider: 'deepseek', model: 'deepseek-chat',
    }),
  ]
  const beforeEnd = run(events)
  assert.equal(beforeEnd.pendingCompact?.id, 'c1')
  assert.equal(beforeEnd.events.length, 0)
  const replacement = base('user/message', { message: { role: 'user', content: [{ type: 'text', text: 'sum' }], source: { kind: 'compact-checkpoint', compactionId: 'c1' } } }, {
    surfaceOp: { op: 'replace', startSeq: firstUser.seq, endSeq: firstUser.seq },
  })
  const withReplace = foldTelemetry(beforeEnd, replacement)
  assert.equal(withReplace.pressureTokens, 10)
  assert.ok(withReplace.pendingCompact?.delta < 0)
  assert.ok(!withReplace.nodes.some(node => node.seq === firstUser.seq))
  const ended = foldTelemetry(withReplace, base('compaction/end', { compactionId: 'c1', turn: null }))
  assert.equal(ended.pendingCompact, null)
  assert.equal(ended.lastCompactAt, ended.lastCompactAt)
  assert.equal(ended.events.at(-1).kind, 'compact')
  assert.equal(ended.events.at(-1).tokenDelta, withReplace.pendingCompact?.delta ?? ended.events.at(-1).tokenDelta)
  assert.ok(ended.events.at(-1).tokenDelta < 0)
  assert.equal(telemetryView(ended).pressure, 'alert')
  assert.equal(ended.compactPulse, true)
  const afterNextUsage = foldTelemetry(ended, assistant([{ type: 'text', text: 'x' }], { inputTokens: 5, outputTokens: 2 }))
  assert.equal(afterNextUsage.compactPulse, false)
  assert.ok(['calm', 'warm', 'alert'].includes(telemetryView(afterNextUsage).pressure))
})

test('failed compaction is not logged and prune delta is attached to its claim', () => {
  const oldTool = base('tool/result', { turn: 1, step: 1, message: { role: 'tool', content: [{ type: 'text', text: '12345678' }] } }, { surfaceOp: 'append' })
  const failure = run([
    oldTool,
    base('compaction/summary', { compactionId: 'bad', shadowedRange: { start: oldTool.seq, end: oldTool.seq }, shadowedTokenCount: 9 }),
    base('compaction/end', { compactionId: 'bad', error: 'boom' }),
  ])
  assert.equal(failure.events.length, 0)
  assert.equal(failure.lastCompactAt, null)
  const pruned = run([
    oldTool,
    base('compaction/prune', { shadowedRange: { start: oldTool.seq, end: oldTool.seq }, shadowedSeqs: [oldTool.seq], shadowedTokenCount: 10 }),
    base('tool/result', { turn: 1, step: 1, message: { role: 'tool', content: [{ type: 'text', text: 'x' }] } }, { surfaceOp: { op: 'replace', startSeq: oldTool.seq, endSeq: oldTool.seq } }),
  ])
  assert.equal(pruned.events.length, 1)
  assert.equal(pruned.events[0].kind, 'prune')
  assert.equal(pruned.events[0].tokenDelta, 9 - 10)
})

test('inject is derived only from explicit committed producers; switch ignores effort', () => {
  const injected = base('user/message', { source: { kind: 'agent-instructions', form: 'instructions' }, message: { role: 'user', content: [{ type: 'text', text: 'abcd' }] } }, { surfaceOp: 'append' })
  const state = run([...request(), user('abcd'), injected, base('agent/inbox/spliced', { inserted: [], start: 0 }), base('user/message', { message: { role: 'user', content: [] }, source: { kind: 'compact-checkpoint' } }, { surfaceOp: 'append' })])
  assert.deepEqual(state.events.map(e => e.kind), ['inject'])
  assert.ok(state.events[0].tokenDelta > 0)
  const switched = foldTelemetry(state, base('request/header', { header: { config: { provider: 'deepseek', model: 'deepseek-chat', reasoningEffort: 'high' }, tools: [] }, reason: 'change' }))
  assert.equal(switched.events.length, 1)
  const changed = foldTelemetry(switched, base('request/header', { header: { config: { provider: 'other', model: 'model-b' }, tools: [] }, reason: 'change' }))
  assert.equal(changed.events.at(-1).kind, 'switch')
  assert.equal(changed.events.at(-1).tokenDelta, null)
  assert.match(changed.events.at(-1).detail, /deepseek\/deepseek-chat → other\/model-b/)
})

test('turn count follows completed steps and sliding windows stay bounded', () => {
  const state = run([
    base('step/end', { turn: 1, step: 1 }), base('step/end', { turn: 1, step: 2 }), base('step/end', { turn: 2, step: 1 }),
  ])
  assert.equal(state.turnCount, 2)
  assert.equal(foldTelemetry(state, base('step/end', { turn: 2, step: 2 })), state)
  let many = initTelemetryState()
  for (let i = 0; i < 600; i++) many = foldTelemetry(many, user('abcd'))
  assert.equal(many.nodes.length, MAX_SURFACE_NODES)
  assert.equal(many.surfacePartial, true)
  assert.equal(telemetryView(many).coverage.categories, 'partial')
  assert.ok(many.surfaceTokens > 512 * 8)
  for (let i = 0; i < 200; i++) {
    many = foldTelemetry(many, base('user/message', { turn: i, source: { kind: 'agent-instructions', form: 'instructions' }, message: { role: 'user', content: [] } }, { surfaceOp: 'append' }))
  }
  assert.ok(many.events.length <= MAX_CONTEXT_EVENTS)
  assert.ok(new Set(many.events.map(e => e.turn).filter(t => t !== null)).size <= 64)
  assert.doesNotThrow(() => telemetryStateSchema.parse(many))
})

test('cost estimator prices known routes and refuses unknown routes', () => {
  const buckets = { inputTokens: 1_000_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000, outputTokens: 1_000_000 }
  assert.equal(estimateCost({ provider: 'deepseek', model: 'deepseek-chat' }, buckets), 1.71)
  assert.equal(estimateCost({ provider: 'deepseek', model: 'deepseek-reasoner' }, buckets), 3.43)
  assert.equal(estimateCost({ provider: 'other', model: 'deepseek-chat' }, buckets), null)
  assert.equal(estimateCost({ provider: 'deepseek', model: 'unknown' }, buckets), null)
})
