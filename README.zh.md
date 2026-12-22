# dsh-chan-wallpaper-context

[English](README.md) · **简体中文**

一个把 DeepSeek-chan 外观、Host 端精简上下文 HUD 和内嵌 `dsh-context` 检查器结合在一起的 DeepSeek Harness 插件。

## 功能

- Abyss（深渊）与 Mist（薄雾）双主题，支持跟随宿主。
- 四张本地 2K WebP 首页壁纸（少女/幼年 × 浅色/深色），可独立选择壁纸明暗或跟随主题。
- 活跃聊天隐藏人物，只保留低对比度轨道背景。
- 会话标题栏实时上下文环（`已用 / 上限`）、缓存命中率、压力颜色和形象/主题快捷切换。
- Auto 形象：低载用幼年；上下文达到 `40%` 或正在推理时切换少女。
- 可选 EN/简体中文状态文案，在首页与 HUD 悬停时显示。
- **真正的独立透明桌面宠物（macOS）**：无边框、始终置顶的原生窗口，选用 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 里 ZipZipPipe 设计的社区蓝鲸女仆全身形象。有正/侧/背三视图，待机会呼吸摇摆；可拖到桌面任意位置，拖动时侧身并带起落感；点击摸头会跳起来、冒星星和气泡；双击睡觉；右键有互动菜单；位置会记住。插件图标也换成她的头像。不再是页面里的圆形挂件。
- **可调整大小**：通过菜单栏 DeepSeek 图标 →「设置…」或右键桌宠 →「设置…」拖动连续大小滑杆，也可在桌宠上滚动滚轮；右键菜单里还有大小预设。窗口、气泡与立绘等比例缩放，大小会随位置一起保存。
- **Hagemi 风格交互设置面板**：右键桌宠 →「设置… / Settings…」或通过菜单栏 DeepSeek 图标 →「设置…」打开精致的悬浮设置页，带「桌宠 / 桌面 / 关于」标签页、55%–170% **实时大小滑杆**、九宫格表情选择、对话语言、显示/置顶自定义开关、退出按钮、交互说明和复位按钮；菜单栏图标在桌宠隐藏时也始终提供显示/隐藏、设置和退出入口。
- **更多表情**：自动轮换、开心、害羞、生气、困倦、惊讶、思考、干饭、难过，每种表情都有专属动作、符号、脸红/爱心/生气/泪滴/白饭特效及双语台词；自动模式每 12 秒切换一次表情。
- **通用设置开关 + 手动显示/隐藏**：**设置 → 通用** 在首页壁纸和字号之间新增了「桌面大肥鱼」开关。切换后通过本机控制接口立即显示或隐藏，桌宠设置面板和菜单栏小鱼图标也能手动切换；隐藏只收起窗口，进程保持运行。
- **工作区自适应壁纸**：首页壁纸只铺满扣除左右侧栏后的中心工作区，并按该区域的实际宽高比实时适配。宽工作区采用顶部锚定裁切，保留顶部发饰和人物头部；工作区比例 ≤4:3（包括左右侧栏同时打开）自动切换为完整宽度 contain，保留左侧徽章和人物主体不被横向裁掉。侧栏保持 DSH 原有界面，不遮挡壁纸。

[<img src="docs/desktop-pet-preview.png" width="320" alt="桌面宠物实际渲染快照">](docs/desktop-pet-preview.png)
- 内嵌经鲸鱼娘皮肤改造的 `dsh-context v0.98.0` 子插件，保留统计、时间线、事件、浏览器、Fleet。
- 点击 HUD 占用环打开右侧上下文面板；`/context` 与 `/ds-context` 打开同一模态框。

## 安装

需要 DeepSeek Harness `0.3.0-rc.4`（`^0.3.0-rc.4`）。

```bash
corepack pnpm install --ignore-scripts
npm run build
bash scripts/build-desktop-pet.sh   # 仅 macOS；重建随包分发的 arm64 原生桌宠应用
```

把本目录作为本地 bundle 安装到 DSH，或使用插件管理器传入项目路径。原独立 `dsh-context` bundle 应保持停用，因为本插件已内嵌修改版子插件并接管 `/context`。

## 设置

在 **Plugins → dsh-chan-wallpaper-context** 打开完整外观卡，或在 **设置 → 常规 → 外观** 下方的「首页壁纸」直接点选壁纸。所有偏好保存在 Host volatile 字段：

| 字段 | 取值 | 默认 |
| --- | --- | --- |
| `themeMode` | `follow-host`, `dark`, `light` | `follow-host` |
| `avatarMode` | `auto`, `girl`, `child` | `auto` |
| `wallpaperScheme` | `follow-theme`, `light`, `dark` | `follow-theme` |
| `wallpaperOpacity` | `0.5`–`1.0` | `0.9` |
| `reduceMotion` | boolean | `false` |
| `showHud` | boolean | `true` |
| `showCaptions` | boolean | `true` |
| `showPet` | boolean | `true`（实时显示/隐藏） |

桌面宠物目前面向 macOS 12+（AppKit + WKWebView，仓库包含 arm64 预编译应用，源码在 `desktop-pet/main.m`）。心情动作是本地互动驱动的，尚未读取 DSH 会话遥测；Windows/Linux 仍只有页面内 HUD 和状态文案，不会启动原生窗口。当前运行中的宠物可从右键菜单「退出桌面宠物」关闭，之后把 `showPet` 关掉并重载插件即可不再自动出现。

遥测只在 Host 通过只读投影 `deepseekChanHudV1` 计算，不向模型提示注入 token，也不写会话日志。只有有界摘要送到 HUD；未知值显示 `—` / `null`，不虚构成本或占用。

## 同步更新内嵌上下文插件

内嵌源码版本固定在 [upstream.lock.json](upstream.lock.json)，改造集中在 [patches/dsh-context/deepseek-chan.patch](patches/dsh-context/deepseek-chan.patch)。

```bash
npm run update:ds-context -- --tag latest --check
npm run update:ds-context -- --tag v0.98.0
```

补丁冲突时脚本会保留候选工作区并停止，不覆盖当前已安装版本。详见 [docs/DS-CONTEXT.md](docs/DS-CONTEXT.md)。

## 许可

本仓库的原创代码与文档采用 [PolyForm Noncommercial 1.0.0](LICENSE)：允许修改、分发与非营利用途，**不得用于商业用途**，包括直接售卖、商业产品集成或收费服务。

- 内嵌的 `packages/dsh-context` 继续遵循 Apache-2.0。
- 角色美术、立绘与素材继续遵循 CC BY-NC-SA 4.0。
- [NOTICE.md](NOTICE.md) 中列出的第三方内容保留其原许可与署名。

## 署名

- 角色：原鲸鱼娘原型上善无形（Shangshan），DeepSeek 女仆版设计 ZipZipPipe，[原作](https://www.pixiv.net/artworks/148186519)，CC BY-NC-SA 4.0。本插件 SVG 头像为重新绘制的改编作品，非作者原始文件。要求署名、非商业使用、相同方式共享。
- 内嵌上下文检查器：`dsh-context v0.98.0`，bowenliang123，Apache-2.0；`packages/dsh-context` 下保留原 LICENSE 与声明。
- 主题与上下文遥测最初受 `gemini-chan-theme` 和 `dsh-context` 启发，本实现自包含。
- 桌宠架构参考了 [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy) 的悬浮、可拖动、有反应的角色思路；实现是本项目原创的 AppKit/WKWebView 原生代码。立绘与透明三视图取自 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)，继续遵循社区角色的 CC BY-NC-SA 4.0 授权。

完整声明见 [NOTICE.md](NOTICE.md)。
