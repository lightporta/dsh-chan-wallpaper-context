# dsh-chan-wallpaper-context

[English](README.md) · **简体中文**

> *「吃白饭的蓝色大肥鱼，赖在你的桌面和 DeepSeek Harness 里不走了。」*

一个把 **DeepSeek-chan 护眼双主题与 2K 壁纸**、**零 Token 损耗的 Host 端上下文 HUD**、**内嵌重皮肤版 `dsh-context` 检查器**，以及致敬 DSH「养鱼」生态（[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)）的**跨平台透明桌面蓝鲸女仆（支持 macOS · Windows · Linux）**融为一体的 DeepSeek Harness 插件。

## 核心亮点

- **Abyss（深渊）与 Mist（薄雾）护眼双主题**：全项通过 WCAG AA 对比度校验，支持「跟随 DSH / 深色 / 浅色」。
- **工作区自适应 2K 少女/幼年壁纸**：内置四张本地 2K WebP 首页壁纸（少女/幼年 × 浅色/深色），仅铺满扣除左右侧栏后的中心工作区并按实时宽高比智能裁切/完整适配；切换浅色/深色壁纸会同步切换 App 主题，HUD 与设置面板也保持两者同步；进入活跃对话后人物自动退场，留下清爽无干扰的深海轨道背景。
- **Auto 负载进化形象**：低负载闲聊（`< 40%`）显示 Q 版幼年小肥鱼；当上下文达到 `40%` 或模型正在深度推理时，平滑切换为少女形态。
- **实时上下文占用环（HUD）与内嵌检查器**：
  - 会话标题栏实时展示占用环（`已用 / 上限` + 百分比）、KV 缓存命中率、三档水位变色（`< 60%` 深海蓝、`60–85%` 琥珀黄、`> 85%` 或刚压缩珊瑚红）、大肥鱼双语状态吐槽文案，以及一键切换形象/主题。
  - 点击占用环（或输入 `/context`、`/ds-context`）即可滑出鲸鱼娘配色的 `dsh-context v0.98.0` 上下文检查器（当前构成堆叠条、逐轮趋势、压缩/裁剪事件、上下文浏览器与 Fleet）。
- **三端全覆盖的独立透明桌面大肥鱼（macOS · Windows · Linux）**：
  - **macOS 原生 AppKit + Windows/Linux 透明 Electron 双引擎同构**：macOS 默认使用超轻量原生 AppKit/WKWebView（`DSHChanPet.app`），**Windows 10/11**（已做 DWM 分层透明防黑边与隐藏任务栏适配）与 **Linux**（自动识别 X11 / XWayland 并内置无图形界面服务器防崩溃守卫）使用 `desktop-pet/electron-main.cjs` 驱动完全相同的透明悬浮窗、系统托盘与本地控制端口（`127.0.0.1:47831`）。
  - **四帧行走循环 + 15 张角色一致透明状态精灵**：空闲漫游时播放四帧侧身迈步（`walk_01`–`walk_04`，交替迈脚、身体摇摆起伏与扬尘）；另有自然随机眨眼与偶发双眨（`front` ↔ `calm_blink`）、眯眼欢呼蹦跳（`happy_01` ↔ `happy_02`）、抱着云朵软枕吹鼻泡酣睡（`sleepy_01` ↔ `sleepy_02`）、被拎起后领惊慌蹬腿（`drag_01` ↔ `drag_02`）、抱小电脑交替敲键（`working_01` ↔ `working_02`）、捧热气腾腾蓝鲸白饭碗（`hungry`），以及惊讶、害羞戳手指、鼓腮叉腰生气、托腮思考、眼泪汪汪委屈与正/侧/背 360° 转圈展示。
  - **DSH 会话工作状态 & 上下文饭量实时联动（零 Token 开销）**：你在 DSH 里发消息、读代码、改文件、搜内容、跑 `git push` 或 `npm test` 时，桌宠会立刻架起小笔记本同步播报具体动作（如 *「翻翻 `index.ts` 看看写了啥~」*、*「`pet.js` 这里得改改修修啦~」*、*「跑一下测试（`npm`），祈祷全绿通过！」*；自动脱敏绝不泄露密钥或路径）；回合完成蹦跳讨白饭，报错委屈提醒，上下文超过 `60%` / `85%` 喊吃撑预警，缓存命中 `≥ 92%` 夸省钱，压缩完成还会打个饱嗝庆祝！
  - **拖拽摆放 + 甩抛重力反弹物理**：慢拖松手会稳稳停在你放下的位置并自动记忆；快速一甩则会触发 60fps 惯性抛掷与重力下落，撞到屏幕四边会 Q 弹反弹并冒出眩晕吐槽！
  - **桌面自由溜达巡逻**：空闲且处于「自动」模式时，大肥鱼会侧身迈步在桌面溜达；四帧行走循环（`walk_01`–`walk_04`）带交替迈脚、身体摇摆起伏与扬尘，鼠标一按立刻乖乖停步（可在右键菜单或设置面板随时开关）。
  - **投喂白米饭、饭点时辰碎碎念 & 抱枕真睡说梦话**：支持随时**喂一碗白米饭**（右键菜单、设置面板快捷按钮或按 `F`）、按早/午/晚餐饭点与深夜写代码时段触发傲娇玩梗**碎碎念**（按 `T`），以及**抱枕真睡免打扰**（双击或按 `Z`，周期冒出白米饭梦话）。

[<img src="docs/desktop-pet-preview.png" width="320" alt="桌面宠物实际渲染快照">](docs/desktop-pet-preview.png)

## 分支通道（`main` / `next`）与跨平台下载

