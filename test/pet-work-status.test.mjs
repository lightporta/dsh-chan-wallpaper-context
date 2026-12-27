import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPetSessionTracker, toolBubbleForCall } from '../src/host/petWorkStatus.ts'

test('toolBubbleForCall extracts safe filenames, queries, and git/test shell commands without leaking secrets', () => {
  const read = toolBubbleForCall('client:view_file', JSON.stringify({ AbsolutePath: '/Users/demo/project/src/index.ts' }), 0)
  assert.ok(read)
  assert.match(read.zh, /index\.ts/)
  assert.match(read.en, /index\.ts/)
  assert.ok(!read.zh.includes('/Users/demo'))

  const edit = toolBubbleForCall('edit', { file_path: 'src/host/fold.ts' }, 1)
  assert.ok(edit)
  assert.match(edit.zh, /fold\.ts/)

  const gitPush = toolBubbleForCall('execute_bash', { command: 'git push origin main' }, 0)
  assert.ok(gitPush)
  assert.match(gitPush.zh, /执行命令：git push origin main/)
  assert.match(gitPush.en, /Working on command: git push origin main/)

  const npmTest = toolBubbleForCall('run_command', { CommandLine: 'npm test' }, 0)
  assert.ok(npmTest)
  assert.match(npmTest.zh, /执行命令：npm test/)
  assert.match(npmTest.en, /Working on command: npm test/)

  const secretCommand = toolBubbleForCall('bash', { command: 'curl -H "Authorization: Bearer sk-abc123456789" https://example.com' }, 0)
  assert.ok(secretCommand)
  assert.match(secretCommand.zh, /执行命令：curl /)
  assert.ok(!secretCommand.zh.includes('sk-abc'))
  assert.ok(!secretCommand.en.includes('sk-abc'))

  // Secret-bearing query strings are redacted back to safe generic copy
  const secretSearch = toolBubbleForCall('grep', { pattern: 'Authorization: Bearer sk-abc123456789' }, 0)
  assert.ok(secretSearch)
  assert.ok(!secretSearch.zh.includes('sk-abc'))
  assert.ok(!secretSearch.en.includes('sk-abc'))

  // Internal scheduling tools stay silent
  assert.equal(toolBubbleForCall('todo_write', { todos: [] }, 0), null)
  assert.equal(toolBubbleForCall('update_goal', { action: 'complete' }, 0), null)
})

test('PetSessionTracker maps DSH session lifecycle, todos, approvals, and subagent isolation cleanly', () => {
  const tracker = createPetSessionTracker()
  const main = { header: { id: 'sess-main' } }
  const sub = { header: { id: 'sess-sub', origin: { kind: 'subagent' } } }

  // Subagent chatter does not hijack the desktop pet
  assert.equal(tracker.consumeSessionEvent(sub, { type: 'turn/start', seq: 1 }, 1000), null)
  assert.equal(tracker.consumeSessionEvent(sub, { type: 'turn/end', seq: 2, data: { reason: { kind: 'completed' } } }, 1100), null)

  const thinking = tracker.consumeSessionEvent(main, { type: 'turn/start', seq: 1 }, 1200)
  assert.ok(thinking)
  assert.equal(thinking.phase, 'thinking')
  assert.equal(thinking.mood, 'thinking')

  const todo = tracker.consumeSessionEvent(main, {
    type: 'todo/write',
    seq: 2,
    data: { todos: [{ status: 'completed', content: 'Step 1' }, { status: 'in_progress', content: 'Polish desktop whale animations' }] },
  }, 1300)
  assert.ok(todo)
  assert.equal(todo.phase, 'working')
  assert.match(todo.textZh, /Polish desktop whale animations/)

  const tool = tracker.consumeSessionEvent(main, {
    type: 'tool/call',
    seq: 3,
    data: { name: 'str_replace_editor', arguments: JSON.stringify({ path: '/repo/desktop-pet/pet.js' }) },
  }, 1400)
  assert.ok(tool)
  assert.equal(tool.phase, 'working')
  assert.equal(tool.mood, 'working')
  assert.match(tool.textZh, /pet\.js/)

  const result = tracker.consumeSessionEvent(main, { type: 'tool/result', seq: 4 }, 1500)
  assert.ok(result)
  assert.equal(result.phase, 'result')
  assert.match(result.textZh, /Polish desktop whale animations/)

  const waiting = tracker.consumeSessionEvent(main, { type: 'approval/asked', seq: 5 }, 1600)
  assert.ok(waiting)
  assert.equal(waiting.phase, 'waiting')
  assert.equal(waiting.mood, 'surprised')

  const done = tracker.consumeSessionEvent(main, {
    type: 'turn/end',
    seq: 6,
    data: { reason: { kind: 'completed' } },
  }, 1700)
  assert.ok(done)
  assert.equal(done.phase, 'success')
  assert.equal(done.mood, 'happy')
})

