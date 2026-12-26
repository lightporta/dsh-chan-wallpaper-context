# dsh-chan-wallpaper-context

**English** · [简体中文](README.zh.md)

> *"A rice-loving blue whale-maid who moved onto your desktop and into DeepSeek Harness—and refuses to leave."*

A **DeepSeek Harness (DSH)** UI, context-telemetry, and cross-platform desktop-companion plugin combining **DeepSeek-chan** eye-friendly themes & 2K wallpapers, a zero-token host-side **Context HUD**, an embedded restyled **`dsh-context` inspector**, and a live, physics-driven **frameless transparent desktop whale-maid ("蓝色大肥鱼") for macOS, Windows, and Linux** inspired by the DSH *"养鱼"* ecosystem ([PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)).

## Highlights

- **Abyss & Mist Daily-Coding Palettes**: WCAG AA dark (`#1B1C20`) and calm dove-blue light (`#C4CDDB`) palettes, plus **Follow DSH**.
- **Adaptive 2K Girl & Child Wallpapers**: Four local 2K WebP Home wallpapers (`Girl` / `Child` × `Dark` / `Light`) fitted dynamically to the center workspace pane (excluding left/right sidebars), stepping aside for a clean, character-free orbital background in active chats. Choosing a light/dark wallpaper also switches the App theme to match; HUD and Settings keep both in sync.
- **Auto Avatar Evolution**: Uses the **Child** semi-chibi whale-maid during lightweight idle sessions (`< 40%` context) and shifts smoothly to the **Girl** avatar at `>= 40%` context occupancy or during active reasoning.
- **Live Context HUD & Embedded Inspector**:
  - Compact session-header ring (`used / limit` + `%`), KV cache-hit badge, pressure states (calm ocean blue `< 60%`, warm amber `60–85%`, coral alert `> 85%` or post-compaction), witty bilingual whale-maid captions, and 1-click Avatar/Theme toggles.
  - Clicking the HUD ring (or running `/context` / `/ds-context`) opens the embedded, DeepSeek-chan-skinned `dsh-context v0.98.0` inspector (composition stacked bar, timeline, context events, browser, and Fleet).
- **Cross-Platform Frameless Transparent Desktop Whale-Maid (macOS · Windows · Linux)**:
  - **Native AppKit + Cross-Platform Electron Architecture**: Ultra-light native AppKit/WKWebView binary on macOS (`DSHChanPet.app`), plus a full feature-parity Electron transparent window & system-tray runtime (`desktop-pet/electron-main.cjs`) on **Windows 10/11** (DWM layered-window safe, taskbar-hidden) and **Linux** (X11 & XWayland auto-detection + headless server guard), sharing the exact same WebView UI and local control API (`127.0.0.1:47831`).
  - **Walking Cycle + 15 Transparent Multi-Frame States**: Four side-view stepping frames (`walk_01`–`walk_04`, alternating shoes, body sway, bob and dust puffs) play during desktop roaming. Organic idle blinking (`front` ↔ `calm_blink`), beaming happy hops (`happy_01` ↔ `happy_02`), curled-up cloud-pillow sleeping with an inflating sleep bubble (`sleepy_01` ↔ `sleepy_02`), shocked dangling drag kicks (`drag_01` ↔ `drag_02`), mini-laptop coding loop (`working_01` ↔ `working_02`), steaming whale rice-bowl (`hungry`), plus `surprised`, `shy`, `angry`, `thinking`, `sad`, and 360° `front / side / back` spins.
  - **Live DSH Session & Context-Diet Linkage**: Subscribes to Host `session/event` and `agent/error` with zero prompt-token cost! When you work in DSH, she opens her mini-laptop and calls out safe, specific actions in real time (*"Peeking inside `index.ts`~"*, *"Tuning up `pet.js`~"*, *"Pushing commits upstream!"*, *"Running tests (`npm`)!"*), cheers on completion, warns when context gets stuffed (`60%` / `> 85%`), celebrates `92%+` KV cache savings, and burps happily after context compaction.
  - **Drag, Flick-Throw Gravity & Edge-Bounce Physics**: Drag gently to park her anywhere on screen (position & scale persisted), or **flick** her to launch 60fps gravity flight with elastic screen-edge bounces and dizzy impact reactions!
  - **Desktop Roaming Patrol**: When idle in `Auto` mode, she occasionally turns sideways and trots across your desktop to patrol for snacks (pauses immediately when grabbed; toggleable anytime).
  - **White-Rice Feeding, Time-of-Day Chatter & True Sleep Dream-Talk**:
    - Feed her a steaming bowl of white rice (`Right-Click → Feed rice`, Settings quick button, or press `F`), trigger mealtime/late-night tsundere chatter (`T`), or spin (`R`).
    - Put her into **True Sleep** (`Double-Click`, `Right-Click → Sleep`, or `Z`): she curls up quietly on her cloud pillow without random wakeups, refuses interruptions (*"Five more minutes..."*), and murmurs periodic rice-and-token dream-talk until patted awake.

[<img src="docs/desktop-pet-preview.png" width="320" alt="Desktop pet rendered snapshot">](docs/desktop-pet-preview.png)

