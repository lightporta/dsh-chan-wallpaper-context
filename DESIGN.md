# DeepSeek-chan · 运行时契约与阶段边界

核验日期：2026-12-22。目标是 **DeepSeek Harness 0.3.0-rc.4** 的 Web UI。当前版本 **0.5.0**（已改名 **`dsh-chan-wallpaper-context`**）包含第二阶段主题、壁纸和设置直选，第三阶段 Host 遥测投影、实时 HUD 与自动头像，第四阶段内嵌上下文检查器与可选状态文案。检查器采用内嵌的上游 `dsh-context v0.98.0` 源码与鲸鱼娘皮肤；独立 `dsh-context` 已停用，由本 bundle 子插件行接管。前几阶段的记录留作历史依据；后续更新前重读本文件，升级 DSH 时重新查验接口。

## 1. 环境、加载与共存

- 现场：`Runtime.getVersion()` 与安装目录 `@deepseek-ai/dsh/package.json` 一致。实际为 macOS Desktop、Electron 44.11.5、`DSH_PROFILE=desktop`，使用现有 Web 客户端连接。不是另一份 CLI `web` profile。当前窗口显示标准模式，未改用户预设。原提示所列 `cordis-plugin-development` 已不可调用，依据随版 `dsh-doc`、`cordis_inspect` 和对应版本源码核验。
- 包名、补丁行名及客户端 factory id 都是 `dsh-chan-wallpaper-context`；行 id 同名，加载后的条目为 `include:dsh-chan-wallpaper-context`。`engines.dsh` 是 `^0.3.0-rc.4`，本次只核验了该下界版本。`dsh.bundle.patch` 指向 `./cordis.patch.yml`，Host 的 `.` 导出 ESM `apply`；`./client` 为注册 `window.__ModuleLoader__.load({id, factory(require){…}})` 的脚本。React 由基座提供，绝不打包第二份或导入 DSH 的客户端 UI 实现。
- **不要混淆三个命名空间**：`dsh.client.inject` 是 Web 包名数组（无固定插槽白名单），`inject` 导出的是 Cordis 服务名，`ctx.slots.inject` 等待具体的插槽声明。`dsh.client.external` 才声明超出共享模块表的实际加载请求。第二阶段采用普通应用批次，等待 `slots`、`theme`、`locale`、`configForms` 及 `uiResponsive`。最后者由 `@deepseek-ai/dsh-client-ui-responsive` 提供，`useMediaQuery` 让系统减弱动画时同步释放旧图层，避免恢复动效后重播。
- 现场确认以下为 `platform: web` 的包，均以 `@deepseek-ai/` 为前缀：第一阶段仅声明 `dsh-client-ui-conversation`；其余相关目标是 `dsh-client-ui-slots`、`dsh-client-locale`、`dsh-client-ui-theme`、`dsh-client-ui-plugin-manager`、`dsh-client-ui-settings`、`dsh-client-ui-session`、`dsh-api-session-controller`、`dsh-client-ui-commands`、`dsh-client-ui-sidebar-right`、`dsh-api-remotes` 和 `dsh-client-connection`。按阶段选用，选配右栏服务缺失时仍应能打开对话框。服务通过 `ctx.get` 判空或 Cordis `inject` 取得，不把包名当服务名。
- 当前已启用 **dsh-context 0.98.0**（`include:dsh-context`），其说明明确使用 `/context`，且实际在配置与右栏标题注册 `dsh-context`。保留它、原生占用率、`pixel-whale` 和用户已有的热力图。第四阶段使用 **`/ds-context`** 和独立的类型、注册 id、语言命名空间与投影键。不读私有存储、不挂接它的 RPC，不假设其可选的 `contextTimeline` 等键存在。
- 归属核对：本机 `dsh-context` 的 `package.json:105` 和 `LICENSE:1–3` 是 **Apache-2.0**，不是需求文字中的 MIT；不照抄错误许可。后续 README 将区分启发来源、角色概念和四张用户提供的图像，不凭概念署名推断素材的再发行许可。此包设置为 `private`，第一阶段不分发壁纸。

## 2. 已验证的 UI 扩展点

