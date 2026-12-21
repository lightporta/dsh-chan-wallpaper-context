# Embedded dsh-context

`dsh-chan-wallpaper-context` now owns its context inspector as an embedded vendored
`dsh-context` child plugin instead of depending on a separately enabled
profile bundle.

## What is nested

- Source: `packages/dsh-context` (upstream tag `v0.98.0`, Apache-2.0).
- Nested package identity: `@local/dsh-deepseek-context`.
- Patch layer: `patches/dsh-context/deepseek-chan.patch`.
- Skin: `packages/dsh-context/src/client/styles/deepseek-chan.css`.
- Lock and provenance: `upstream.lock.json`.
- License and attribution: `packages/dsh-context/LICENSE` and
  `packages/dsh-context/NOTICE-dsh-deepseek-chan.md`.

The root `cordis.patch.yml` inserts both the root plugin row and the nested
context row. The standalone `dsh-context` bundle is disabled so `/context`,
`/ds-context`, the right-sidebar context tab, and the session projections have
one owner.

## HUD integration

Click the context-usage ring in the session header. It opens the embedded
context panel in the right sidebar. The upstream `/context` command and its
`/ds-context` alias open the same context modal. The panel uses the same
DeepSeek-chan palette and skin tokens as the rest of the plugin.

## Updating safely

```bash
# Probe the latest stable upstream release and build it without touching install
npm run update:ds-context -- --tag latest --check

# Apply a specific upstream tag
npm run update:ds-context -- --tag v0.98.0
```

Install the parent dependencies with `corepack pnpm install --ignore-scripts`.
The parent's `pnpm` workspace declares the nested package as a local `file:`
dependency, so DSH resolves `@local/dsh-deepseek-context` from the root package.
The updater performs these steps in a temporary candidate workspace:

1. Clone the selected upstream tag and record its commit.
2. Apply `patches/dsh-context/deepseek-chan.patch`.
3. Write the nested package identity, version suffix, and notice metadata.
4. Install upstream build dependencies from cache when possible, then build.
5. Verify emitted Host/Client files, module identity, `/ds-context` alias, and
   DeepSeek-chan skin inclusion.
6. Swap in the candidate, run root typecheck/tests/build, and roll back on
   validation failure. Update `upstream.lock.json` only after success.

Because the patch changes upstream client files, a future upstream refactor can
produce an apply conflict. The updater intentionally stops with the candidate
workspace preserved and leaves the installed child untouched. Merge the
conflict, refresh the patch file and `patchSha256` in `upstream.lock.json`, then
rerun the command. DSH reloads linked bundles through its profile watcher; if a
change is not reflected, re-enable `include:dsh-chan-wallpaper-context` from Plugins.