test('PetSessionTracker announces warm/alert context diet thresholds, high KV cache hits, and compaction relief', () => {
  const tracker = createPetSessionTracker()
  const main = { header: { id: 'sess-diet' } }

  assert.equal(tracker.consumeSessionEvent(main, {
    type: 'request/context',
    seq: 1,
    data: { contextWindow: 100_000 },
  }, 1000), null)

  // 65% occupancy -> warm notice once
  const warm = tracker.consumeSessionEvent(main, {
    type: 'assistant/message',
    seq: 2,
    data: { usage: { inputTokens: 5_000, cacheReadTokens: 60_000, cacheWriteTokens: 0, outputTokens: 200 } },
  }, 1100)
  assert.ok(warm)
  assert.equal(warm.phase, 'context')
  assert.equal(warm.mood, 'thinking')
  assert.match(warm.textZh, /65%/)

  // Second sample still in warm band does not spam
  const quietWarm = tracker.consumeSessionEvent(main, {
    type: 'assistant/message',
    seq: 3,
    data: { usage: { inputTokens: 2_000, cacheReadTokens: 68_000, cacheWriteTokens: 0, outputTokens: 200 } },
  }, 1200)
  assert.equal(quietWarm, null)

  // Third sample with >= 92% cumulative cache hit announces KV cache savings!
  const cacheCheer = tracker.consumeSessionEvent(main, {
    type: 'assistant/message',
    seq: 4,
    data: { usage: { inputTokens: 1_000, cacheReadTokens: 70_000, cacheWriteTokens: 0, outputTokens: 200 } },
  }, 1300)
  assert.ok(cacheCheer)
  assert.equal(cacheCheer.phase, 'context')
  assert.equal(cacheCheer.mood, 'happy')
  assert.match(cacheCheer.textZh, /缓存命中率/)

  // > 85% occupancy -> hungry stuffed alert
  const stuffed = tracker.consumeSessionEvent(main, {
    type: 'assistant/message',
    seq: 5,
    data: { usage: { inputTokens: 6_000, cacheReadTokens: 84_000, cacheWriteTokens: 0, outputTokens: 200 } },
  }, 1400)
  assert.ok(stuffed)
  assert.equal(stuffed.phase, 'context')
  assert.equal(stuffed.mood, 'hungry')
  assert.match(stuffed.textZh, /90%/)

  // Compaction relief resets band and celebrates
  const compacted = tracker.consumeSessionEvent(main, {
    type: 'compaction/end',
    seq: 6,
    data: { compactionId: 'c1' },
  }, 1500)
  assert.ok(compacted)
  assert.equal(compacted.phase, 'context')
  assert.equal(compacted.mood, 'happy')
  assert.match(compacted.textZh, /压缩/)

  // Cancelled / interrupted turn releases the working laptop pose cleanly
  const working = tracker.consumeSessionEvent(main, {
    type: 'tool/call',
    seq: 7,
    data: { name: 'bash', arguments: JSON.stringify({ command: 'npm test' }) },
  }, 1600)
  assert.ok(working)
  assert.equal(working.phase, 'working')
  assert.match(working.textEn, /npm test/)

  const cancelled = tracker.consumeSessionEvent(main, {
    type: 'turn/end',
    seq: 8,
    data: { reason: { kind: 'cancelled' } },
  }, 1700)
  assert.ok(cancelled)
  assert.equal(cancelled.mood, 'calm')
})