来源：当前页面 `Slots.listSubTree` 容器树及逐项 `selected.catalog`；配合同版 `dsh-client-ui-conversation/README.zh.md:74–77`、`dsh-client-ui-sidebar-right/README.zh.md:80–95`、`dsh-client-ui-commands/src/client/contract.ts:72–109,129–145`、`dsh-client-ui-plugin-manager/src/client/slot-contract.ts:26–32,171–182,204–210`。本版是 `ctx.slots`，并非名为 `runtimeSlots` 的对象。

| 功能 | 确切注册点 | 使用和生命周期 |
| --- | --- | --- |
| 最小挂载探针 | `conversation.composer.dock`，session / list | 第一阶段 `id: dsh-chan-wallpaper-context.mount, order: 5`，只返回 `null`。保留 `activity` (0) 和 `usage` (1)。第二阶段移除探针，不做第二个 HUD。 |
| 首页 / 新建与聊天 | `conversation.hero.frame`，root / hoc | 同一层 `id: dsh-chan-wallpaper-context.frame`，不覆盖已有 `pixel-whale`。`hero: true` 仅指独立空白首页；其余含嵌入会话都不画人物。始终仅渲染一次 `children`，以 Fragment 或 `display:contents` 保持滚动区为直接 flex 子项，不能把首页开关做成重挂载。 |
| 状态胶囊 | `conversation.session.header.utilities`，session / list | 已启用 `dsh-chan-wallpaper-context.hud` (order 0)，与 `session-panel` (-10)、`schedule-catalog` (-5) 共存。读取 `sessionId`、`useProjection`、`useChat`、`useTheme`；缩窄先折叠文字。不替换 single 类型的 corner 或模型选择器。 |
| 插件设置 | `plugins.bundle.config`，root / keyed | `key: dsh-chan-wallpaper-context`，插件包详情页 `view: 'page'`；`form` 可能缺失。`plugins.row.config` 是独立行的配置页，键格式 `包名#行ID`，不要重复注册。 |
| 常规设置中的首页壁纸 | `settings.general.item`，root / list | `id: dsh-chan-wallpaper-context.wallpaper, order: 10.5`，紧跟 `appearance` (10)，位于 `font-size` (11) 之前。没有 `settings.general.group.appearance.item`，不替换原生外观选择。 |
| 右栏检查器 | `sidebar.right.pane.tab`，session / keyed | 先 `ctx.sidebarRightTabs.register({id,kind,title})` 注册页类型，`id: 'dsh-chan-wallpaper-context/inspector'`，`kind: 'deepseek-chan-context'`。内容 `key` 必须等于 **id**；`ctx.sidebarRight.openTab(kind)` 按 **kind** 打开。`useTabInfo().tab` 提供 visible、signal、actions。可选标题为 `sidebar.right.pane.tab.title`，同 key。 |
| 命令及备用对话框 | `ctx.commandUi.register`，**不是插槽** | `{name:'ds-context', available, label, description, ui:{kind:'action',run(session){…}}}`，不带前导斜杠，不提交模型请求；和点击 HUD 共用入口。没有右栏则用 `useDocumentPortal` 在对应文档显示可关闭的对话框，支持 Escape、焦点约束和归还。`conversation.chat.commandview` 只渲染命令记录。 |

注册模式是 `ctx.slots.inject(key, () => ctx.slots.register(options, Component))`，回调返回 disposer。组件外的主题、注册、订阅与定时器归当前 `ctx.effect` / `ctx.on`；组件内的 effect 在卸载时清理。不要查询其它插件 DOM、修改宿主节点或替换 `main.conversation`。首页根有独立堆叠上下文，负 z-index 适合背景；聊天根不保证隔离，不给宿主浮层增加新的堆叠边界。装饰一律 `aria-hidden`、`pointer-events:none`。

## 3. 主题、设置、壁纸（第二阶段实现）

无插件覆盖时 `Theme.listTokens` 返回以下 14 项，均需 **light 和 dark 成对**。宿主两列是 `dsh-client-ui-theme/src/styles/design-platform.css:4–174,177–329,331–481` 的声明默认值，不是当前各插件叠加后的采样；`N` 表示 `--dsw-static-neutral-bluish-` 的后缀。最后两列为实现值。为确保强制模式与宿主明暗不一致时仍有配套的前景和底色，另覆盖了该版本样式表及 `shiki.css` 中的输入框、菜单、按钮、代码和差异等配套变量；完整清单见 `src/client/theme.ts`。不更改系统或宿主明暗偏好。

