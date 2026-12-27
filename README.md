# dsh-chan-wallpaper-context

**English** · [简体中文](README.zh.md)

> *"A rice-loving blue whale-maid who moved onto your desktop and into DeepSeek Harness—and refuses to leave."*

A **DeepSeek Harness (DSH)** UI, context-telemetry, and cross-platform desktop-companion plugin combining **DeepSeek-chan** eye-friendly themes & 2K wallpapers, a zero-token host-side **Context HUD** with a built-in context inspector, and a live, physics-driven **frameless transparent desktop whale-maid ("蓝色大肥鱼") for macOS, Windows, and Linux** inspired by the DSH *"养鱼"* ecosystem ([PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)).

## Highlights

- **Abyss & Mist Daily-Coding Palettes**: WCAG AA dark (`#1B1C20`) and calm dove-blue light (`#C4CDDB`) palettes, plus **Follow DSH**.
- **Adaptive 2K Girl & Child Wallpapers**: Four local 2K WebP Home wallpapers (`Girl` / `Child` × `Dark` / `Light`) fitted dynamically to the center workspace pane (excluding left/right sidebars), stepping aside for a clean, character-free orbital background in active chats. Choosing a light/dark wallpaper also switches the DSH global appearance (`薄雾 Mist` / `深渊 Abyss`) together, so native menus and popovers match; HUD and Settings keep both in sync.
- **Auto Avatar Evolution**: Uses the **Child** semi-chibi whale-maid during lightweight idle sessions (`< 40%` context) and shifts smoothly to the **Girl** avatar at `>= 40%` context occupancy or during active reasoning.
- **Live Context HUD & Built-in Inspector**:
  - Compact session-header ring (`used / limit` + `%`), KV cache-hit badge, pressure states (calm ocean blue `< 60%`, warm amber `60–85%`, coral alert `> 85%` or post-compaction), witty bilingual whale-maid captions, and 1-click Avatar/Theme toggles.
  - Clicking the HUD ring (or running `/context` / `/ds-context`) opens this plugin's own built-in inspector (context usage ring, cache hits, estimated cost, current route, and token breakdown). The former child `dsh-context` package has been detached from this project and can run independently later.
- **Cross-Platform Frameless Transparent Desktop Whale-Maid (macOS · Windows · Linux)**:
  - **Platform-Tailored Architecture (macOS Native + Windows/Linux Built-in DSH Controls)**: Ultra-light native AppKit/WKWebView binary on macOS (`DSHChanPet.app`) with both native menus and built-in DSH controls; on **Windows 10/11** and **Linux** (X11 & XWayland auto-detection + headless server guard), the transparent Electron pet keeps **only Double-Click** on the pet itself (to toggle True Sleep/Wake, plus drag repositioning), while **all other controls live directly inside DSH** (`Settings → General` and `Plugins → dsh-chan-wallpaper-context`) with zero external tray, right-click menu, or floating settings popup clutter.
  - **Unified 4-Frame Living Idle + Hand-Painted Walking Gait + 21 Transparent Sprites**: Instead of a static idle sticker, her default standing state runs a unified 4-frame living loop (`idle_01`–`idle_04` with continuous whale-tail wag, fin-ear flutter, ahoge sway, hair-curl ripple, and soft breathing) paired with a 2-stage natural blink (`idle_blink_half` → `calm_blink`). Desktop roaming uses a 4-frame hand-painted Mary-Jane shoe & ruffled-sock gait (`walk_01`–`walk_04`) preserving the full scalloped lace skirt hem, seamlessly matching `happy_01..02`, `sleepy_01..02`, `drag_01..02`, `working_01..02`, `hungry`, `surprised`, `shy`, `angry`, `thinking`, `sad`, and 360° spins.
  - **Live DSH Session & Context-Diet Linkage**: Subscribes to Host `session/event`, `agent/request-finish`, and `agent/error` with zero prompt-token cost! When you work in DSH, she opens her mini-laptop and calls out safe, specific actions in real time (*"Peeking inside `index.ts`~"*, *"Tuning up `pet.js`~"*, *"Pushing commits upstream!"*, *"Running tests (`npm`)!"*), cheers on completion, warns when context gets stuffed (`60%` / `> 85%`), celebrates `92%+` KV cache savings, and burps happily after context compaction.
  - **Drag, Flick-Throw Gravity & Edge-Bounce Physics**: Drag gently to park her anywhere on screen (position & scale persisted), or **flick** her to launch 60fps gravity flight with elastic screen-edge bounces and dizzy impact reactions!
  - **Desktop Roaming Patrol**: When idle in `Auto` mode, she occasionally turns sideways and trots across your desktop in her Mary-Jane shoes to patrol for snacks (pauses immediately when grabbed; toggleable anytime in DSH).
  - **White-Rice Feeding, Time-of-Day Chatter & True Sleep Dream-Talk**:
    - Feed her a steaming bowl of white rice, trigger mealtime/late-night tsundere chatter, or spin 360° directly from the built-in DSH Desktop Pet Console (or native menu/shortcuts on macOS).
    - Put her into **True Sleep** (`Double-Click` on all platforms, or via DSH Pet Console): she curls up quietly on her cloud pillow without random wakeups and murmurs periodic rice-and-token dream-talk until woken.

