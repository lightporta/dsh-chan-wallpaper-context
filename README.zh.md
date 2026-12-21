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
- **Q 版蓝鲸女仆小宠**：新的原创 Q 版头像同时作为插件图标，常驻右下角，会随推理、缓存命中、上下文压力和压缩状态做表情与动作；点击可以摸头并弹出气泡。可用 `showPet` 关闭。
- 内嵌经鲸鱼娘皮肤改造的 `dsh-context v0.98.0` 子插件，保留统计、时间线、事件、浏览器、Fleet。
- 点击 HUD 占用环打开右侧上下文面板；`/context` 与 `/ds-context` 打开同一模态框。

## 安装

需要 DeepSeek Harness `0.3.0-rc.4`（`^0.3.0-rc.4`）。

```bash
corepack pnpm install --ignore-scripts
npm run build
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
| `showPet` | boolean | `true` |

遥测只在 Host 通过只读投影 `deepseekChanHudV1` 计算，不向模型提示注入 token，也不写会话日志。只有有界摘要送到 HUD；未知值显示 `—` / `null`，不虚构成本或占用。

## 同步更新内嵌上下文插件

内嵌源码版本固定在 [upstream.lock.json](upstream.lock.json)，改造集中在 [patches/dsh-context/deepseek-chan.patch](patches/dsh-context/deepseek-chan.patch)。

```bash
npm run update:ds-context -- --tag latest --check
npm run update:ds-context -- --tag v0.98.0
```

补丁冲突时脚本会保留候选工作区并停止，不覆盖当前已安装版本。详见 [docs/DS-CONTEXT.md](docs/DS-CONTEXT.md)。

## 署名

- 角色：原鲸鱼娘原型上善无形（Shangshan），DeepSeek 女仆版设计 ZipZipPipe，[原作](https://www.pixiv.net/artworks/148186519)，CC BY-NC-SA 4.0。本插件 SVG 头像为重新绘制的改编作品，非作者原始文件。要求署名、非商业使用、相同方式共享。
- 内嵌上下文检查器：`dsh-context v0.98.0`，bowenliang123，Apache-2.0；`packages/dsh-context` 下保留原 LICENSE 与声明。
- 主题与上下文遥测最初受 `gemini-chan-theme` 和 `dsh-context` 启发，本实现自包含。
- 小宠互动设计参考了 [hagemi-pet-agy](https://github.com/KCFindstr/hagemi-pet-agy) 和 [DeepSeek pet](https://github.com/Mrzhailiming/deepseek-pet)，未复制其代码或素材。

完整声明见 [NOTICE.md](NOTICE.md)。
