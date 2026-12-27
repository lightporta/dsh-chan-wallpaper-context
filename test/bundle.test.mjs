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

test('embedded context child carries its nested identity, alias, license and skin', async () => {
  const nested = await readFile(new URL('../packages/dsh-context/package.json', import.meta.url), 'utf8').then(JSON.parse)
  assert.equal(nested.name, '@local/dsh-deepseek-context')
  assert.match(nested.version, /-dschan\.\d+$/)
  assert.equal(nested.license, 'Apache-2.0')
  assert.ok(nested.deepseekChan?.upstreamCommit)
  const client = await readFile(new URL('../packages/dsh-context/lib/client.js', import.meta.url), 'utf8')
  const host = await readFile(new URL('../packages/dsh-context/lib/index.js', import.meta.url), 'utf8')
  assert.match(client, /id:\s*["'`]@local\/dsh-deepseek-context["'`]/)
  assert.ok(client.includes('ds-context'))
  assert.ok(client.includes('.lc-root .lc-card-title-text:before'))
  assert.ok(host.includes('@local/dsh-deepseek-context/package.json'))
  const license = await readFile(new URL('../packages/dsh-context/LICENSE', import.meta.url), 'utf8')
  assert.ok(license.includes('Apache License'))
  const patch = await readFile(new URL('../patches/dsh-context/deepseek-chan.patch', import.meta.url), 'utf8')
  assert.ok(patch.includes('src/client/styles/deepseek-chan.css'))
})