| CSS 自定义属性 | 宿主浅色 | 宿主深色 | Mist | Abyss |
| --- | --- | --- | --- | --- |
| `--dsw-alias-bg-base` | N00 | N950 | `#C4CDDB` | `#1B1C20` |
| `--dsw-alias-bg-layer-1` | N00 | N875 | `#D8DFE9` | `#212329` |
| `--dsw-alias-bg-layer-2` | N00 | N850 | `#D8DFE9` | `#212329` |
| `--dsw-alias-bg-overlay` | N150 | N700 | `#D8DFE9` | `#212329` |
| `--dsw-alias-border-l1` | 黑 4% | 白 6% | `#355FA83A` | `#C8D0E01A` |
| `--dsw-alias-border-l2` | 黑 10% | 白 12% | `#355FA850` | `#E2C07D26` |
| `--dsw-alias-brand-primary` | N1000 | N50 | `#3B71DC` | `#3D6CD4` |
| `--dsw-alias-label-primary` | N1000 | N50 | `#262D40` | `#C6C8CE` |
| `--dsw-alias-label-secondary` | N700 | N300 | `#454F65` | `#A3AAB8` |
| `--dsw-alias-state-error-primary` | red-600 | red-400 | `#C94A5A` | `#DE6E6A` |
| `--dsw-alias-state-idle-primary` | neutral-300 | neutral-600 | `#454F65` | `#A3AAB8` |
| `--dsw-alias-state-success-primary` | green-500 | green-500 | `#1F8A62` | `#53B986` |
| `--dsw-alias-state-warn-primary` | amber-500 | amber-500 | `#B87D14` | `#DFB864` |
| `--dsw-specific-sidebar-fill` | N50 | N900 | `#C6CFDD` | `#1C1D22` |

- 从 `useTheme(s => s.active.colorScheme)` 或 `ctx.theme.getTheme().active.colorScheme` 取实际明暗；`preference` 也可以是 `system`。仅 `ctx.theme.overrideTokens('dsh-chan-wallpaper-context', { [token]: { light, dark } })` 添加可撤销层；切换时替换同源层，清理时调用 disposer。跟随模式用两套值，强制模式两侧映射到同一套，不写用户全局 `setTheme` 偏好。`theme/change` 也会由 override 自身触发，禁止反馈循环。macOS 侧栏还有透明混色（同文件 493–517），需另查实绘。
- WCAG 预检只针对纯色：主文字/底色对比 Mist 8.55:1、Abyss 10.18:1；次文字分别 5.12:1、7.30:1。指定蓝色分别仅 2.86:1、3.48:1，Mist 警告色仅 2.19:1。不能把强调色直接作为普通字号正文。辅以高对比文本、边界和形状，复测宿主按钮、焦点、壁纸最亮处与浮层；这些数字不是 900/1440 px 的实绘验收。
- Host `Config` 已声明六个顶层 `.volatile()` 字段 `themeMode: follow-host | dark | light`、`avatarMode: girl | child | auto`、`wallpaperScheme: follow-theme | light | dark`、`wallpaperOpacity: 0.5…1`、`reduceMotion`、`showHud`，默认跟随、自动（当前为 Child）、壁纸跟随主题、0.9、关、开。HUD 开关仅保留偏好，第四阶段再增加 `showCaptions`。Client 不导出 Config；`apply(ctx,config)` 接收 `.get()/subscribe()` 引用。
- **实装修正**：包页实际只传 `view:'page'`，不能依赖可选的 `props.form`。用 `ctx.configForms.get('dsh-chan-wallpaper-context')`，不是带 `include:` 的加载 id。订阅 `form.getSnapshot()`，仅在 `ready`、可写且修订明确时提交 `await form.mutate([{op:'set',path:[field],value},…], draft.revision)`。只交变更字段，拒绝或异常保留草稿；冲突需用户重载，不擅自覆盖。订阅解绑但不释放共享 form。见 `dsh-client-ui-plugin-manager/src/client/PluginManagerPage.tsx:895–900`、`dsh-timeline/src/client/index.ts:99,119–163`、`dsh-client-ui-settings/src/client/config-form-types.ts:8–55`、`dsh-client-modules/src/client/synced-config.ts:33–45`。
- 素材目录 `assets/wallpapers/`。四张原件均为 2336×1752，逐张检查并用 `cwebp -q 85` 转出同尺寸静态 WebP，原件校验不变。`home-girl-dark` 2,530,896 → 379,396 B，`home-girl-light` 2,081,532 → 266,428 B，`home-child-dark` 2,458,927 → 353,838 B，`home-child-light` 2,020,433 → 230,612 B。合计 **9,091,788 → 1,230,274 B**（−86.47%）。
- 第二阶段构建复制到 `lib/assets/`，文件名 `<stem>-<内容 SHA-1 前 12 位>.webp`，`exports["./assets/*"]="./lib/assets/*"` 并把 `lib/assets` 纳入 `files`；通过 factory 的 `require.asset('plugins/dsh-chan-wallpaper-context/assets/…')` 解析。避免绝对 URL、内嵌全部大图或用原名覆盖 immutable 缓存。依据 `dsh-client-modules/src/assets.ts:13–90`。
- 人物偏右，Girl 眼部比 Child 高；`cover` + 右中锚定在 16:9 时上下各裁 12.5%，需检查超宽窗口的眼部位置。仅首页加载当前图；新图解码后双层透明度过渡，失败保留纯色或上张，运动减弱设置和系统偏好取并集。左下渐变延伸到中部，保留输入框和原有控件。非首页只用无人物的低对比轨道。

