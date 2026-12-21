# dsh-chan-wallpaper-context

**English** · [简体中文](README.zh.md)

A DeepSeek Harness plugin combining the DeepSeek-chan appearance with a lean
host-side context HUD and an embedded, restyled `dsh-context` inspector.

## Features

- Abyss (dark) and Mist (light) palettes, plus Follow host.
- Four local 2K WebP wallpapers for Home (Girl/Child, Light/Dark), with an
  independent wallpaper tone and Follow theme option.
- Character-free orbital background in active chats.
- Live context ring (`used / limit`), cache-hit pill, pressure states, and
  avatar/theme quick toggles in the session header.
- Auto avatar: Child at low load; Girl at `>= 40%` context or active reasoning.
- Optional EN/简体中文 status captions on Home and HUD hover.
- **Q-style whale-maid companion**: a new original chibi avatar (also the plugin icon) lives in the lower-right corner, reacts to reasoning, cache hits, context pressure and compaction, and bounces with a speech bubble when patted. Toggle with `showPet`.
- Embedded `dsh-context v0.98.0` child plugin with upstream statistics,
  timeline, events, browser and Fleet, skinned for DeepSeek-chan.
- Clicking the HUD ring opens the embedded context panel. `/context` and
  `/ds-context` open the same modal.

## Install

Requires DeepSeek Harness `0.3.0-rc.4` (peer range `^0.3.0-rc.4`).

```bash
corepack pnpm install --ignore-scripts
npm run build
```

Install this directory as a local bundle in DSH Plugins, or use the plugin
manager `install_bundle` with the project path. The original standalone
`dsh-context` bundle should stay disabled because this plugin contains its own
modified child copy and owns `/context`.

## Settings

Open **Plugins → dsh-chan-wallpaper-context** for the full appearance card, or
**Settings → General → Appearance** to pick Home wallpaper directly below the
native appearance row. Preferences are stored as Host volatile fields:

| Field | Values | Default |
| --- | --- | --- |
| `themeMode` | `follow-host`, `dark`, `light` | `follow-host` |
| `avatarMode` | `auto`, `girl`, `child` | `auto` |
| `wallpaperScheme` | `follow-theme`, `light`, `dark` | `follow-theme` |
| `wallpaperOpacity` | `0.5`–`1.0` | `0.9` |
| `reduceMotion` | boolean | `false` |
| `showHud` | boolean | `true` |
| `showCaptions` | boolean | `true` |
| `showPet` | boolean | `true` |

Telemetry runs on the Host via the read-only `deepseekChanHudV1` projection;
it never injects prompt tokens or writes session events. Only a bounded summary
reaches the HUD. Unknown values are shown as `—` / `null`, never fabricated.

## Embedded context updates

The child source is pinned in [upstream.lock.json](upstream.lock.json) and
modified only through [patches/dsh-context/deepseek-chan.patch](patches/dsh-context/deepseek-chan.patch).

```bash
# build and verify a candidate without touching the installed plugin
npm run update:ds-context -- --tag latest --check

# apply an upstream tag
npm run update:ds-context -- --tag v0.98.0
```

On a patch conflict the updater preserves the candidate workspace and leaves
the installed child untouched. See [docs/DS-CONTEXT.md](docs/DS-CONTEXT.md).

## Attribution

- Character design: original whale-girl concept by 上善无形 (Shangshan);
  DeepSeek maid adaptation by ZipZipPipe, [original post](https://www.pixiv.net/artworks/148186519),
  licensed CC BY-NC-SA 4.0. The vector avatar is our modified illustration,
  not an original upstream file. Noncommercial use, attribution and share-alike.
- Embedded context inspector: `dsh-context v0.98.0` by bowenliang123,
  Apache-2.0; original LICENSE and NOTICE are preserved under `packages/dsh-context`.
- UI theme + context telemetry originally inspired by `gemini-chan-theme` and
  `dsh-context`; our implementation is self-contained.
- Companion behavior inspired by [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy)
  and [DeepSeek pet](https://github.com/Mrzhailiming/deepseek-pet); no code or art was copied.

See [NOTICE.md](NOTICE.md) for full attribution.
