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
- **Real transparent desktop pet (macOS)**: a frameless, always-on-top native window with the full-body community blue-whale-maid character from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) (design by ZipZipPipe). She has front/side/back views, breathes and wiggles while idle, can be dragged anywhere across the desktop, turns sideways while dragged, jumps with a speech bubble and sparkles when patted, sleeps on double-click, and has a right-click menu. Position is remembered. The plugin icon is her portrait. No in-page badge.
- **Resizable pet**: use the menu-bar DeepSeek icon → Settings… (or right-click the pet → 设置…) to drag the continuous size slider, or scroll over the pet; preset sizes are in the pet's right-click menu. The window, speech bubbles and artwork scale together; size is saved with the window position.
- **Hagemi-style interaction panel**: right-click the pet → 设置… / Settings… (or use the menu-bar DeepSeek icon → Settings…) opens a polished floating panel with tabs (Pet / Desktop / About), a live 55%–170% **size slider**, nine expression tiles, language selector, custom switches for visibility and always-on-top, quit control, interaction guide and reset. A menu-bar DeepSeek icon keeps Show / Hide, Settings and Quit available even while hidden.
- **Expression range**: Auto, Happy, Shy, Angry, Sleepy, Surprised, Thinking, Hungry and Sad, each with its own animation, emote symbols, blush/heart/anger/tears/rice effects and bilingual speech lines. Auto mode rotates expressions every 12 seconds.
- **General Settings switch + manual show / hide**: **Settings → General** now includes a dedicated **Desktop whale-maid pet** switch between wallpaper and font size. Toggling it updates `showPet` immediately through the local control endpoint; the pet settings panel and menu-bar fish icon can also show/hide her. Hiding keeps the process alive.
- **Workspace-fitted wallpaper**: on Home, the wallpaper fills the centre workspace only (excluding left and right sidebars) and recalculates from that pane's actual aspect ratio. Wide panes use a top-anchored slice (keeps the crown/head and never pushes the subject against the titlebar); panes at or below 4:3 — including both sidebars open — switch to a full-width contain fit so the left badge/subject are not horizontally clipped. Sidebars keep their normal DSH surfaces and never cover the artwork.

[<img src="docs/desktop-pet-preview.png" width="320" alt="Desktop pet rendered snapshot">](docs/desktop-pet-preview.png)
- Embedded `dsh-context v0.98.0` child plugin with upstream statistics,
  timeline, events, browser and Fleet, skinned for DeepSeek-chan.
- Clicking the HUD ring opens the embedded context panel. `/context` and
  `/ds-context` open the same modal.

## Install

Requires DeepSeek Harness `0.3.0-rc.4` (peer range `^0.3.0-rc.4`).

```bash
corepack pnpm install --ignore-scripts
npm run build
bash scripts/build-desktop-pet.sh   # macOS only; rebuilds the bundled arm64 native pet app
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
| `showPet` | boolean | `true` (live show/hide) |

The desktop pet currently targets macOS 12+ (AppKit + WKWebView, arm64 build included; source is in `desktop-pet/main.m`). Its mood animations are local and interaction-driven; it does not yet read DSH session telemetry. Windows/Linux keep the in-app HUD/captions without launching the native window.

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

## License

Original code and documentation in this repository are licensed under
[PolyForm Noncommercial 1.0.0](LICENSE). You may use, modify, and share them
for **noncommercial purposes only**; commercial use is not permitted.

- Embedded `packages/dsh-context` remains under Apache-2.0.
- Character artwork and sprites remain under CC BY-NC-SA 4.0.
- Third-party material listed in [NOTICE.md](NOTICE.md) keeps its original license and attribution.

## Attribution

- Character design: original whale-girl concept by 上善无形 (Shangshan);
  DeepSeek maid adaptation by ZipZipPipe, [original post](https://www.pixiv.net/artworks/148186519),
  licensed CC BY-NC-SA 4.0. The vector avatar is our modified illustration,
  not an original upstream file. Noncommercial use, attribution and share-alike.
- Embedded context inspector: `dsh-context v0.98.0` by bowenliang123,
  Apache-2.0; original LICENSE and NOTICE are preserved under `packages/dsh-context`.
- UI theme + context telemetry originally inspired by `gemini-chan-theme` and
  `dsh-context`; our implementation is self-contained.
- Desktop pet architecture inspired by [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy)
  (floating, draggable, reactive character); implementation is our native AppKit/WKWebView code. Character sheet and transparent sprites are derived from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) and remain under the community character's CC BY-NC-SA 4.0 terms.

See [NOTICE.md](NOTICE.md) for full attribution.
