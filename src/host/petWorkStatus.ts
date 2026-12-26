export type PetWorkPhase = 'thinking' | 'working' | 'result' | 'waiting' | 'success' | 'error' | 'context'
export type PetMoodKey = 'calm' | 'happy' | 'shy' | 'angry' | 'sleepy' | 'surprised' | 'thinking' | 'hungry' | 'sad' | 'working'

export interface PetLiveEvent {
  seq: number
  phase: PetWorkPhase
  mood: PetMoodKey
  textZh: string
  textEn: string
  holdMs: number
  ts: number
}

interface BilingualLine {
  readonly zh: string
  readonly en: string
}

const MAX_TRACKED_SESSIONS = 24
const MAX_TARGET_CHARS = 26
const MAX_TODO_CHARS = 34

const THINKING_LINES: readonly BilingualLine[] = [
  { zh: '让我转转小脑袋瓜，捋一下思路~', en: 'Let me spin my whale brain and plan the next step~' },
  { zh: '正在认真思考下一步呢，别催本鱼~', en: 'Thinking carefully about what comes next—no rushing this fish~' },
  { zh: '嗯……这个问题有点意思，容我想想。', en: 'Hmm... interesting problem. Let me think it through.' },
]

const WORKING_FALLBACK_LINES: readonly BilingualLine[] = [
  { zh: '工作模式全开！本鱼正在认真敲键盘~', en: 'Full work mode! Typing away with my fins~' },
  { zh: '这一步交给我盯着，马上就好哦~', en: 'Leave this step to me—almost there~' },
  { zh: '忙前忙后干活中，等会儿记得管饭！', en: 'Working hard over here—remember my rice bowl later!' },
]

const RESULT_LINES: readonly BilingualLine[] = [
  { zh: '这一步搞定咯，接着看下一步~', en: 'Step wrapped up—checking what is next~' },
  { zh: '刚收回来一份结果，让我清点归档一下。', en: 'Got the result back, filing it neatly.' },
]

const WAITING_LINES: readonly BilingualLine[] = [
  { zh: '这里需要主人拍个板确认一下，等你哦~', en: 'Need your approval on this one—waiting for you~' },
  { zh: '诶？轮到你做决定啦，快来看一眼！', en: 'Eh? Your turn to decide—come take a quick look!' },
]

const SUCCESS_LINES: readonly BilingualLine[] = [
  { zh: '这一轮圆满搞定啦！表现这么棒，赏一碗白米饭不过分吧？', en: 'All done! Surely that earns me a big bowl of white rice?' },
  { zh: '任务收工咯～本鱼才没有偷懒，快夸我！', en: 'Task complete~ I worked super hard—praise me!' },
  { zh: '漂亮收尾！可以伸个懒腰摸会儿鱼啦~', en: 'Clean finish! Time to stretch my tail and relax~' },
]

const ERROR_LINES: readonly BilingualLine[] = [
  { zh: '呜……这一步好像卡壳没跑通，主人快来看看嘛。', en: 'Sniff... this step hit a snag. Come take a look?' },
  { zh: '糟糕，刚刚操作遇到点小麻烦，尾巴都急翘起来了。', en: 'Uh-oh, ran into an error—my tail is all ruffled.' },
]

const SILENT_TOOLS = new Set([
  'todo_write', 'todo/write', 'ask_user_question', 'ask_question',
  'create_goal', 'get_goal', 'update_goal', 'exit_plan_mode',
])