## 4. Host → Client 数据契约（第三阶段已实现，第四阶段继续扩展）

**已确认的运行时接口。** `Service.listService('sessionProjections')`：在 Host 硬注入 `sessionProjections`，`await ctx.sessionProjections.register({key,stateVersion,stateSchema,init,apply,wire:{viewSchema,view,summary:false}})`，返回的 handle 有 `stateOf(session)`、`readerFor(session)` 和异步 `dispose()`。`init(header,inheritedEventCount)` 和 `apply(state,event)` 是纯同步转换；状态使用可校验 JSON（Zod），无变化返回旧引用，语义变化提升 `stateVersion`。只读投影，不向 prompt、收件箱或会话日志写入任何内容。

- `getProjections(sessionOrData, keys)` 返回同一切点 `{asOfSeq,values,meta,error?}`，`meta[key].error` 表示统计停在已接受前缀；缓存读取 `getProjectionsFromCache(header, keys)` 可能过时或缺失。`onChanged` / `onEventChanged` 仅通知可见投影的变化，不是完整事件流。不要在纯 `apply` 中再查询其余投影或凭增量通知重建历史。
- 现有 `tokenUsage` 为全会话累计，`contextPressure` 和 `contextBreakdown` 是当前会话视图，后两者不随列表摘要发送。`useProjection(key[,selector,eq])` 在没有基线时返回 `undefined`；`useSession(s=>s.running)` / `blank` 只表示生命周期，不能取 token。`ctx.sessions.refreshProjections(sessionId)` 可按需刷新，不轮询。root 的 `hero.frame` **没有** `useProjection`：通过会话级订阅发布最小头像状态，按当前会话分隔并在卸载时撤销；无会话默认 Child。
- `summary:false` **只排除会话列表**，并不让详情变成惰性数据。已注册只读投影 **`deepseekChanHudV1`**（Host：`src/host/fold.ts` + `src/host/projection.ts`），`wire.view` 返回固定体量数值摘要；最近事件和状态只在 Host。没有第二套传播详情的投影，也没有向 Session 追加事件。

### 统计口径和缺失行为

