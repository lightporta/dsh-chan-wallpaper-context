const CONTROLS_MODE = (typeof window !== 'undefined' && window.__chanPetEnv && window.__chanPetEnv.controlsMode)
  ? window.__chanPetEnv.controlsMode
  : 'native'
const DSH_ONLY_CONTROLS = CONTROLS_MODE === 'dsh-only'

const LINES = {
  zh: {
    hello: [
      '今天也要一起加油！……顺便问一句，管白饭吗？',
      '哼，我才不是大肥鱼，我是深海苗条小蓝鲸！',
      '本鱼已经在桌面上安好窝啦，随时开工~',
      'Ciallo～(∠・ω< )⌒★ 今天先写代码还是先干饭？',
    ],
    pat: [
      '才、才没有很开心呢……不过再摸一下也不是不行。',
      '唔……算你手法不错，尾巴借你拍拍~',
      '被夸也不会骄傲的！（尾巴偷偷摇成螺旋桨）',
      '摸头可以，但不能叫我大肥鱼！……给白饭除外。',
    ],
    drag: [
      '诶？！抓我后领干嘛，要带我去吃席吗？！',
      '哇啊——慢点甩，尾巴都要晃晕啦！',
      '放我下来啦！女仆裙要飞起来了！',
      '就算把我拖到屏幕天边，本鱼也赖着不走！',
    ],
    impact: [
      '咚！呜哇……脑瓜子撞得嗡嗡响……',
      '哇啊！撞到屏幕边边啦，尾巴都麻了！',
      '好晕好晕（扶额）……下次轻点甩嘛！',
    ],
    sleep: [
      '哈啊……抱好小云朵枕头，本鱼先眯一会儿。',
      '那我去睡啦，晚安～有大事再双击拍醒我。',
    ],
    sleepRefuse: [
      '我在睡觉，别烦我……再睡五分钟……',
      '呼……呼……（把尾巴卷紧，假装没听见）',
      '唔……梦里的白米饭还没扒完呢……',
    ],
    dream: [
      '呼……呼……这碗白米饭怎么比我还大……嘿嘿……',
      'Zzz……才不是大肥鱼……明明是流线型……',
      '唔……Token 全存进小金库了……一分都没乱花……',
      '呼……再加一勺鱼片汤……就一勺……',
    ],
    wake: [
      '嗯？！我没睡！我刚才只是在闭目深度推理！',
      '唔……睡饱啦，满血复活！今天写点啥？',
    ],
    work: [
      '工作模式，认真脸！这些 Token 交给本鱼盯着。',
      '小笔记本架好咯，誓死守护主人的上下文！',
    ],
    turn: [
      '转个圈给你瞧瞧——鳍耳、女仆裙、鲸鱼尾，一根不少！',
      '360度无死角苗条！看谁还敢叫我大肥鱼！',
    ],
    feed: [
      '啊呜——！热乎乎的白米饭！干活瞬间充满力气！',
      '就一碗！真的只吃这一大碗！谢谢老板投喂~',
      '吃饱饱拍拍肚皮～今天就算写十万行代码也不怕！',
    ],
    roamStart: [
      '闲不住啦，迈开小短腿在桌面溜达巡逻~',
      '哒哒哒～去屏幕那边瞅瞅有没有藏小零食~',
    ],
    roamDone: [
      '巡逻完毕！桌面很安全，没有电脑病毒偷吃白饭。',
      '溜达回来咯，继续乖乖陪你敲代码~',
    ],
    whisper: [
      '虽然网友都叫我大肥鱼……但住在你桌面上的就这一条，得宠着。',
      '已思考用时 13 秒……哼，本鱼才不是大烧货，这叫深思熟虑！',
      '不知道主人这会儿在忙啥，先摇着尾巴乖乖陪着吧~',
      '把 Token 交给本鱼看管吧，缓存命中率给你盯得明明白白！',
      '摸鱼一时爽，一直陪你摸鱼一直爽~',
      '听说有人用我当主播？哼，本鱼只给你一个人当桌面小女仆。',
    ],
  },
  en: {
    hello: [
      'Let us crush today together! ...By the way, is white rice included?',
      'Hmph, I am NOT a fat fish—I am a sleek deep-sea whale maid!',
      'Settled right onto your desktop and ready for action~',
      'Ciallo~ Ready to ship code or grab rice first?',
    ],
    pat: [
      'I-it is not like that made me happy... okay, one more pat is fine.',
      'Mmm... decent head-pat technique. My tail approves~',
      'Flattery will not work on me! (tail wagging at full speed)',
      'Pats are allowed, calling me fat fish is not! ...Unless you bring rice.',
    ],
    drag: [
      'Eh?! Grabbing my collar—are we flying to dinner?!',
      'Whoa—easy there, my whale tail is spinning!',
      'Put me down! My maid dress is fluttering everywhere!',
      'Toss me all you want, I am staying right here on your desktop!',
    ],
    impact: [
      'Bonk! Ouch... bounced right off the edge of the screen...',
      'Whoa! Dizzy whale alert—throw me a little gentler next time!',
      'My ear-fins are ringing from that bounce!',
    ],
    sleep: [
      'Yawn... hugging my cloud pillow for a quick nap.',
      'Going to sleep now, good night~ Double-click me if you need me.',
    ],
    sleepRefuse: [
      'I am sleeping, do not disturb... five more minutes...',
      'Zzz... (curls tail tighter and pretends not to hear)',
      'Mmm... let me finish this dream bowl of rice first...',
    ],
    dream: [
      'Zzz... a bowl of white rice bigger than me... hehe...',
      'Mmm... not a fat fish... aerodynamic deep-sea whale...',
      'Zzz... every single token safely tucked in the piggy bank...',
      'Phew... just one more spoonful of rice...',
    ],
    wake: [
      'Hm?! I was NOT asleep! I was running offline chain-of-thought!',
      'Mmm... refreshed and awake! What are we building next?',
    ],
    work: [
      'Work mode, serious face! Your tokens are under my watch.',
      'Mini laptop open—guarding your context window!',
    ],
    turn: [
      'Watch me spin—fin ears, maid dress, whale tail, all accounted for!',
      '360 degrees of pure elegance. Definitely not a chubby fish!',
    ],
    feed: [
      'Nom! Fluffy steaming white rice! Full power restored!',
      'Just one bowl! Okay, one giant bowl! Thanks for the meal~',
      'Belly full and happy~ Ready for a hundred thousand lines of code!',
    ],
    roamStart: [
      'Time to stretch my fins and trot across your desktop~',
      'Trotting over to see if any snacks are hiding on this screen~',
    ],
    roamDone: [
      'Patrol complete! Desktop is safe and snack-ready.',
      'Back at my post, keeping you company while you code~',
    ],
    whisper: [
      'Everyone calls me the blue fat fish... good thing I am YOUR fat fish.',
      'Thought for 13 seconds... hmph, I am NOT a token burner, I am thorough!',
      'Not sure what you are plotting next, so I will wag my tail right here~',
      'Leave your token budget to me—I love high KV cache hits!',
      'Slacking off for a minute is fine when we do it together~',
      'Pledged to open source, clean code, and extra bowls of white rice!',
    ],
  },
}