需要 DeepSeek Harness `0.3.0-rc.4`（`^0.3.0-rc.4`）。

- **`main` 分支**：稳定版通道。
- **`next` 分支与 GitHub Releases**：最新尝鲜版通道。每次推送到 `next` 分支或发布 `v*` 标签，GitHub Actions 都会自动在三端验证并向仓库右侧 **Releases** 发布绿色免安装桌宠包与插件包：
  - **Windows x64**：`dsh-chan-pet-win-x64.zip`（解压后双击 `dsh-chan-pet.vbs` 无黑框启动，或运行 `dsh-chan-pet.cmd`）
  - **Linux x64**：`dsh-chan-pet-linux-x64.tar.gz`（`tar -xzf` 解压后运行 `./dsh-chan-pet.sh`）
  - **macOS 通用版（arm64 + x86_64，macOS 12+）**：`dsh-chan-pet-mac-universal.zip`（首次打开前执行 `xattr -cr DSHChanPet.app`，再双击打开）
  - **DSH 插件完整包**：`dsh-chan-wallpaper-context-plugin.zip`

### 源码构建与打包

```bash
corepack pnpm install --ignore-scripts
npm run build

# 可选：macOS 12+ 重建原生通用版（arm64 + x86_64）桌宠应用
bash scripts/build-desktop-pet.sh

# 可选：打包 Windows / Linux / macOS 独立绿色版桌宠归档
npm run package:pet -- --platform win32 --arch x64
npm run package:pet -- --platform linux --arch x64
npm run package:pet -- --platform darwin --arch universal
```

将本目录作为本地 bundle 安装到 DSH 插件管理器即可。在 Windows 与 Linux 上开启 `showPet` 时，Host 会优先使用随包或本机 `PATH` 中的 Electron 运行时；若尚未安装，会在后台自动拉取一份便携 Electron 到插件配置目录并唤出大肥鱼。原独立 `dsh-context` bundle 请保持停用，因为本插件已内嵌皮肤改造版子插件并接管 `/context` 与 `/ds-context`。

## 设置与快捷键

在 **Plugins → dsh-chan-wallpaper-context** 打开完整外观卡，或在 **设置 → 常规** 直接点选首页壁纸、开关桌面大肥鱼。

| Host 配置字段 | 取值 | 默认 |
| --- | --- | --- |
| `themeMode` | `follow-host`, `dark`, `light` | `follow-host` |
| `avatarMode` | `auto`, `girl`, `child` | `auto` |
| `wallpaperScheme` | `follow-theme`, `light`, `dark` | `follow-theme` |
| `wallpaperOpacity` | `0.5`–`1.0` | `0.9` |
| `reduceMotion` | boolean | `false` |
| `showHud` | boolean | `true` |
| `showCaptions` | boolean | `true` |
| `showPet` | boolean | `true`（实时显示/隐藏） |

### 桌宠互动小抄（macOS · Windows · Linux）

- **单击摸头**：开心跃起 + 冒爱心星星 + 傲娇台词（嘴上否认、尾巴诚实）
- **慢拖 / 快甩**：慢拖精准摆放并记住位置；快速甩出触发重力下落与屏幕边缘反弹
- **双击 / 按 `Z`**：抱云朵枕头进入真睡模式（周期说梦话，再点一下拍醒）
- **按 `F` / 右键「喂一碗白饭」**：现场投喂热气腾腾的白米饭，吃完开心蹦跳
- **按 `T` / 右键「来句碎碎念」**：触发早午晚餐点、深夜陪写代码或社区玩梗碎碎念
- **按 `R` / 右键「换一面」**：正/背/侧 360° 转圈展示女仆裙与鲸鱼尾
- **鼠标滚轮**：悬停滚动即可在 `55%–170%` 之间无级缩放

所有 Host 遥测（`deepseekChanHudV1`）与桌宠会话事件监听均为纯只读、有界内存设计，**绝不向大模型提示词注入任何一粒 Token**。

## 同步更新内嵌上下文插件

内嵌源码版本锁定于 [upstream.lock.json](upstream.lock.json)，皮肤补丁位于 [patches/dsh-context/deepseek-chan.patch](patches/dsh-context/deepseek-chan.patch)：

```bash
npm run update:ds-context -- --tag latest --check
npm run update:ds-context -- --tag v0.98.0
```

详见 [docs/DS-CONTEXT.md](docs/DS-CONTEXT.md)。

## 许可与署名

本仓库原创代码与文档采用 [PolyForm Noncommercial 1.0.0](LICENSE)（**仅限非商业用途**）。

- **角色设定**：原鲸鱼娘「溟月」原型由 **上善无形（Shangshan）** 创作；DeepSeek 蓝鲸女仆设定由 **ZipZipPipe** 设计（[Pixiv #148186519](https://www.pixiv.net/artworks/148186519)），遵循 **CC BY-NC-SA 4.0**。
- **养鱼生态与桌宠灵感**：三视图基础立绘与「吃白饭的蓝色大肥鱼」工作状态/甩抛/睡觉梦话玩法致敬 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（美术素材遵循社区角色 CC BY-NC-SA 4.0 条款），悬浮设置面板交互参考 [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy)。
- **主题与上下文检查器**：UI 配色与深海轨道灵感源自 [OrangeOrcaDraws/gemini-chan-theme](https://github.com/OrangeOrcaDraws/gemini-chan-theme)；内嵌 `dsh-context v0.98.0` 由 **bowenliang123** 开发，保留 **Apache-2.0** 许可（见 `packages/dsh-context/LICENSE`）。

完整声明见 [NOTICE.md](NOTICE.md)。