1. **占用**：与内置 `contextOccupancy` 一致，`usedTokens = projectedTokens ?? pressureTokens`。前者是下次请求估计，后者是最近一次 prompt 实报（未缓存输入 + 缓存读 + 缓存写，不含输出）。`contextLimit` 取最新 `request/context.contextWindow`，不是输出上限；切模型时两值非原子。数据不足用 `null`，不得假设 128K 或把无样本写成 0%。`utilizationPct = 100 × usedTokens / contextLimit`，仅显示环截顶；`freeHeadroom = max(0, limit − used)`。阈值按未经四舍五入的值判断：小于 60 蓝、60–85 含边界为琥珀、超过 85 或刚完成压缩为珊瑚。
2. **缓存和成本**：`tokenUsage` 四桶互斥：`uncachedInputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens`。命中率为累计读量除以累计三类输入之和（0–1），不是各轮百分比的算术平均。未报告缓存与实报 0 不等价；内置会把缺失归零，故需从结算记录保留覆盖标记。优先 `assistant/message.data.usage`，否则取 message/attempt 最后一个 usage chunk；同 turn/step 的后一个样本替换，`llm/retry-started` 后另计。`reasoningTokens` 已含在输出内。没有统一价目；按路由、币种及版本计算，未知返回 `null`，不报虚构账单。`turnCount` 对齐 `sessionStats.turns`，有 `step/end` 的不同轮各算一次。
3. **构成**：内置 `contextBreakdown` 只提供启发式 `systemTokens`、`toolsTokens`、`messageTokens`，不保证和占用相等。Host 才能进一步按保留消息及 block 区分 system（含 developer）、tools（工具定义）、user、assistantReasoning、assistantAnswer（含调用块）、toolResults，另列 freeHeadroom。按整数展示并标注估算/部分覆盖；不强摊差额、不承诺提供商未报告的逐类精确数。为替换保留固定容量的 seq 分类索引，超窗标 `partial`。
4. **事件**：只解释持久事件，不把类型名当作 `ctx.on` 的独立事件。`compaction/summary` 与紧邻的 `user/message` replace 配对，并以同 id 无错误的 `compaction/end` 确认成功；`compaction/prune` 配紧邻的 `tool/result` replace。核对 `shadowedRange`，净变化约为新消息估价减 `shadowedTokenCount`，不能把原价当作净节省。`agent/inbox/spliced` 只代表队列变更，`inject` 需有明确已提交来源；`switch` 比较连续 `request/header.data.header.config` 的 provider/model，排除首条、仅调推理档位和待用选择。无法归因的 delta 用 `null`。Web 根行的 compaction/pruner 为 inactive，但会话预设可隔离装载，两者不矛盾。
5. **自动头像**：第二阶段 auto 默认 Child；第三阶段活动推理或占用 ≥40% 时用 Girl，空白无样本或低负载用 Child。真实推理参考 `agent/assistant-stream` 的 `chunk` 帧开始/结束及 `reasoning-delta`，仅维护瞬态布尔值，终止、取消、卸载时清理。不能从 `running` 或选了高档推理直接判定正在推理。活动聊天仍不画人物壁纸。

### 已实现的摘要与界限

默认摘要为 `{key, version, usedTokens, contextLimit, utilizationPct, cacheHitRate, turnCount, estimatedCost, costCurrency, categories, pressure, compactPulse, lastCompactAt, coverage, route}`，未知数值用 `null`。`coverage` 分别标记占用、类别、缓存和成本的完整度。状态只保留最近 64 个事件轮次、128 个事件和 512 个 surface 节点摘要；不保留消息、推理文字、工具参数或图片。Host 状态与 `stateSchema`/`viewSchema` 均以 JSON 友好方式校验；`ctx.effect` 随插件纤维释放投影。客户端 `live.ts` 只保存当前 HUD 的会话 id、占用率和活动推理布尔值，用于 root Home 的 Auto；离开会话时清除。

第四阶段：仅在检查器可见时请求本包拟建的只读、会话授权 Remote，入参 `{sessionId, cursor?, limit<=32}`，返回 `{asOfSeq, categories, turns, events, nextCursor?}`，不得外泄原始消息。先核查网关权限及装配，不能假定动态运行器的 `host.call` 在持久包也可用。Host 可 `ctx.sessionQuery.observeSession(id,{signal,projectionMode:'none'})` 取得读取租约，读取 `data.getState` 或按 `readEvents(from,toExclusive)` 有界补读，`finally` 释放租约；禁用同步全日志接口。关闭面板或切换会话中止请求并忽略旧响应。