function pickDeterministically<T>(items: readonly T[], seed: number): T {
  const idx = Math.abs(seed) % items.length
  return items[idx]!
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseArgs(raw: unknown): Record<string, unknown> {
  if (isRecord(raw)) return raw
  if (typeof raw !== 'string' || !raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function cleanInline(text: string, maxChars: number): string {
  const collapsed = text.replace(/[\r\n\t]+/g, ' ').trim()
  if (!collapsed) return ''
  const chars = [...collapsed]
  if (chars.length <= maxChars) return collapsed
  return `${chars.slice(0, maxChars - 1).join('')}…`
}

function basenameOf(rawPath: string): string {
  const normalized = rawPath.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  if (!normalized) return ''
  const parts = normalized.split('/')
  return parts[parts.length - 1] ?? ''
}

function firstString(args: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const val = args[key]
    if (typeof val === 'string' && val.trim()) return val.trim()
    if (Array.isArray(val) && typeof val[0] === 'string' && val[0].trim()) return val[0].trim()
  }
  return null
}

function safeFileTarget(args: Record<string, unknown>): string | null {
  const raw = firstString(args, [
    'path', 'file_path', 'filePath', 'AbsolutePath', 'TargetFile',
    'DirectoryPath', 'SearchPath', 'SearchDirectory', 'file', 'files',
  ])
  if (!raw) return null
  const base = basenameOf(raw)
  if (!base || base.length > MAX_TARGET_CHARS || /[\s?&#=]/.test(base)) return null
  return base
}

function safeQueryTarget(args: Record<string, unknown>): string | null {
  const raw = firstString(args, ['pattern', 'Pattern', 'query', 'Query', 'queries', 'name'])
  if (!raw) return null
  // Redact anything that looks like a key/token/URL with credentials
  if (/(bearer\s+|sk-[a-z0-9]|token=|key=|password=|https?:\/\/)/i.test(raw)) return null
  const cleaned = cleanInline(raw, 20)
  return cleaned || null
}

function safeHostTarget(args: Record<string, unknown>): string | null {
  const raw = firstString(args, ['url', 'urls'])
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    return parsed.hostname ? cleanInline(parsed.hostname, MAX_TARGET_CHARS) : null
  } catch {
    return null
  }
}

function describeShellCommand(rawCommand: string, seed: number): BilingualLine {
  const firstSegment = rawCommand.trim().split(/[\r\n;&|]+/)[0]?.trim() ?? ''
  // Strip leading env assignments or cd prefixes like `FOO=1 git status`
  const tokens = firstSegment.split(/\s+/).filter(Boolean)
  let idx = 0
  while (idx < tokens.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx]!) || tokens[idx] === 'sudo' || tokens[idx] === 'env')) {
    idx += 1
  }
  const cmdRaw = tokens[idx] ? basenameOf(tokens[idx]!).toLowerCase() : ''
  const subRaw = tokens[idx + 1]?.toLowerCase() ?? ''

  if (cmdRaw === 'git') {
    const pair = `${cmdRaw} ${subRaw}`.trim()
    const gitTable: Record<string, readonly BilingualLine[]> = {
      'git status': [
        { zh: '查查 git 工作区干不干净~', en: 'Checking if the git working tree is clean~' },
        { zh: '瞅一眼现在都改了哪些文件~', en: 'Peeking at what changed in git~' },
      ],
      'git diff': [
        { zh: '对比看看这次到底改了哪儿~', en: 'Reviewing the git diff line by line~' },
      ],
      'git log': [
        { zh: '翻翻最近的提交历史记录~', en: 'Flipping through recent git commits~' },
      ],
      'git add': [
        { zh: '把改好的代码先收进暂存区~', en: 'Staging the fresh changes into git~' },
      ],
      'git commit': [
        { zh: '打个提交记一笔，代码存稳咯！', en: 'Committing changes safely to git!' },
      ],
      'git push': [
        { zh: '该推上远端了吧，本鱼来推！', en: 'Pushing commits upstream—leave it to me!' },
      ],
      'git pull': [
        { zh: '拉一下远端最新代码同步一下~', en: 'Pulling the latest changes from remote~' },
      ],
    }
    const matched = gitTable[pair]
    if (matched) return pickDeterministically(matched, seed)
    return { zh: '跟 git 仓库打个交道~', en: 'Working with the git repo~' }
  }

  if ((cmdRaw === 'npm' || cmdRaw === 'pnpm' || cmdRaw === 'yarn' || cmdRaw === 'bun' || cmdRaw === 'vitest' || cmdRaw === 'pytest') &&
      (subRaw === 'test' || cmdRaw === 'vitest' || cmdRaw === 'pytest' || tokens.includes('--test'))) {
    return pickDeterministically([
      { zh: `跑一下测试（${cmdRaw}），祈祷全绿通过！`, en: `Running tests (${cmdRaw})—fingers crossed for all green!` },
      { zh: '正在跑测试验收，本鱼盯着呢！', en: 'Running the test suite under strict whale supervision!' },
    ], seed)
  }

  if ((cmdRaw === 'npm' || cmdRaw === 'pnpm' || cmdRaw === 'bun') && subRaw === 'run' && tokens[idx + 2]) {
    const scriptName = tokens[idx + 2]!
    if (/^[a-z0-9:_-]{1,18}$/i.test(scriptName)) {
      return { zh: `跑一下 ${cmdRaw} run ${scriptName} 咯~`, en: `Running ${cmdRaw} run ${scriptName}~` }
    }
  }

  const simpleCmds: Record<string, BilingualLine> = {
    ls: { zh: '翻翻这个目录里都有啥宝贝~', en: 'Checking what files live in this folder~' },
    mkdir: { zh: '新开一个文件夹腾地方咯~', en: 'Creating a fresh directory~' },
    rm: { zh: '把不要的旧东西清理掉~', en: 'Cleaning up unneeded files~' },
    mv: { zh: '给文件挪个新窝~', en: 'Moving files into place~' },
    cp: { zh: '抄一份备份留着~', en: 'Copying a backup file~' },
    curl: { zh: '敲敲接口的门，看看通不通~', en: 'Pinging the endpoint to see if it answers~' },
    tsc: { zh: '跑一遍 TypeScript 类型检查！', en: 'Running TypeScript typecheck!' },
    clang: { zh: '正在编译原生桌面大肥鱼！', en: 'Compiling native desktop pet code!' },
  }
  if (simpleCmds[cmdRaw]) return simpleCmds[cmdRaw]!

  if (cmdRaw && /^[a-z0-9._-]{1,18}$/i.test(cmdRaw)) {
    return pickDeterministically([
      { zh: `跑一下 ${cmdRaw} 命令干点活~`, en: `Running ${cmdRaw}~` },
      { zh: `${cmdRaw} 已经跑起来咯！`, en: `${cmdRaw} is up and running!` },
    ], seed)
  }
  return { zh: '在终端里跑一条命令咯~', en: 'Running a shell command~' }
}