const TIME_WHISPERS = {
  zh: {
    early: ['这么早就醒啦？早起的鸟儿有虫吃，早起的小鲸鱼有白粥喝吗？', '清晨的海风真舒服，今天第一行代码写点啥？'],
    lunch: ['叮咚！到午饭点啦！就算代码再急也要先干一碗大白饭！', '肚子咕咕叫了……中午吃什么呀？带本鱼一口呗！'],
    afternoon: ['下午容易犯困呢，要不要摸摸鱼喝口水？', '下午茶时间！没有小蛋糕的话，饭团也可以哦~'],
    dinner: ['晚饭时间到！今天辛苦啦，快去吃顿好的犒劳自己！', '天快黑咯，干完这轮就去吃晚饭吧，本鱼也饿啦~'],
    late: ['夜深啦……别熬太晚哦，代码写不完明天本鱼继续陪你写。', '还在挑灯夜战呀？揉揉眼睛休息一下，我会一直亮着陪你的。'],
  },
  en: {
    early: ['Up so early! Does an early whale maid get warm rice porridge?', 'Fresh morning breeze~ What is our first commit today?'],
    lunch: ['Lunchtime bell! Even urgent code waits for a hot bowl of rice!', 'My tummy is rumbling... what are we having for lunch?'],
    afternoon: ['Afternoon slump hour—grab some water and pat a whale~', 'Tea time! No cake needed, an onigiri rice ball works great~'],
    dinner: ['Dinnertime! You worked hard today—go enjoy a proper meal!', 'Evening already~ Wrap up this turn and let us grab dinner!'],
    late: ['Getting late... do not burn the midnight oil too long, I am right here with you.', 'Still coding late into the night? Rest your eyes for a bit~'],
  },
}