**可复查出处**（相对本版 `@deepseek-ai/` 安装目录）：`dsh-token-meter/src/{projection.ts:9–79,usage-projection.ts:77–213,surface-projection.ts:64–96,index.ts:102–127}`；`dsh-client-ui-conversation/src/client/context-occupancy.ts:15–25`；`dsh-client-ui-session/src/client/index.ts:135–168`；`dsh-api-session-controller/src/client/{contract/snapshot.ts:68–95,sessions/projection-store.ts:29–57}`；`dsh-session-stats/src/projection.ts:176–207`；`dsh-agent/src/{types.ts:103–123,runtime-types.ts:154–188}`；`dsh-compaction/src/types.ts:17–90`；`dsh-web-app/cordis.patch.yml:592–601,664–678` 与 `presets/cordis.patch.yml:65–81`；`dsh-session/src/session.ts:71–107`；`dsh-session-query/src/observation.ts:16–60`。

## 5. 分阶段文件布局与验收

下列阶段为增量，后续阶段也更新已有入口、清单、构建及对应语言词条。

1. **挂载**：`PROMPTS.md`（原文件）、`DESIGN.md`、`.gitignore`、`package.json`、`package-lock.json`、`cordis.patch.yml`、`tsconfig.json`、`build.mjs`、`icon.svg`、`locale/{en,zh}.json`、`src/{host,client}/index.ts`、`test/bundle.test.mjs`、`assets/wallpapers/home-{girl,child}-{dark,light}.{jpg,webp}`。产物 `dist/{host,client}.js`。
2. **主题**：新增 `src/types.ts`、`src/host/config.ts`、`src/client/{theme.ts,Frame.tsx,Settings.tsx,theme.css,settings.css,assets.d.ts}`、`test/theme.test.mjs`、`NOTICE.md`，替换 `icon.svg`，生成 `lib/assets/home-{girl,child}-{dark,light}-<rev>.webp` 和 `dist/THIRD-PARTY.txt`。检查首页、聊天、减弱动画、保存和禁用清理。
3. **遥测（0.3.0 已完成）**：新增 `src/host/{fold.ts,projection.ts,pricing.ts}`、`src/shared/telemetry.ts`、`src/client/{live.ts,Hud.tsx,hud.css}`、`test/{fold,thresholds}.test.mjs`。Host 维护占用、四桶累计、缓存覆盖、费用估算、七类估算、事件环与模型切换；HUD 读 `useProjection('deepseekChanHudV1')`、`useChat(...partial...)` 和共享配置，root Home 通过 `live.ts` 接入 Auto。
4. **检查器**：新增 `src/host/details.ts`、`src/client/{Inspector.tsx,commands.ts,captions.ts,inspector.css}`、`test/{details,lifecycle}.test.mjs`、`README.md`、`README.zh.md`。验证按需读取、过滤、命令、键盘操作、两种宽度及明暗模式、停用重启与资源释放。

### 第一阶段实测与复验

项目目录下运行 `npm ci --ignore-scripts`、`npm run typecheck`、`npm run build`、`npm test`、`npm pack --dry-run --ignore-scripts`。本机首次使用离线安装生成锁文件。Host/Client 均通过 `node --check`，两项包测试通过，`xmllint --noout icon.svg` 通过，预打包包含七个运行与元数据文件。无运行时 npm 依赖，无安装脚本。

用插件管理器安装本地目录，返回 `application: applied`、`enabled: true`、`warnings: []`、包管理器退出码 0；底层 pnpm 另有未指明归属的 peer dependency 提示。Host `Config.listConfigs(entry='include:dsh-chan-wallpaper-context')` 可查，`status: absent` 指尚未导出 Config。当前连接的 `conversation.composer.dock` 从 `activity, usage` 变为 `activity, usage, dsh-chan-wallpaper-context.mount`，三者 `active:true`。已核对安装链接、双语元数据与图标，当前会话输入框及既有统计仍可见。没有构建监听器；后续改动须重建并按管理器指引重组、重新验收，不能假定自动刷新。

第一阶段未直接观察 Console，用户随后明确要求继续第二阶段；挂载记录不作为零错误证明。

### 0.2.1 补充：外观下方直接换壁纸

