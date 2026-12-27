import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import pkg from './package.json' with { type: 'json' }

await mkdir('dist', { recursive: true })
const rootReq = createRequire(import.meta.url)
const schemaPkgPath = rootReq.resolve('@deepseek-ai/schemastery/package.json')
const schemaReq = createRequire(schemaPkgPath)
const cosmoPkgPath = schemaReq.resolve('@deepseek-ai/cosmokit/package.json')
const licensePaths = [
  ['schemastery', join(dirname(schemaPkgPath), 'LICENSE')],
  ['cosmokit', join(dirname(cosmoPkgPath), 'LICENSE')],
]
const credits = await Promise.all(licensePaths.map(async ([name, file]) =>
  `@deepseek-ai/${name}\n${await readFile(file, 'utf8')}`))
await writeFile('dist/THIRD-PARTY.txt', credits.join('\n\n'))

// DSH's package asset endpoint caches by path for a year. Only ship revisioned WebPs.
await mkdir('lib/assets', { recursive: true })
const wallpapers = {}
for (const avatar of ['girl', 'child']) {
  for (const scheme of ['light', 'dark']) {
    const stem = `home-${avatar}-${scheme}`
    const data = await readFile(`assets/wallpapers/${stem}.webp`)
    const rev = createHash('sha1').update(data).digest('hex').slice(0, 12)
    const file = `${stem}-${rev}.webp`
    await writeFile(`lib/assets/${file}`, data)
    wallpapers[stem] = `plugins/${pkg.name}/assets/${file}`
  }
}

const common = { bundle: true, target: 'es2022', logLevel: 'info', legalComments: 'none' }
await Promise.all([
  build({
    ...common, entryPoints: ['src/host/index.ts'], outfile: pkg.exports['.'],
    platform: 'node', format: 'esm',
  }),
  build({
    ...common, entryPoints: ['src/client/index.ts'], outfile: pkg.exports['./client'],
    platform: 'browser', format: 'iife', globalName: 'plugin', external: ['react', 'react-dom'],
    loader: { '.css': 'text' },
    define: { __DSC_WALLS__: JSON.stringify(wallpapers) },
    // Keep all module evaluation inside the DSH loader's lazy factory.
    banner: { js: `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory(require){
const __DSC_ASSET__ = path => require.asset(path);` },
    footer: { js: 'return plugin; }});' },
  }),
])