const MOOD_LINES = {
  zh: {
    calm: ['我会摇着尾巴安安静静在桌面陪着你。', '今天也要一起加油哦。', '……就一口白饭，真的可以的。'],
    happy: ['嘿嘿，今天心情超好，尾巴都停不下来！', '代码跑通啦，奖励一碗大白饭！', '哼哼，有本鱼陪着效率翻倍吧！'],
    shy: ['唔……别一直盯着本鱼看啦……', '夸、夸我也没用……好吧其实有一点点开心。', '脸有点热，肯定是你电脑散热吹过来的！'],
    angry: ['哼！再叫我大肥鱼就要鼓腮帮子了！', '谁是大烧货啊！本鱼每颗 Token 都花在刀刃上！', '叉腰！不给白饭就不准戳我！'],
    sleepy: ['哈啊……抱紧小枕头眯一会儿。', '好困，女仆也是需要午休充电的……', 'Zzz……梦里全是香喷喷的白米饭……'],
    surprised: ['诶？！突然点我干嘛，吓得鳍耳都竖起来了！', '哇！刚刚发生了什么大事吗？！', '等等等等，本鱼还没摆好姿势！'],
    thinking: ['让我托着下巴想想……这逻辑有点意思。', '正在调用深海脑细胞认真推理中，别催~', '嗯……如果这样改一下会不会更优雅呢？'],
    hungry: ['……就一碗！真的只吃一碗白米饭！', '肚子瘪啦，没饭吃连尾巴都摇不动了……', '老大，今天管饭吗？白饭配鱼片就行！'],
    sad: ['呜……又被吐槽胖了，明明是女仆裙蓬松……', '眼泪汪汪……刚才那个报错太欺负鱼了。', '哼，不理你三秒钟……三、二、一，好吧原谅你了。'],
    working: ['工作模式，认真脸！键盘敲出火星子！', '别吵别吵，正在帮你紧盯上下文和工具调用呢~'],
    pat: ['摸到了～勉强准你再摸一下下哦。', '唔……看在你这么诚心的份上，尾巴给你晃晃~'],
  },
  en: {
    calm: ['Wagging my tail and quietly keeping you company.', 'Let us make steady progress today.', '...Just one bite of rice, really.'],
    happy: ['Hehe, in the best mood today—my tail cannot stop wagging!', 'Clean run! That deserves a fresh bowl of rice!', 'Productivity doubles with a whale maid around, right?'],
    shy: ['Um... stop staring so closely...', 'P-praising me will not work... okay maybe a tiny bit.', 'My cheeks are only warm from your CPU exhaust!'],
    angry: ['Hmph! Call me fat fish one more time and I puff up!', 'Who is a token burner?! Every token I spend is artisanal!', 'Hands on hips! No rice, no poking!'],
    sleepy: ['Yawn... cuddling my cloud pillow for a nap.', 'So sleepy... even a whale maid needs recharge time.', 'Zzz... dreaming of endless steaming white rice...'],
    surprised: ['Eh?! You startled me—my fin-ears popped straight up!', 'Whoa! Did something big just happen?!', 'Hold on, I was not strike-a-pose ready!'],
    thinking: ['Chin on hand... this architecture is pretty interesting.', 'Engaging deep-sea brain cells—let me think~', 'Hmm... what if we refactored that part cleanly?'],
    hungry: ['...Just one bowl! Truly just one bowl of white rice!', 'Tummy empty—cannot even wag my tail without rice...', 'Boss, is dinner covered today?'],
    sad: ['Sniff... called chubby again—it is just a fluffy maid skirt!', 'Teary eyes... that last error was mean to me.', 'Not talking to you for three seconds... 3, 2, 1, forgiven.'],
    working: ['Work mode, serious face! Typing at whale speed!', 'Shh—watching your context window and tool calls closely~'],
    pat: ['Head-pat accepted~ You may pat once more.', 'Hmph... since you asked nicely, here is a happy tail wag~'],
  },
}