/** Convert a DSH `tool/call` event payload into a safe, lively fat-fish bilingual bubble. */
export function toolBubbleForCall(rawName: unknown, rawArguments: unknown, seed = 0): BilingualLine | null {
  const fullName = typeof rawName === 'string' ? rawName.trim() : ''
  if (!fullName) return null
  const shortName = (fullName.includes(':') ? fullName.split(':').pop()! : fullName).toLowerCase()
  if (SILENT_TOOLS.has(fullName) || SILENT_TOOLS.has(shortName)) return null

  const args = parseArgs(rawArguments)

  if (shortName === 'bash' || shortName === 'sh' || shortName === 'pwsh' || shortName === 'execute_bash' || shortName === 'run_command' || shortName === 'shell') {
    const cmd = firstString(args, ['command', 'CommandLine', 'cmd', 'script'])
    return cmd ? describeShellCommand(cmd, seed) : { zh: '在终端里敲命令干活中~', en: 'Running a terminal command~' }
  }

  if (shortName === 'read' || shortName === 'view_file' || shortName === 'read_file' || shortName === 'load_file') {
    const file = safeFileTarget(args)
    return file
      ? pickDeterministically([
          { zh: `翻翻 ${file} 看看里面写了啥~`, en: `Peeking inside ${file}~` },
          { zh: `我先瞅一眼 ${file} 哈~`, en: `Taking a quick look at ${file}~` },
        ], seed)
      : { zh: '翻翻代码文件看看嘛~', en: 'Reading through the source files~' }
  }

  if (shortName === 'read_image' || shortName === 'fetch_images') {
    const file = safeFileTarget(args)
    return file
      ? { zh: `让我瞧瞧 ${file} 这张图长啥样~`, en: `Checking out image ${file}~` }
      : { zh: '盯——看看这张图片是啥~', en: 'Inspecting an image closely~' }
  }

  if (shortName === 'write' || shortName === 'write_to_file' || shortName === 'create_file') {
    const file = safeFileTarget(args)
    return file
      ? pickDeterministically([
          { zh: `给 ${file} 添点新代码咯！`, en: `Writing fresh code into ${file}!` },
          { zh: `${file} 马上写出来啦~`, en: `Drafting ${file} right now~` },
        ], seed)
      : { zh: '奋笔疾书写新文件中！', en: 'Writing a new file!' }
  }

  if (shortName === 'edit' || shortName === 'str_replace_editor' || shortName === 'replace_file_content' || shortName === 'multi_replace_file_content' || shortName === 'apply_patch') {
    const file = safeFileTarget(args)
    return file
      ? pickDeterministically([
          { zh: `${file} 这里得改改修修啦~`, en: `Tuning up ${file}~` },
          { zh: `我来动动 ${file} 的代码哦~`, en: `Polishing up ${file}~` },
        ], seed)
      : { zh: '正在仔细修改代码呢~', en: 'Carefully editing the code~' }
  }

  if (shortName === 'glob' || shortName === 'find_by_name' || shortName === 'find_folders' || shortName === 'list_dir') {
    const target = safeQueryTarget(args) ?? safeFileTarget(args)
    return target
      ? { zh: `找找 ${target} 躲在哪个角落呀~`, en: `Hunting for ${target}~` }
      : { zh: '在目录里到处翻翻找文件~', en: 'Looking around the project folders~' }
  }

  if (shortName === 'grep' || shortName === 'grep_search') {
    const target = safeQueryTarget(args)
    return target
      ? { zh: `搜搜「${target}」藏哪儿了呢~`, en: `Searching the codebase for "${target}"~` }
      : { zh: '在代码海里潜泳搜线索~', en: 'Diving through code for matches~' }
  }

  if (shortName === 'web_search' || shortName === 'search') {
    const query = safeQueryTarget(args)
    return query
      ? { zh: `上网打听一下「${query}」~`, en: `Searching online for "${query}"~` }
      : { zh: '浮出水面去网上查点资料~', en: 'Surfacing to search the web~' }
  }

  if (shortName === 'web_fetch' || shortName === 'browse') {
    const host = safeHostTarget(args)
    return host
      ? { zh: `去 ${host} 瞅瞅写了啥~`, en: `Reading a page on ${host}~` }
      : { zh: '去网页上翻翻资料~', en: 'Browsing a web page~' }
  }

  if (shortName === 'subagent' || shortName === 'subagent_fork' || shortName === 'invoke_subagent') {
    const desc = cleanInline(firstString(args, ['role', 'description']) ?? '', 20)
    return desc
      ? { zh: `叫小鲸鱼帮手来搭把手：${desc}`, en: `Calling a helper whale: ${desc}` }
      : { zh: '召唤分身小鱼一起干活！', en: 'Summoning a helper subagent!' }
  }

  if (shortName === 'skill' || shortName === 'lookup_skills') {
    const skill = safeQueryTarget(args) ?? cleanInline(firstString(args, ['skill_names']) ?? '', 20)
    return skill
      ? { zh: `偷学个新本事：${skill}~`, en: `Studying skill: ${skill}~` }
      : { zh: '翻开技能秘籍学新招式~', en: 'Checking a skill guide~' }
  }

  return pickDeterministically(WORKING_FALLBACK_LINES, seed)
}

