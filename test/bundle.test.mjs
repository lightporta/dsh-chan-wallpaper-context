import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import pkg from '../package.json' with { type: 'json' }

test('host entry and localized bundle metadata resolve by package export', async () => {
  const host = await import(pkg.name)
  assert.equal(typeof host.apply, 'function')
  for (const lang of ['en', 'zh']) {
    const url = new URL(import.meta.resolve(`${pkg.name}/locale/${lang}.json`))
    const { meta } = JSON.parse(await readFile(url, 'utf8'))
    assert.equal(meta.title, 'dsh-chan-wallpaper-context')
    assert.ok(meta.description.trim())
  }
  const icon = await readFile(new URL(import.meta.resolve(`${pkg.name}/icon`)))
  assert.ok(icon.length > 0 && icon.length <= 256 * 1024)
  assert.equal(pkg.icon, './icon.png')
  assert.equal(pkg.exports['./icon'], './icon.png')
})

test('client registers exactly one lazy module under the bundle name', async () => {
  const client = new URL(import.meta.resolve(`${pkg.name}/client`))
  const modules = []
  const loader = { load: entry => modules.push(entry) }
  runInNewContext(await readFile(client, 'utf8'), { window: { __ModuleLoader__: loader } }, { timeout: 1000 })
  assert.equal(modules.length, 1)
  assert.equal(modules[0].id, pkg.name)
  assert.equal(typeof modules[0].factory, 'function')
})

test('context commands are built into this bundle and the child context package is detached', async () => {
  assert.equal(pkg.dependencies?.['@local/dsh-deepseek-context'], undefined)
  await assert.rejects(readFile(new URL('../packages/dsh-context/package.json', import.meta.url), 'utf8'))
  const commands = await readFile(new URL('../src/client/contextCommands.ts', import.meta.url), 'utf8')
  assert.ok(commands.includes("['context', 1]"))
  assert.ok(commands.includes("['ds-context', 2]"))
  const index = await readFile(new URL('../src/client/index.ts', import.meta.url), 'utf8')
  assert.ok(index.includes('registerContextCommands'))
  assert.ok(index.includes('ContextModal'))
  assert.ok(!index.includes("openTab('dsh-context')"))
  const patch = await readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  assert.ok(patch.includes('dsh-chan-wallpaper-context'))
  assert.ok(!patch.includes('@local/dsh-deepseek-context'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-connection'))

  const { contextPanelOf, openContextPanel, closeContextPanel } = await import('../src/client/contextPanel.ts')
  openContextPanel('s1')
  assert.equal(contextPanelOf('s1').getSnapshot(), true)
  openContextPanel('s2')
  assert.equal(contextPanelOf('s1').getSnapshot(), false)
  assert.equal(contextPanelOf('s2').getSnapshot(), true)
  closeContextPanel('s2')
  assert.equal(contextPanelOf('s2').getSnapshot(), false)
})