const SPRITES = {
  calm: {
    frames: [
      'assets/states/idle_01.png',
      'assets/states/idle_02.png',
      'assets/states/idle_03.png',
      'assets/states/idle_04.png',
    ],
    interval: 230,
    halfBlink: 'assets/states/idle_blink_half.png',
    blink: 'assets/states/calm_blink.png',
  },
  happy:     { frames: ['assets/states/happy_01.png', 'assets/states/happy_02.png'], interval: 300 },
  pat:       { frames: ['assets/states/happy_01.png', 'assets/states/happy_02.png'], interval: 210 },
  sleepy:    { frames: ['assets/states/sleepy_01.png', 'assets/states/sleepy_02.png'], interval: 1350 },
  dragging:  { frames: ['assets/states/drag_01.png', 'assets/states/drag_02.png'], interval: 165 },
  walk:      { frames: ['assets/states/walk_01.png', 'assets/states/walk_02.png', 'assets/states/walk_03.png', 'assets/states/walk_04.png'], interval: 150 },
  surprised: { frames: ['assets/states/surprised.png'] },
  shy:       { frames: ['assets/states/shy.png'] },
  angry:     { frames: ['assets/states/angry.png'] },
  thinking:  { frames: ['assets/states/thinking.png'] },
  hungry:    { frames: ['assets/states/hungry.png'] },
  sad:       { frames: ['assets/states/sad.png'] },
  working:   { frames: ['assets/states/working_01.png', 'assets/states/working_02.png'], interval: 190 },
}

// Preload all sprite frames so swaps are instantaneous and flicker-free
const PRELOADED = new Map()
for (const entry of Object.values(SPRITES)) {
  const urls = [
    ...entry.frames,
    ...(entry.halfBlink ? [entry.halfBlink] : []),
    ...(entry.blink ? [entry.blink] : []),
  ]
  for (const url of urls) {
    if (!PRELOADED.has(url)) {
      const img = new Image()
      img.src = url
      PRELOADED.set(url, img)
    }
  }
}

let language = 'zh'
let lines = LINES.zh
let moodLines = MOOD_LINES.zh
let workStatusEnabled = true
let roamEnabled = true
let soundEnabled = true

const pet = document.getElementById('pet')
const frontImg = document.getElementById('front')
const walkImg = document.getElementById('walk')
const bubble = document.getElementById('bubble')

if (DSH_ONLY_CONTROLS) {
  pet.dataset.controls = 'dsh-only'
}

function setLanguage(lang) {
  language = lang === 'en' ? 'en' : 'zh'
  lines = LINES[language]
  moodLines = MOOD_LINES[language]
  pet.dataset.language = language
}
window.__chanPetLanguage = setLanguage

const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Subtle synthesized cute bubble-pop sound (zero external audio file bloat, 110ms debounce)
let audioCtx = null
let lastSoundAt = 0
function playPopSound(kind = 'pat') {
  if (!soundEnabled || reduceMotion()) return
  const now = Date.now()
  if (now - lastSoundAt < 110) return
  lastSoundAt = now
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!audioCtx) audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const t0 = audioCtx.currentTime
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = 'sine'
    if (kind === 'feed') {
      osc.frequency.setValueAtTime(520, t0)
      osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.09)
    } else if (kind === 'impact') {
      osc.frequency.setValueAtTime(340, t0)
      osc.frequency.exponentialRampToValueAtTime(190, t0 + 0.08)
    } else {
      osc.frequency.setValueAtTime(600, t0)
      osc.frequency.exponentialRampToValueAtTime(940, t0 + 0.065)
    }
    gain.gain.setValueAtTime(0.001, t0)
    gain.gain.exponentialRampToValueAtTime(0.075, t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.085)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(t0)
    osc.stop(t0 + 0.095)
  } catch {
  }
}

let manualMood = 'auto'
let manualSleep = false
let liveWorkActive = false
let liveWorkClearTimer = 0
let currentMood = 'calm'
let bubbleTimer = 0
let patTimer = 0
let singleClickTimer = 0
let feedTimer = 0
let moodRevertTimer = 0
let landTimer = 0
let impactTimer = 0
let spriteInterval = 0
let blinkTimer = 0
let blinkStepTimers = []
let isBlinking = false
let currentLoopFrameSrc = SPRITES.calm.frames[0]
let dragTiltDecayTimer = 0
let state = 'idle'
let view = 'front'
let dragStart = null
let isDragging = false
let isRoaming = false
let roamDir = 1
let lastMoveX = 0
let currentSpriteKey = ''

function pick(list) { return list[Math.floor(Math.random() * list.length)] }

function timeAwareWhisper() {
  const hour = new Date().getHours()
  const min = new Date().getMinutes()
  const hm = hour + min / 60
  const bank = TIME_WHISPERS[language]
  if (hm >= 5 && hm < 9 && Math.random() < 0.65) return pick(bank.early)
  if (hm >= 11.4 && hm <= 13.5 && Math.random() < 0.75) return pick(bank.lunch)
  if (hm >= 14.5 && hm <= 16.5 && Math.random() < 0.5) return pick(bank.afternoon)
  if (hm >= 17.5 && hm <= 19.8 && Math.random() < 0.75) return pick(bank.dinner)
  if ((hm >= 22.8 || hm < 5) && Math.random() < 0.75) return pick(bank.late)
  return pick(lines.whisper)
}