## Install & Release Channels (`main` vs. `next`)

Requires DeepSeek Harness `0.3.0-rc.4` (peer range `^0.3.0-rc.4`).

- **`main` branch**: Stable releases.
- **`next` branch & GitHub Releases**: Latest preview features and automated cross-platform standalone downloads built by GitHub Actions:
  - **Windows x64**: `dsh-chan-pet-win-x64.zip` (unzip and double-click `dsh-chan-pet.vbs` or `dsh-chan-pet.cmd`)
  - **Linux x64**: `dsh-chan-pet-linux-x64.tar.gz` (`tar -xzf` and run `./dsh-chan-pet.sh`)
  - **macOS universal (arm64 + x86_64, macOS 12+)**: `dsh-chan-pet-mac-universal.zip` (`xattr -cr DSHChanPet.app`, then open `DSHChanPet.app`)
  - **DSH Plugin Bundle**: `dsh-chan-wallpaper-context-plugin.zip`

### Build from Source

```bash
corepack pnpm install --ignore-scripts
npm run build

# Optional: rebuild native macOS universal (arm64 + x86_64) pet app
bash scripts/build-desktop-pet.sh

# Optional: package standalone desktop pet archive for win32 / linux / darwin
npm run package:pet -- --platform win32 --arch x64
npm run package:pet -- --platform linux --arch x64
npm run package:pet -- --platform darwin --arch universal
```

Install this directory as a local bundle in DSH Plugins (or via `install_bundle` with the project path). On Windows and Linux, when `showPet` is enabled inside DSH, the Host automatically launches a bundled/PATH Electron runtime—or bootstraps a cached portable Electron runtime under your user config folder on first launch. Keep the standalone `dsh-context` bundle disabled because this plugin embeds its own restyled child copy and owns `/context` & `/ds-context`.

## Settings & Shortcuts

Open **Plugins → dsh-chan-wallpaper-context** for the full appearance card, or **Settings → General** to pick Home wallpapers and toggle the desktop whale-maid directly.

| Host Preference | Values | Default |
| --- | --- | --- |
| `themeMode` | `follow-host`, `dark`, `light` | `follow-host` |
| `avatarMode` | `auto`, `girl`, `child` | `auto` |
| `wallpaperScheme` | `follow-theme`, `light`, `dark` | `follow-theme` |
| `wallpaperOpacity` | `0.5`–`1.0` | `0.9` |
| `reduceMotion` | boolean | `false` |
| `showHud` | boolean | `true` |
| `showCaptions` | boolean | `true` |
| `showPet` | boolean | `true` (live show/hide) |

### Desktop Pet Controls (macOS · Windows · Linux)

- **Click**: Head-pat bounce + tsundere speech bubble + sparkles
- **Drag / Flick**: Reposition anywhere, or flick fast for gravity + screen-edge bounce physics
- **Double-Click / `Z`**: Toggle **True Sleep** on her cloud pillow (with periodic dream-talk)
- **`F` / Right-Click → Feed rice**: Feed her a steaming bowl of white rice
- **`T` / Right-Click → Chatter**: Time-of-day, mealtime, and fat-fish meme monologue
- **`R` / Right-Click → Turn around**: 360° maid dress & whale-tail spin
- **Scroll Wheel**: Smoothly resize between `55%` and `170%`

All host telemetry (`deepseekChanHudV1`) and pet work-status hooks are strictly read-only, bounded in memory, and inject **zero** tokens into model prompts.

## Embedded Context Updates

The child source is pinned in [upstream.lock.json](upstream.lock.json) and patched cleanly via [patches/dsh-context/deepseek-chan.patch](patches/dsh-context/deepseek-chan.patch):

```bash
npm run update:ds-context -- --tag latest --check
npm run update:ds-context -- --tag v0.98.0
```

See [docs/DS-CONTEXT.md](docs/DS-CONTEXT.md) for patch maintenance details and [PROMPTS.md](PROMPTS.md) for staged DSH self-build and fat-fish persona optimization prompts.

## License & Attribution

Original code and documentation in this repository are licensed under [PolyForm Noncommercial 1.0.0](LICENSE) (**noncommercial use only**).

- **Character Concept**: Original whale-girl concept (*溟月*) by 上善无形 (Shangshan); DeepSeek whale-maid adaptation by **ZipZipPipe** ([Pixiv #148186519](https://www.pixiv.net/artworks/148186519)), licensed under **CC BY-NC-SA 4.0**.
- **Desktop Pet Ecosystem & Sprites**: Character turnaround & *"蓝色大肥鱼 / 养鱼"* interaction inspirations from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) (CC BY-NC-SA 4.0 artwork terms) and floating panel ergonomics inspired by [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy).
- **Theme & Context Inspector**: UI palette/orbital design inspired by [OrangeOrcaDraws/gemini-chan-theme](https://github.com/OrangeOrcaDraws/gemini-chan-theme); embedded `dsh-context v0.98.0` by **bowenliang123** remains under **Apache-2.0** (`packages/dsh-context/LICENSE`).

See [NOTICE.md](NOTICE.md) for complete notices.
