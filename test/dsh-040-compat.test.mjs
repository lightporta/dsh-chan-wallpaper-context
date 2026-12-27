import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { hasActiveReasoning } from '../src/shared/telemetry.ts'
import { foldTelemetry, initTelemetryState, telemetryStateSchema, telemetryView, telemetryViewSchema } from '../src/host/fold.ts'

function parseSemver(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(v.trim())
  if (!m) throw new Error(`Invalid semver: ${v}`)
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.').map(p => (/^\d+$/.test(p) ? Number(p) : p)) : [],
  }
}

function cmpSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  if (a.patch !== b.patch) return a.patch - b.patch
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0
  if (a.prerelease.length === 0) return 1
  if (b.prerelease.length === 0) return -1
  const len = Math.max(a.prerelease.length, b.prerelease.length)
  for (let i = 0; i < len; i++) {
    if (i >= a.prerelease.length) return -1
    if (i >= b.prerelease.length) return 1
    const pa = a.prerelease[i]
    const pb = b.prerelease[i]
    if (pa === pb) continue
    if (typeof pa === 'number' && typeof pb === 'number') return pa - pb
    if (typeof pa === 'number') return -1
    if (typeof pb === 'number') return 1
    return String(pa).localeCompare(String(pb))
  }
  return 0
}

// Mirrors DSH plugin-compatibility.ts (`semver.satisfies(runtimeVersion, range, { includePrerelease: true })`)
function satisfiesGteUnion(versionStr, rangeStr) {
  const v = parseSemver(versionStr)
  return rangeStr.split('||').some(branch => {
    const trimmed = branch.trim()
    assert.ok(trimmed.startsWith('>='), `expected >= union branch, got: ${trimmed}`)
    const floor = parseSemver(trimmed.slice(2))
    return cmpSemver(v, floor) >= 0
  })
}

test('root bundle and embedded dsh-context declare dual compatibility across DSH 0.3.x and DSH 0.4.0+', async () => {
  const rootPkg = JSON.parse(await readFile('package.json', 'utf8'))
  const childPkg = JSON.parse(await readFile('packages/dsh-context/package.json', 'utf8'))

  assert.equal(childPkg.name, '@local/dsh-deepseek-context')
  assert.ok(childPkg.version.startsWith('0.101.0-'), `expected upgraded dsh-context 0.101.0, got ${childPkg.version}`)

  const mustAdmit = [
    '0.3.0-rc.4',
    '0.3.0-rc.5',
    '0.3.0',
    '0.3.2',
    '0.4.0-rc.1',
    '0.4.0-rc.2',
    '0.4.0',
    '0.4.1',
    '0.5.0',
  ]
  for (const runtime of mustAdmit) {
    assert.equal(satisfiesGteUnion(runtime, rootPkg.engines.dsh), true, `root engines.dsh rejected ${runtime}`)
    assert.equal(satisfiesGteUnion(runtime, childPkg.engines.dsh), true, `child engines.dsh rejected ${runtime}`)
  }
  assert.equal(satisfiesGteUnion('0.3.0-rc.3', rootPkg.engines.dsh), false)
  assert.equal(satisfiesGteUnion('0.1.9', childPkg.engines.dsh), false)
})

test('hasActiveReasoning detects live reasoning on both DSH 0.3.x legacy snapshots and DSH 0.4.0 ChatNodeStore', () => {
  assert.equal(hasActiveReasoning(null), false)
  assert.equal(hasActiveReasoning({}), false)

  // DSH 0.3.x shape
  assert.equal(hasActiveReasoning({
    legacy: { partial: { blocks: [{ kind: 'reasoning', text: 'thinking...' }] } },
  }), true)
  assert.equal(hasActiveReasoning({
    legacy: { partial: { blocks: [{ kind: 'text', text: 'hello' }] } },
  }), false)

  // DSH 0.4.0+ shape (`snapshot.legacy` removed, `snapshot.nodes` + `snapshot.order`)
  const nodeMap = new Map([
    ['u1', { kind: 'user', data: { seq: 1 } }],
    ['a1', { kind: 'assistant-step', data: { status: 'running', blocks: [{ kind: 'reasoning' }] } }],
  ])
  assert.equal(hasActiveReasoning({
    order: ['u1', 'a1'],
    nodes: { get: k => nodeMap.get(k), values: () => [...nodeMap.values()] },
  }), true)

  const settledMap = new Map([
    ['a1', { kind: 'assistant-step', data: { status: 'settled', blocks: [{ kind: 'reasoning' }, { kind: 'text' }] } }],
  ])
  assert.equal(hasActiveReasoning({
    order: ['a1'],
    nodes: { get: k => settledMap.get(k), values: () => [...settledMap.values()] },
  }), false)
})

test('foldTelemetry handles DSH 0.4.0 shadowedSeqs compaction claims and clamps extreme numeric inputs safely', () => {
  let state = initTelemetryState()
  state = foldTelemetry(state, {
    type: 'user/message',
    seq: 1,
    time: 100,
    surfaceOp: 'append',
    data: { message: { role: 'user', content: [{ type: 'text', text: 'a'.repeat(400) }] } },
  })
  state = foldTelemetry(state, {
    type: 'assistant/message',
    seq: 2,
    time: 200,
    surfaceOp: 'append',
    data: {
      turn: 1,
      step: 1,
      usage: { inputTokens: 1e15, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 20 },
      message: { role: 'assistant', content: [{ type: 'text', text: 'b'.repeat(400) }] },
    },
  })
  // DSH 0.4.0 compaction summary with shadowedSeqs array
  state = foldTelemetry(state, {
    type: 'compaction/summary',
    seq: 3,
    time: 300,
    data: { compactionId: 'c-040', shadowedSeqs: [1, 2], shadowedTokenCount: 200 },
  })
  assert.deepEqual(state.surfaceClaim, { start: 1, end: 2, tokens: 200 })
  assert.doesNotThrow(() => telemetryStateSchema.parse(state))
  assert.doesNotThrow(() => telemetryViewSchema.parse(telemetryView(state)))
})
