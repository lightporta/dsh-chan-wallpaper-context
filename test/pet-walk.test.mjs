import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test } from 'node:test'

test('desktop pet ships a four-frame walking cycle wired into both native and Electron roaming', async () => {
  const js = await readFile('desktop-pet/pet.js', 'utf8')
  const html = await readFile('desktop-pet/index.html', 'utf8')
  const css = await readFile('desktop-pet/pet.css', 'utf8')
  const native = await readFile('desktop-pet/main.m', 'utf8')
  const electron = await readFile('desktop-pet/electron-main.cjs', 'utf8')

  for (let i = 1; i <= 4; i++) {
    const frame = `assets/states/walk_${String(i).padStart(2, '0')}.png`
    assert.ok(js.includes(frame), `missing sprite reference ${frame}`)
    const info = await stat(`desktop-pet/${frame}`)
    assert.ok(info.size > 10000, `walk frame too small: ${frame}`)
  }
  const walkLine = js.split('\n').find(line => line.trim().startsWith('walk:'))
  assert.ok(walkLine, 'missing walk sprite entry')
  for (let i = 1; i <= 4; i++) assert.ok(walkLine.includes(`walk_${String(i).padStart(2, '0')}.png`))
  assert.match(js, /setView\('walk'\)/)
  assert.match(js, /SPRITES\.walk\.frames/)
  assert.ok(html.includes('id="walk"'))
  assert.ok(html.includes('id="dust"'))
  assert.ok(css.includes('#pet[data-view="walk"] #walk'))
  assert.ok(css.includes('@keyframes dsc-dust'))
  assert.ok(native.includes('roamStep'))
  assert.ok(electron.includes("type === 'roamStep'"))
})
