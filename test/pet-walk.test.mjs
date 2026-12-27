import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test } from 'node:test'

function readPngSize(buf) {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'expected valid PNG header')
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  }
}

test('desktop pet ships a natural four-frame walking cycle wired into both native and Electron roaming', async () => {
  const js = await readFile('desktop-pet/pet.js', 'utf8')
  const html = await readFile('desktop-pet/index.html', 'utf8')
  const css = await readFile('desktop-pet/pet.css', 'utf8')
  const native = await readFile('desktop-pet/main.m', 'utf8')
  const electron = await readFile('desktop-pet/electron-main.cjs', 'utf8')

  const buffers = []
  for (let i = 1; i <= 4; i++) {
    const frame = `assets/states/walk_${String(i).padStart(2, '0')}.png`
    assert.ok(js.includes(frame), `missing sprite reference ${frame}`)
    const info = await stat(`desktop-pet/${frame}`)
    assert.ok(info.size > 100000, `walk frame too small: ${frame}`)
    const buf = await readFile(`desktop-pet/${frame}`)
    const dims = readPngSize(buf)
    assert.deepEqual(dims, { width: 512, height: 760 }, `walk frame ${frame} must share unified 760px height`)
    buffers.push(buf)
  }
  // All four frames must be distinct stepping poses
  assert.notEqual(buffers[0].compare(buffers[1]), 0)
  assert.notEqual(buffers[1].compare(buffers[2]), 0)
  assert.notEqual(buffers[2].compare(buffers[3]), 0)

  assert.match(js, /setView\('walk'\)/)
  assert.match(js, /SPRITES\.walk\.frames/)
  assert.ok(html.includes('id="walk"'))
  assert.ok(html.includes('id="dust"'))
  assert.ok(css.includes('#pet[data-view="walk"] #walk'))
  assert.ok(css.includes('@keyframes dsc-dust'))
  assert.ok(native.includes('roamStep'))
  assert.ok(electron.includes("type === 'roamStep'"))
})

test('desktop pet default calm state uses a unified 569x760 multi-frame living idle loop and two-stage blink', async () => {
  const js = await readFile('desktop-pet/pet.js', 'utf8')
  const frontBuf = await readFile('desktop-pet/assets/front.png')
  const blinkBuf = await readFile('desktop-pet/assets/states/calm_blink.png')
  const halfBuf = await readFile('desktop-pet/assets/states/idle_blink_half.png')

  assert.deepEqual(readPngSize(frontBuf), { width: 569, height: 760 })
  assert.deepEqual(readPngSize(blinkBuf), { width: 569, height: 760 })
  assert.deepEqual(readPngSize(halfBuf), { width: 569, height: 760 })

  const idleBuffers = []
  for (let i = 1; i <= 4; i++) {
    const rel = `assets/states/idle_${String(i).padStart(2, '0')}.png`
    assert.ok(js.includes(rel), `missing living idle frame ${rel}`)
    const buf = await readFile(`desktop-pet/${rel}`)
    assert.deepEqual(readPngSize(buf), { width: 569, height: 760 })
    idleBuffers.push(buf)
  }
  assert.notEqual(idleBuffers[0].compare(idleBuffers[1]), 0)
  assert.notEqual(idleBuffers[1].compare(idleBuffers[2]), 0)
  assert.ok(js.includes("halfBlink: 'assets/states/idle_blink_half.png'"))
  assert.ok(js.includes('scheduleTwoStageBlink'))
})