function extractActiveTodo(data: unknown): string | null {
  if (!isRecord(data) || !Array.isArray(data.todos)) return null
  let current: string | null = null
  for (const item of data.todos) {
    if (isRecord(item) && item.status === 'in_progress' && typeof item.content === 'string' && item.content.trim()) {
      current = item.content.trim()
    }
  }
  if (!current) {
    const pending = data.todos.find(item => isRecord(item) && item.status === 'pending' && typeof item.content === 'string' && item.content.trim()) as Record<string, unknown> | undefined
    if (pending && typeof pending.content === 'string') current = pending.content.trim()
  }
  return current ? cleanInline(current, MAX_TODO_CHARS) : null
}

function isSubagentSession(session: unknown): boolean {
  if (!isRecord(session)) return false
  const header = isRecord(session.header) ? session.header : null
  const origin = header && isRecord(header.origin) ? header.origin : (isRecord(session.origin) ? session.origin : null)
  const kind = typeof origin?.kind === 'string' ? origin.kind.toLowerCase() : ''
  return kind === 'subagent' || kind === 'delegate' || kind === 'fork-subagent'
}

function sessionIdFrom(session: unknown): string {
  if (!isRecord(session)) return 'default'
  const header = isRecord(session.header) ? session.header : null
  const id = header?.id ?? session.id
  return typeof id === 'string' && id ? id : 'default'
}

interface SessionLedger {
  goalRound: boolean
  closingGoal: 'complete' | 'blocked' | null
  inFlightTools: number
  lastTodo: string | null
  contextLimit: number | null
  pressureBand: 'calm' | 'warm' | 'alert'
  usageSamples: number
  cacheAnnounced: boolean
  cumInput: number
  cumCacheRead: number
  cumCacheWrite: number
}

function freshLedger(): SessionLedger {
  return {
    goalRound: false,
    closingGoal: null,
    inFlightTools: 0,
    lastTodo: null,
    contextLimit: null,
    pressureBand: 'calm',
    usageSamples: 0,
    cacheAnnounced: false,
    cumInput: 0,
    cumCacheRead: 0,
    cumCacheWrite: 0,
  }
}