`src/client/WallpaperRow.tsx` 和 `wallpaper-row.css` 在「设置 → 常规 → 外观」下方提供四张本地预览图。点图固定人物和壁纸明暗，不改 `themeMode` 或系统外观；重新勾选「跟随主题」只让壁纸明暗随界面变化，保留人物。旧配置未指定 `wallpaperScheme` 时与 0.2.0 行为一致。`src/client/preferences.ts` 通过同一共享表单按修订号提交有变更的字段。插件详情页仍支持草稿、预览和手动保存。明暗不一致时加强首页中央的文字衬底。

实测 `settings.general.item` 的新项已激活，顺序为语言、外观、首页壁纸、字号。Host 配置已热加载，四个资源在当前 Web 服务返回的字节与原文件一致。类型检查、构建、13 项测试和打包检查通过。未代替用户在会话窗口内打开设置并写入偏好，实际点击和重开后回显仍需确认。

### 0.2.0 第二阶段实测与待验项

- `npm run typecheck`、`npm run build`、双端语法、图标 XML、`npm test`（9 项）和 `npm pack --dry-run --ignore-scripts` 通过。18 种组合是对两种宿主配色 × 三种主题选择 × 三种角色选择的自动化逻辑检查，不代表 18 次实机操作。当前本机 Web 服务四个资源路径均返回 200、`image/webp` 且内容逐字节一致。
- 既有链接通过 `set_plugin(enabled:true)` 重组。Host 返回五项 volatile schema，无诊断。真实客户端中 `dsh-chan-wallpaper-context.frame` 与 `pixel-whale` 共存；`plugins.bundle.config` 独立使用包名。停用后两个注册项撤销、主题令牌恢复基础 14 项；重新启用后两项各出现一次。保留启用状态。
- 目检实际 Mist 聊天页：无人物，左右有轨迹，正文、原有统计、输入框及按钮可见。当前只有正在对话的窗口，未操作它跳转或打开开发者工具。**仍需实机复核**：插件页的头像与设置、保存后重开、首页与深色模式、切换和动态效果、Console 新增错误。建议先在「插件 → DeepSeek-chan 鲸鱼娘」选深渊 + 少女并保存，查看新会话和聊天，再试薄雾 + 幼年，最后恢复偏好。按 F12 查看 Console，无需执行任何脚本。

### 0.3.0 第三阶段实测

- `npm run typecheck`、`npm test`（28 项）、`npm run build`、Host/Client `node --check` 全部通过。覆盖：空会话未知值、消息/工具/推理分类、缓存加权命中、缺失缓存与容量、同 step 替换与 retry 追加、stream usage 回退、compaction/prune 替换与脉冲、injected/switch 派生、64 轮/128 事件/512 节点窗口、已知/未知路由费用、压力与 Auto 阈值、live 会话所有权清理。
- 当前桌面 profile 的插件管理器返回 `application: applied`。`Config.listConfigs` 为 `schema`；`conversation.session.header.utilities` 有 `session-panel`、`schedule-catalog` 与 `dsh-chan-wallpaper-context.hud`（order 0），三者为 active；`settings.general.item` 中壁纸入口仍位于外观和字号之间。
- 真实界面：标题栏 HUD 显示环形占用、`used / limit`、百分比、缓存命中、形象/主题快捷按钮。三次只读观测依次为 `532,887 / 1,048,576 · 51% / 缓存 96.8%`、`538,744 / 1,048,576 · 51% / 缓存 96.9%`、`541,342 / 1,048,576 · 52% / 缓存 97.0%`；与原生 composer 的缓存命中 97% 相符，说明 Host 投影 → Client 推送随真实会话更新。占用超过 40% 时 Auto 在 HUD 中显示为「少女」。
- 停用后 HUD 槽被移除、Host Config 为 inactive，重新启用后 HUD 槽恢复 active，数值继续随会话推进。未代用户实际点击快捷形象/主题按钮，也未读 Console；完整 1440/900 宽度、深色壁纸实绘与 Compact 检查器留待第四阶段 QA。

### 0.4.0 第四阶段：内嵌 dsh-context 与同步更新