[<img src="docs/desktop-pet-preview.png" width="320" alt="Desktop pet rendered snapshot">](docs/desktop-pet-preview.png)

## Install & Release Channels (`main` vs. `next`)

Compatible simultaneously with **DeepSeek Harness `0.3.x` (`>=0.3.0-rc.4`) and `0.4.0+` (`>=0.4.0-rc.1`)** in a single release, while preserving earlier GitHub Releases for historical downloads.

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

Install this directory as a local bundle in DSH Plugins (or via `install_bundle` with the project path). On Windows and Linux, when `showPet` is enabled inside DSH, the Host automatically launches a bundled/PATH Electron runtime—or bootstraps a cached portable Electron runtime under your user config folder on first launch. The plugin owns built-in `/context` & `/ds-context` commands and no longer embeds the child context package.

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

### Desktop Pet Controls (Windows / Linux Built-in DSH Mode vs. macOS Native Mode)

- **Windows & Linux (All-in-DSH Control Mode)**:
  - **On the Desktop Pet**: **Double-Click** toggles **True Sleep / Wake** on her cloud pillow (plus drag/flick to reposition on screen). No system tray, right-click menu, or external settings popup is shown.
  - **Inside DSH**: Open **Settings → General → Whale-Maid Desktop Console** (or **Plugins → dsh-chan-wallpaper-context**) for live 1-click actions (Pat, Feed Rice, Chatter, 360° Turn, Work, Sleep/Wake), smooth size slider (`55%–170%`), expression selector, and toggles for Always on Top, Follow DSH Work, Desktop Roam, Sound, and Reset Position.
- **macOS (Native + Built-in DSH Dual Mode)**:
  - Includes the full **built-in DSH Desktop Pet Console**, plus native macOS interactions: Single-Click head-pat, Double-Click Sleep/Wake, Scroll-Wheel resize, Right-Click context menu, Menu-Bar item, floating Settings window, and keyboard shortcuts (`F` Feed / `T` Chatter / `R` Turn / `Z` Sleep).

All host telemetry (`deepseekChanHudV1`) and pet work-status hooks are strictly read-only, bounded in memory, and inject **zero** tokens into model prompts.

## Built-in Context Inspector

`/context` and `/ds-context` are registered by this bundle via the merged command handlers in `src/client/contextCommands.ts`; clicking the HUD ring opens the same panel. The former embedded `dsh-context` child package has been moved out of this repository so it can be maintained and run independently. [PROMPTS.md](PROMPTS.md) preserves the historical build notes.

## License & Attribution

Original code and documentation in this repository are licensed under [PolyForm Noncommercial 1.0.0](LICENSE) (**noncommercial use only**).

- **Character Concept**: Original whale-girl concept (*溟月*) by 上善无形 (Shangshan); DeepSeek whale-maid adaptation by **ZipZipPipe** ([Pixiv #148186519](https://www.pixiv.net/artworks/148186519)), licensed under **CC BY-NC-SA 4.0**.
- **Desktop Pet Ecosystem & Sprites**: Character turnaround & *"蓝色大肥鱼 / 养鱼"* interaction inspirations from [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) (CC BY-NC-SA 4.0 artwork terms) and floating panel ergonomics inspired by [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy).
- **Theme & Context Inspector**: UI palette/orbital design inspired by [OrangeOrcaDraws/gemini-chan-theme](https://github.com/OrangeOrcaDraws/gemini-chan-theme) and context telemetry ideas inspired by [dsh-context](https://github.com/bowenliang123/dsh-context) by **bowenliang123**. The detached child source is no longer part of this bundle.

See [NOTICE.md](NOTICE.md) for complete notices.