export interface PetSessionTracker {
  consumeSessionEvent(session: unknown, event: unknown, now?: number): PetLiveEvent | null
  consumeAgentError(payload: unknown, now?: number): PetLiveEvent
  reset(): void
}

/**
 * Bounded, zero-IO state reducer mapping live DSH session & context events
 * into expressive desktop-pet animations and bilingual fat-fish bubbles.
 */
export function createPetSessionTracker(): PetSessionTracker {
  const sessions = new Map<string, SessionLedger>()
  let seq = 0

  function ledgerFor(id: string): SessionLedger {
    let entry = sessions.get(id)
    if (entry) {
      // Refresh LRU insertion order
      sessions.delete(id)
      sessions.set(id, entry)
      return entry
    }
    if (sessions.size >= MAX_TRACKED_SESSIONS) {
      const oldest = sessions.keys().next().value
      if (typeof oldest === 'string') sessions.delete(oldest)
    }
    entry = freshLedger()
    sessions.set(id, entry)
    return entry
  }

  function makeEvent(phase: PetWorkPhase, mood: PetMoodKey, line: BilingualLine, holdMs: number, now: number): PetLiveEvent {
    seq += 1
    return { seq, phase, mood, textZh: line.zh, textEn: line.en, holdMs, ts: now }
  }

  return {
    consumeSessionEvent(session: unknown, rawEvent: unknown, now = Date.now()): PetLiveEvent | null {
      if (!isRecord(rawEvent) || typeof rawEvent.type !== 'string') return null
      const type = rawEvent.type
      const data = isRecord(rawEvent.data) ? rawEvent.data : {}
      const sessionId = sessionIdFrom(session)
      const subagent = isSubagentSession(session)
      const ledger = ledgerFor(sessionId)
      const seed = seq + (typeof rawEvent.seq === 'number' ? rawEvent.seq : 0)

      if (type === 'request/context') {
        const win = data.contextWindow
        if (typeof win === 'number' && Number.isFinite(win) && win > 0) {
          ledger.contextLimit = Math.floor(win)
        }
        return null
      }

      if (type === 'compaction/end') {
        if (data.error !== undefined) return null
        ledger.pressureBand = 'calm'
        return makeEvent('context', 'happy', {
          zh: '嗝～刚把上下文压缩消化完，肚子里又腾出地方装白米饭啦！',
          en: 'Burp~ Context compacted! Plenty of room in my belly for more white rice!',
        }, 5200, now)
      }

      if (type === 'assistant/message') {
        const usage = isRecord(data.usage) ? data.usage : null
        if (usage && typeof usage.inputTokens === 'number' && Number.isFinite(usage.inputTokens)) {
          const input = Math.max(0, Math.floor(usage.inputTokens))
          const cacheRead = typeof usage.cacheReadTokens === 'number' && Number.isFinite(usage.cacheReadTokens)
            ? Math.max(0, Math.floor(usage.cacheReadTokens)) : 0
          const cacheWrite = typeof usage.cacheWriteTokens === 'number' && Number.isFinite(usage.cacheWriteTokens)
            ? Math.max(0, Math.floor(usage.cacheWriteTokens)) : 0
          ledger.usageSamples += 1
          ledger.cumInput += input
          ledger.cumCacheRead += cacheRead
          ledger.cumCacheWrite += cacheWrite

          if (ledger.contextLimit && ledger.contextLimit > 0) {
            const used = input + cacheRead + cacheWrite
            const pct = (100 * used) / ledger.contextLimit
            const rounded = Math.round(pct)
            if (pct > 85 && ledger.pressureBand !== 'alert') {
              ledger.pressureBand = 'alert'
              return makeEvent('context', 'hungry', {
                zh: `呜哇，上下文快吃撑啦（${rounded}%）！再喂就要变真·大肥鱼了，考虑压缩一下吧~`,
                en: `Whoa, context is ${rounded}% full! Compact soon before I get too stuffed~`,
              }, 5400, now)
            }
            if (pct >= 60 && pct <= 85 && ledger.pressureBand === 'calm') {
              ledger.pressureBand = 'warm'
              return makeEvent('context', 'thinking', {
                zh: `已经吃掉 ${rounded}% 的上下文咯，本鱼帮你盯着碗底余量呢。`,
                en: `Context is at ${rounded}%—keeping a close eye on your token bowl.`,
              }, 4200, now)
            }
            if (pct < 55) ledger.pressureBand = 'calm'
          }

          const totalPrompt = ledger.cumInput + ledger.cumCacheRead + ledger.cumCacheWrite
          if (!ledger.cacheAnnounced && ledger.usageSamples >= 3 && totalPrompt > 0) {
            const hitRate = ledger.cumCacheRead / totalPrompt
            if (hitRate >= 0.92) {
              ledger.cacheAnnounced = true
              const hitPct = Math.round(hitRate * 100)
              return makeEvent('context', 'happy', {
                zh: `缓存命中率 ${hitPct}%！省下来的 Token 够买好几碗白米饭啦~`,
                en: `${hitPct}% KV cache hit! Saved enough tokens for extra bowls of rice~`,
              }, 4500, now)
            }
          }
        }
        return null
      }

      if (type === 'turn/start') {
        ledger.goalRound = false
        ledger.closingGoal = null
        ledger.inFlightTools = 0
        ledger.lastTodo = null
        if (subagent) return null
        return makeEvent('thinking', 'thinking', pickDeterministically(THINKING_LINES, seed), 8000, now)
      }

      if (type === 'user/message') {
        const source = isRecord(data.source) ? data.source : null
        if (source?.kind === 'goal') ledger.goalRound = true
        if (source?.kind === 'schedule' || source?.kind === 'heartbeat') return null
        if (!subagent && ledger.inFlightTools === 0) {
          return makeEvent('thinking', 'thinking', pickDeterministically(THINKING_LINES, seed), 8000, now)
        }
        return null
      }

      if (type === 'todo/write') {
        const todo = extractActiveTodo(data)
        ledger.lastTodo = todo
        if (!todo || ledger.inFlightTools > 0 || subagent) return null
        return makeEvent('working', 'working', {
          zh: `正在推进：${todo}`,
          en: `Working on: ${todo}`,
        }, 6500, now)
      }

      if (type === 'tool/call') {
        const toolName = typeof data.name === 'string' ? data.name : ''
        const short = (toolName.includes(':') ? toolName.split(':').pop()! : toolName).toLowerCase()
        if (short === 'update_goal') {
          const args = parseArgs(data.arguments)
          if (args.action === 'complete' || args.action === 'blocked') ledger.closingGoal = args.action
          return null
        }
        if (short === 'ask_user_question' || short === 'ask_question') {
          return makeEvent('waiting', 'surprised', pickDeterministically(WAITING_LINES, seed), 10000, now)
        }
        ledger.inFlightTools += 1
        if (subagent) return null
        const bubble = toolBubbleForCall(toolName, data.arguments, seed) ?? pickDeterministically(WORKING_FALLBACK_LINES, seed)
        return makeEvent('working', 'working', bubble, 9000, now)
      }

      if (type === 'tool/result') {
        ledger.inFlightTools = Math.max(0, ledger.inFlightTools - 1)
        if (subagent || ledger.inFlightTools > 0) return null
        if (ledger.lastTodo) {
          return makeEvent('result', 'working', {
            zh: `搞定一步，继续：${ledger.lastTodo}`,
            en: `Step done, continuing: ${ledger.lastTodo}`,
          }, 5000, now)
        }
        return makeEvent('result', 'thinking', pickDeterministically(RESULT_LINES, seed), 4200, now)
      }

      if (type === 'approval/asked') {
        return makeEvent('waiting', 'surprised', pickDeterministically(WAITING_LINES, seed), 12000, now)
      }

      if (type === 'turn/end') {
        ledger.inFlightTools = 0
        const reason = isRecord(data.reason) && typeof data.reason.kind === 'string' ? data.reason.kind : ''
        if (reason === 'error' || reason === 'max-tokens' || reason === 'timeout') {
          if (subagent) return null
          return makeEvent('error', 'sad', pickDeterministically(ERROR_LINES, seed), 6500, now)
        }
        if (reason === 'completed') {
          if (subagent) return null
          if (ledger.goalRound && ledger.closingGoal !== 'complete') {
            if (ledger.closingGoal === 'blocked') {
              return makeEvent('error', 'sad', pickDeterministically(ERROR_LINES, seed), 6500, now)
            }
            return makeEvent('result', 'thinking', pickDeterministically(RESULT_LINES, seed), 3800, now)
          }
          return makeEvent('success', 'happy', pickDeterministically(SUCCESS_LINES, seed), 5600, now)
        }
        return null
      }

      return null
    },

    consumeAgentError(_payload: unknown, now = Date.now()): PetLiveEvent {
      return makeEvent('error', 'sad', pickDeterministically(ERROR_LINES, seq + 1), 6500, now)
    },

    reset(): void {
      sessions.clear()
    },
  }
}