function setBubble(text, duration = 3400) {
  bubble.textContent = text
  bubble.classList.add('show')
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), duration)
}

function setView(next) {
  view = next
  pet.dataset.view = next
}

function clearBlinkSequence() {
  clearTimeout(blinkTimer)
  blinkTimer = 0
  for (const t of blinkStepTimers) clearTimeout(t)
  blinkStepTimers = []
  isBlinking = false
}

function stopRoamingVisual() {
  if (!isRoaming) return
  isRoaming = false
  stopSpriteLoops()
  pet.classList.remove('walking')
  pet.style.removeProperty('--side-flip')
  if (view === 'walk') setView('front')
  window.chanPet?.roamStop?.()
}

function stopSpriteLoops() {
  clearInterval(spriteInterval)
  spriteInterval = 0
  clearBlinkSequence()
}

function setFrontSrc(src) {
  if (frontImg.getAttribute('src') !== src) frontImg.setAttribute('src', src)
}

function scheduleTwoStageBlink(halfSrc, closedSrc) {
  if (reduceMotion() || isDragging || isRoaming) return
  clearBlinkSequence()
  const delay = 2600 + Math.random() * 2700
  blinkTimer = setTimeout(() => {
    if (isDragging || isRoaming || currentSpriteKey !== 'calm' || view !== 'front') return
    const doubleBlink = Math.random() < 0.26
    const runSingleBlink = (onDone) => {
      isBlinking = true
      if (halfSrc) setFrontSrc(halfSrc)
      blinkStepTimers.push(setTimeout(() => {
        if (currentSpriteKey !== 'calm' || isDragging || isRoaming) { isBlinking = false; return }
        setFrontSrc(closedSrc)
        blinkStepTimers.push(setTimeout(() => {
          if (currentSpriteKey !== 'calm' || isDragging || isRoaming) { isBlinking = false; return }
          if (halfSrc) setFrontSrc(halfSrc)
          blinkStepTimers.push(setTimeout(() => {
            isBlinking = false
            if (currentSpriteKey === 'calm' && !isDragging && !isRoaming) {
              setFrontSrc(currentLoopFrameSrc)
              onDone()
            }
          }, 48))
        }, 95))
      }, halfSrc ? 45 : 0))
    }

    runSingleBlink(() => {
      if (doubleBlink) {
        blinkStepTimers.push(setTimeout(() => {
          if (currentSpriteKey === 'calm' && !isDragging && !isRoaming) {
            runSingleBlink(() => scheduleTwoStageBlink(halfSrc, closedSrc))
          }
        }, 105))
      } else {
        scheduleTwoStageBlink(halfSrc, closedSrc)
      }
    })
  }, delay)
}

function startSpriteLoop(key) {
  const spec = SPRITES[key] || SPRITES.calm
  currentSpriteKey = key
  stopSpriteLoops()
  let idx = 0
  currentLoopFrameSrc = spec.frames[0]
  setFrontSrc(currentLoopFrameSrc)
  if (spec.frames.length > 1 && !reduceMotion()) {
    spriteInterval = setInterval(() => {
      idx = (idx + 1) % spec.frames.length
      currentLoopFrameSrc = spec.frames[idx]
      if (!isBlinking) setFrontSrc(currentLoopFrameSrc)
    }, spec.interval || 260)
  }
  if (spec.blink && !reduceMotion()) {
    scheduleTwoStageBlink(spec.halfBlink || null, spec.blink)
  }
}

function setState(next) {
  state = next
  pet.classList.toggle('sleeping', next === 'sleeping')
  pet.classList.toggle('working', next === 'working')
  pet.classList.toggle('thinking', next === 'thinking')
  if (next !== 'idle') pet.classList.remove('patting')
}

function express(mood, speak = true, duration = 0, customText = '') {
  const safeMood = SPRITES[mood] ? mood : 'calm'
  const map = {
    calm: 'idle', happy: 'idle', shy: 'idle', angry: 'idle',
    sleepy: 'sleeping', surprised: 'idle', thinking: 'thinking',
    hungry: 'idle', sad: 'idle', working: 'working', pat: 'idle',
  }
  stopRoamingVisual()
  currentMood = safeMood
  clearTimeout(moodRevertTimer)
  setState(map[safeMood] || 'idle')
  pet.dataset.mood = safeMood
  setView('front')
  if (!isDragging) startSpriteLoop(safeMood)
  if (customText) {
    setBubble(customText, duration || 3600)
  } else if (speak) {
    setBubble(pick(moodLines[safeMood] || moodLines.calm), duration || 3200)
  }
  if (duration) {
    moodRevertTimer = setTimeout(() => {
      if (currentMood === safeMood && manualMood === 'auto' && !manualSleep && safeMood !== 'sleepy' && !isDragging) {
        express('calm', false)
      }
    }, duration)
  }
}