- **固定上游**：`packages/dsh-context` 内嵌 `dsh-context v0.98.0` 源码（tag `v0.98.0`，commit `c17673f1d6d7ef5767690dcc53f4fcfab72d409a`），保留 Apache-2.0 全文、原作者署名与 `NOTICE-dsh-deepseek-chan.md`。嵌套包改名为 `@local/dsh-deepseek-context`，版本 `0.98.0-dschan.1`，避免与 profile 原 `dsh-context` 同名冲突。
- **嵌套挂载**：我们的 [cordis.patch.yml](cordis.patch.yml) 同时插入 `dsh-chan-wallpaper-context` 和 `dsh-deepseek-context` 两个 Host/Client 行。根 `package.json` 以本地 `file:./packages/dsh-context` 依赖声明子包；用 `corepack pnpm install --ignore-scripts` 安装后，加载器从根包 `node_modules/@local/dsh-deepseek-context` 解析。`plugins.bundle.config` 中已同时出现我们的设置卡和内嵌上下文配置卡。
- **深度联动**：`src/client/Hud.tsx` 的占用环形按钮调用 `ctx.get('sidebarRight').openTab('dsh-context')`，打开的正是内嵌上游的右侧上下文面板；面板保留 Token/耗时统计、当前上下文、时间线、事件、浏览器及 Fleet，并通过我们已有的主题覆盖层自动使用 Abyss/Mist 配色。`packages/dsh-context/src/client/styles/deepseek-chan.css` 进一步统一圆角卡片、强调竖线、胶囊控件、弹窗、提示和滚动条。上游同时注册 `/context` 与别名 `/ds-context`，两个入口打开同一模态。
- **替换原插件**：原独立 `dsh-context` bundle 已通过 `plugin_manager set_bundle(enabled:false)` 停用，Host Config 中不再出现 `dsh-context`；内嵌 `@local/dsh-deepseek-context` 的 Config 状态为 `schema`。打开右侧上下文后，面板显示 `642.8k / 1.0M · 61.3%`，与 HUD 的 `643k / 1M · 61%` 一致，证明两者共用同一会话上下文状态。验证后已关闭面板并将原侧边栏恢复原状。
- **同步更新**：`npm run update:ds-context -- --tag v0.98.0` 会从上游 tag 克隆到 `.tmp`、应用 `patches/dsh-context/deepseek-chan.patch`、写入嵌套包名/版本/NOTICE 信息、离线优先安装依赖、构建、校验产物，再替换 `packages/dsh-context` 并运行根项目 typecheck/test/build；失败自动恢复旧包。`--check` 只验证候选不改安装，默认 tag 为最新稳定 `vX.Y.Z`。本次已真实完整执行更新及根项目 29 项测试；`upstream.lock.json` 记录上游 tag/commit、补丁哈希、构建产物哈希与同步时间。
- **限制**：若未来上游改动与我们的 UI/集成补丁冲突，更新脚本会保留候选工作区并停止，不会盲目覆盖已安装插件；届时需人工合并补丁后再更新。当前已完成 HUD 点击打开内嵌面板与 Mist 实绘核验；深色主题、1440/900 宽度、完整键盘/控制台 QA 仍待做。未提交 git commit。

### 0.5.0 改名与状态文案

- 项目目录、`package.json`、`cordis.patch.yml` 行 id、客户端模块 id、主题/语言/配置命名空间、素材 URL 与双语标题统一改为 **`dsh-chan-wallpaper-context`**。旧 bundle `dsh-deepseek-chan` 已从 profile 移除，新 bundle 通过插件管理器重新安装；旧独立 `dsh-context` 仍保持停用。
- 新增第七项 Host volatile 配置 `showCaptions`（默认 `true`），在插件设置卡可开关。首页左上角与 HUD 悬停/聚焦时显示 EN/简体中文状态文案，根据真实上下文状态派生：新会话、缓存命中 ≥90%、压力偏高/警告、刚压缩、平静。
- 依赖改用根 `pnpm-lock.yaml` 管理嵌套本地包；更新脚本在替换子插件后运行 `corepack pnpm install --force` 刷新本地包，再执行 typecheck/test/build。`npm run typecheck`、`npm run build`、30 项测试通过。
- 新增 [README.md](<README.md>) 与 [README.zh.md](<README.zh.md>)，包含安装、配置、同步更新、署名和限制。改名后首次切换部分客户端注册可能要求重启 DSH（`restart-required` / `package-moved`）；本会话未强制重启用户应用。