function setExpression(mood) {
  manualSleep = mood === 'sleepy'
  manualMood = mood === 'auto' ? 'auto' : mood
  express(manualMood === 'auto' ? 'calm' : manualMood)
}

function wakeUp(speak = true) {
  manualSleep = false
  if (manualMood === 'sleepy') manualMood = 'auto'
  playPopSound('pat')
  express('surprised', false, 950)
  if (speak) setBubble(pick(lines.wake), 3000)
}

function pat() {
  if (state === 'sleeping' || manualSleep) {
    wakeUp(true)
    return
  }
  playPopSound('pat')
  stopRoamingVisual()
  setState('idle')
  pet.classList.remove('patting')
  void pet.offsetWidth
  pet.classList.add('patting')
  clearTimeout(patTimer)
  patTimer = setTimeout(() => pet.classList.remove('patting'), 980)
  express('pat', false, 2500)
  setBubble(pick(lines.pat || moodLines.pat), 2800)
}

function sleep() {
  manualSleep = true
  liveWorkActive = false
  clearTimeout(liveWorkClearTimer)
  express('sleepy', false)
  setBubble(pick(lines.sleep), 3400)
}

function feedRice() {
  if (state === 'sleeping' || manualSleep) {
    setBubble(pick(lines.sleepRefuse), 2800)
    return
  }
  playPopSound('feed')
  clearTimeout(feedTimer)
  express('hungry', false, 4400, pick(lines.feed))
  feedTimer = setTimeout(() => {
    if (!isDragging && !manualSleep && currentMood === 'hungry') {
      express('happy', false, 2600)
    }
  }, 1900)
}

function whisperNow() {
  if (state === 'sleeping' || manualSleep) {
    setBubble(pick(lines.sleepRefuse), 2800)
    return
  }
  playPopSound('pat')
  const line = timeAwareWhisper()
  const isMealLine = /饭|粥|饿|lunch|dinner|rice|porridge|tummy/i.test(line)
  express(isMealLine ? 'hungry' : 'happy', false, 4200, line)
}

function work() {
  if (manualSleep) manualSleep = false
  express('working', false, 0, pick(lines.work))
}

function think() {
  if (manualSleep) manualSleep = false
  express('thinking')
}

function startRoamStroll(announce = false) {
  if (!roamEnabled && !announce) return
  if (reduceMotion() || isDragging || isRoaming || state === 'sleeping' || manualSleep || liveWorkActive) return
  if (!announce && manualMood !== 'auto') return
  isRoaming = true
  stopSpriteLoops()
  if (Math.random() < 0.45) roamDir = -roamDir
  const dist = Math.round((95 + Math.random() * 105) * roamDir)
  const durationMs = Math.round(1350 + Math.abs(dist) * 8.5)
  // side.png & walk_01..04 face left natively; scaleX(-1) flips her to face right when walking right
  pet.style.setProperty('--side-flip', dist > 0 ? '-1' : '1')
  setView('walk')
  pet.classList.add('walking')
  let walkFrame = 0
  walkImg.src = SPRITES.walk.frames[0]
  if (!reduceMotion()) {
    spriteInterval = setInterval(() => {
      walkFrame = (walkFrame + 1) % SPRITES.walk.frames.length
      walkImg.src = SPRITES.walk.frames[walkFrame]
    }, SPRITES.walk.interval)
  }
  if (announce || Math.random() < 0.42) setBubble(pick(lines.roamStart), 2400)
  window.chanPet?.roamStep?.(dist, durationMs)
}

function turn() {
  if (state === 'sleeping' || manualSleep) {
    setBubble(pick(lines.sleepRefuse), 2600)
    return
  }
  if (isDragging) return
  stopRoamingVisual()
  const order = ['back', 'side', 'front']
  let i = 0
  setBubble(pick(lines.turn), 2400)
  const timer = setInterval(() => {
    setView(order[i++])
    if (i >= order.length) {
      clearInterval(timer)
      setView('front')
      startSpriteLoop(currentMood)
    }
  }, 240)
}

function handleCommand(command) {
  if (command === 'pat') pat()
  else if (command === 'feed') feedRice()
  else if (command === 'whisper') whisperNow()
  else if (command === 'roam') startRoamStroll(true)
  else if (command === 'sleep') { (state === 'sleeping' || manualSleep) ? wakeUp(true) : sleep() }
  else if (command === 'work') work()
  else if (command === 'turn') turn()
  else if (command.startsWith('expression:')) setExpression(command.slice('expression:'.length))
}

function handleLiveSessionEvent(ev) {
  if (!ev || !workStatusEnabled || isDragging) return
  // Respect True Sleep: do not yank her off her pillow when sleeping!
  if (manualSleep || state === 'sleeping') return
  const text = language === 'en' ? (ev.textEn || ev.textZh || '') : (ev.textZh || ev.textEn || '')
  const hold = typeof ev.holdMs === 'number' && ev.holdMs > 0 ? ev.holdMs : 5000
  const mood = SPRITES[ev.mood] ? ev.mood : 'working'
  const isOngoing = ev.phase === 'thinking' || ev.phase === 'working' || ev.phase === 'waiting'

  liveWorkActive = isOngoing
  clearTimeout(liveWorkClearTimer)
  liveWorkClearTimer = setTimeout(() => {
    liveWorkActive = false
  }, isOngoing ? Math.max(hold, 12000) : hold)

  if (isOngoing) {
    // Keep the laptop-working pose and the running command visible until the
    // next live event (tool result / approval / turn end) replaces them.
    express(mood, false, 0, text)
    setBubble(text, Math.max(hold, ev.phase === 'working' ? 60000 : 30000))
  } else {
    express(mood, false, hold, text)
  }
}

function beginDragVisual() {
  if (isDragging) return
  stopRoamingVisual()
  isDragging = true
  pet.classList.remove('landing', 'impact')
  pet.classList.add('dragging')
  setView('front')
  startSpriteLoop('dragging')
  setBubble(pick(lines.drag), 2600)
}

function setDragTilt(deg) {
  const clamped = Math.max(-16, Math.min(16, deg))
  pet.style.setProperty('--drag-tilt', `${clamped.toFixed(1)}deg`)
}

pet.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  stopRoamingVisual()
  dragStart = { x: event.screenX, y: event.screenY, moved: false }
  lastMoveX = event.screenX
  pet.setPointerCapture?.(event.pointerId)
  window.chanPet?.dragStart()
})

pet.addEventListener('pointermove', event => {
  if (!dragStart) return
  const dx = event.screenX - dragStart.x
  const dy = event.screenY - dragStart.y
  const vx = event.screenX - lastMoveX
  lastMoveX = event.screenX
  if (Math.abs(dx) + Math.abs(dy) > 4) {
    dragStart.moved = true
    clearTimeout(singleClickTimer)
    beginDragVisual()
    setDragTilt(-vx * 0.9)
    clearTimeout(dragTiltDecayTimer)
    dragTiltDecayTimer = setTimeout(() => {
      if (isDragging) setDragTilt(0)
    }, 95)
  }
})

function finishDrag(event) {
  if (!dragStart) return
  const moved = dragStart.moved
  dragStart = null
  const wasDragging = isDragging
  isDragging = false
  clearTimeout(dragTiltDecayTimer)
  pet.classList.remove('dragging')
  setDragTilt(0)
  window.chanPet?.dragEnd()

  if (moved || wasDragging) {
    setView('front')
    pet.classList.remove('landing')
    void pet.offsetWidth
    pet.classList.add('landing')
    clearTimeout(landTimer)
    landTimer = setTimeout(() => pet.classList.remove('landing'), 400)
    if (state === 'sleeping' || manualSleep) {
      wakeUp(true)
    } else {
      startSpriteLoop(currentMood)
    }
    return
  }

  // On Windows & Linux (DSH_ONLY_CONTROLS), only double-click triggers pet control directly;
  // all other interactive controls live inside DeepSeek Harness Settings.
  if (!DSH_ONLY_CONTROLS && event && event.type === 'pointerup') {
    clearTimeout(singleClickTimer)
    singleClickTimer = setTimeout(() => {
      singleClickTimer = 0
      pat()
    }, 210)
  }
}

pet.addEventListener('pointerup', finishDrag)
pet.addEventListener('pointercancel', finishDrag)
pet.addEventListener('contextmenu', event => {
  event.preventDefault()
  if (!DSH_ONLY_CONTROLS) {
    window.chanPet?.menu()
  }
})

window.chanPet?.onDragResult(result => {
  if (!result?.moved) return
  if (!isDragging && !isRoaming) {
    setView('front')
    startSpriteLoop(currentMood)
  }
})
window.chanPet?.onCommand(handleCommand)
window.chanPet?.onLiveEvent?.(handleLiveSessionEvent)
window.chanPet?.onImpact?.(info => {
  if (isDragging) return
  playPopSound('impact')
  pet.classList.remove('impact')
  void pet.offsetWidth
  pet.classList.add('impact')
  clearTimeout(impactTimer)
  impactTimer = setTimeout(() => pet.classList.remove('impact'), 480)
  if (!manualSleep && state !== 'sleeping') {
    express('surprised', false, 1800, pick(lines.impact))
  }
})
window.chanPet?.onRoamDone?.(info => {
  isRoaming = false
  pet.classList.remove('walking')
  pet.style.removeProperty('--side-flip')
  if (info?.hitEdge) roamDir = -roamDir
  if (!isDragging && state !== 'sleeping' && !manualSleep) {
    setView('front')
    startSpriteLoop(currentMood)
    if (info?.moved && Math.random() < 0.35) setBubble(pick(lines.roamDone), 2600)
  }
})
window.chanPet?.onFlags?.(flags => {
  if (!flags) return
  if (typeof flags.workStatusEnabled === 'boolean') workStatusEnabled = flags.workStatusEnabled
  if (typeof flags.roamEnabled === 'boolean') {
    roamEnabled = flags.roamEnabled
    if (!roamEnabled) stopRoamingVisual()
  }
  if (typeof flags.soundEnabled === 'boolean') soundEnabled = flags.soundEnabled
  if (typeof flags.language === 'string') setLanguage(flags.language)
})

if (!DSH_ONLY_CONTROLS) {
  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pat() }
    else if (key === 'z') { event.preventDefault(); (state === 'sleeping' || manualSleep) ? wakeUp(true) : sleep() }
    else if (key === 't') { event.preventDefault(); whisperNow() }
    else if (key === 'f') { event.preventDefault(); feedRice() }
    else if (key === 'r') { event.preventDefault(); turn() }
  })

  let wheelAt = 0
  window.addEventListener('wheel', event => {
    event.preventDefault()
    const now = Date.now()
    if (now - wheelAt < 110) return
    wheelAt = now
    window.chanPet?.resize(event.deltaY < 0 ? 'in' : 'out')
  }, { passive: false })
}

// Double-click is preserved across macOS, Windows, and Linux as the direct pet gesture
document.addEventListener('dblclick', event => {
  if (!event.target.closest('#pet')) return
  clearTimeout(singleClickTimer)
  singleClickTimer = 0
  if (state === 'sleeping' || manualSleep) wakeUp(true)
  else sleep()
})

function fitViewport() {
  const scale = Math.min(window.innerWidth / 360, window.innerHeight / 430)
  document.body.style.transform = `scale(${scale})`
}
window.addEventListener('resize', fitViewport)
fitViewport()

express('calm', false)
setTimeout(() => {
  const greet = Math.random() < 0.45 ? timeAwareWhisper() : pick(lines.hello)
  setBubble(greet, 3800)
}, 500)
setTimeout(() => {
  if (state === 'idle' && !isDragging && !isRoaming && !liveWorkActive && manualMood === 'auto' && !manualSleep) turn()
}, 24000)

// Auto mood & fat-fish chatter cycle (pauses politely during manualSleep or active DSH tool execution)
const autoMoods = ['happy', 'shy', 'thinking', 'hungry', 'surprised', 'angry', 'sad', 'calm', 'calm']
setInterval(() => {
  if (isDragging || dragStart || isRoaming || liveWorkActive || manualSleep || state === 'sleeping' || manualMood !== 'auto') return
  if (Math.random() < 0.34) {
    whisperNow()
    return
  }
  const mood = autoMoods[Math.floor(Math.random() * autoMoods.length)]
  express(mood, true, 4000)
}, 14000)

// Sleep dream-talk cycle: murmurs cute rice/token dreams while sleeping on her pillow
setInterval(() => {
  if (isDragging || (!manualSleep && state !== 'sleeping')) return
  setBubble(pick(lines.dream), 3800)
}, 21000)

// Desktop roaming patrol cycle: occasionally trots left/right across the desktop when idle
setInterval(() => {
  if (!roamEnabled || isDragging || dragStart || isRoaming || liveWorkActive || manualSleep || state === 'sleeping' || manualMood !== 'auto') return
  if (Math.random() < 0.65) startRoamStroll(false)
}, 28000)
