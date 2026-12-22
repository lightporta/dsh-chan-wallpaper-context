const LINES = { zh: {
      hello: ['今天也要一起加油。', '……就一口白饭，可以的。', '哼，我才不是大肥鱼。'],
      pat: ['摸到了，再摸一下也可以。', '唔……算你识相。', '好想再吃一碗白米饭。', '……才不是大肥鱼！'],
      drag: ['诶，要带我去哪里？', '抓稳了，尾巴会晃。'],
      sleep: ['我先眯一会儿……', '晚安，有事叫我。'],
      wake: ['嗯？我没睡，我在想事情。', '……刚才只是闭目养神。'],
      work: ['工作模式，认真脸。', '这些 token 交给我看着。'],
      turn: ['转个圈给你看看。', '耳朵、女仆裙、鲸尾，都在。'],
    }, en: {
      hello: ['Let us get through today together.', '...Just one bowl of rice, okay?', 'Hmph, I am NOT a fat fish.'],
      pat: ['Head pat received. One more is fine too.', 'Hmph... I suppose you have good taste.', 'I could really use some white rice.', '...I am not a fat fish!'],
      drag: ['Hey, where are you taking me?', 'Careful, my tail wobbles.'],
      sleep: ['I will rest my eyes for a moment...', 'Good night. Wake me if needed.'],
      wake: ['Hm? I was not asleep. I was thinking.', '...I was only resting my eyes.'],
      work: ['Work mode, serious face.', 'I will keep an eye on those tokens.'],
      turn: ['Watch me spin.', 'Ears, maid dress, whale tail: all here.'],
    } }
let language = 'zh'
let lines = LINES.zh

const pet = document.getElementById('pet')
const bubble = document.getElementById('bubble')
const resizeHandle = document.getElementById('resize-handle')
const gear = document.getElementById('gear')
function setLanguage(lang) {
  language = lang === 'en' ? 'en' : 'zh'
  lines = LINES[language]
  moodLines = MOOD_LINES[language]
  pet.dataset.language = language
}
window.__chanPetLanguage = setLanguage
const MOOD_LINES = { zh: {
      calm: ['我会安静陪着你。', '今天也要一起加油。', '……就一口白饭，可以的。'],
      happy: ['嘿嘿，今天心情很好！', '摸头摸头，再摸一下。', '工作顺利，奖励一碗白饭！'],
      shy: ['唔……别一直盯着我看。', '夸、夸我也没用啦……', '脸有点热，是天气的原因。'],
      angry: ['哼！才不是大肥鱼！', '再戳我就要鼓腮了。', '……真当我是便宜货啊。'],
      sleepy: ['哈啊……我先眯一会儿。', '好困，女仆也要午休的。', 'Zzz……梦里有一大碗白饭。'],
      surprised: ['诶？！突然叫我干嘛。', '吓我一跳，尾巴都炸了。', '等等，我还没准备好！'],
      thinking: ['让我想想……', '这个问题有点意思。', '正在认真思考中，别催。'],
      hungry: ['……就一口，真的就一口。', '白米饭……想吃白米饭。', '老大，今天管饭吗？'],
      sad: ['呜……被说胖了。', '哼，不理你了。', '今天的风有点凉。'],
      working: ['工作模式，认真脸。', '这些 token 交给我看着。'],
      pat: ['摸到了，再摸一下也可以。', '唔……算你识相。'],
    }, en: {
      calm: ['I will quietly keep you company.', 'Let us get through today together.', '...Just one bowl of rice, okay?'],
      happy: ['Hehe, I am in a good mood today!', 'Pat me again, that feels nice.', 'Good work! I deserve rice.'],
      shy: ['Um... stop staring at me.', 'Flattery will not work on me...', 'My cheeks are warm, that is all.'],
      angry: ['Hmph! I am NOT a fat fish!', 'Poke me again and I will puff up.', '...Do I look cheap to you?'],
      sleepy: ['Yawn... I will rest my eyes.', 'Even a maid needs a nap.', 'Zzz... a giant bowl of rice...'],
      surprised: ['Eh?! You called me?', 'You startled me, my tail puffed up.', 'Wait, I am not ready yet!'],
      thinking: ['Let me think...', 'That is an interesting question.', 'Thinking carefully, no rush.'],
      hungry: ['...Just one bite, really.', 'Rice... I want white rice.', 'Boss, is dinner included today?'],
      sad: ['Sniff... you called me fat.', 'Hmph, I am not talking to you.', 'The wind is a little cold today.'],
      working: ['Work mode, serious face.', 'I will keep an eye on those tokens.'],
      pat: ['Head pat received. One more is fine too.', 'Hmph... I suppose you have good taste.'],
    } }
let moodLines = MOOD_LINES.zh
let manualMood = 'auto'
let bubbleTimer = 0
let patTimer = 0
let state = 'idle'
let view = 'front'
let dragStart = null
let lastMoveX = 0

function pick(list) { return list[Math.floor(Math.random() * list.length)] }
function setBubble(text, duration = 3200) {
  bubble.textContent = text
  bubble.classList.add('show')
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), duration)
}
function setView(next) {
  view = next
  pet.dataset.view = next
}
function setState(next) {
  state = next
  pet.classList.toggle('sleeping', next === 'sleeping')
  pet.classList.toggle('working', next === 'working')
  pet.classList.toggle('thinking', next === 'thinking')
  pet.classList.remove('patting')
  if (!pet.dataset.mood || pet.dataset.mood === 'auto') pet.dataset.mood = next === 'sleeping' ? 'sleepy' : next === 'working' ? 'working' : next === 'thinking' ? 'thinking' : 'calm'
}
function express(mood, speak = true, duration = 0) {
  const map = { calm: 'idle', happy: 'idle', shy: 'idle', angry: 'idle', sleepy: 'sleeping', surprised: 'idle', thinking: 'thinking', hungry: 'idle', sad: 'idle', working: 'working', pat: 'idle' }
  setState(map[mood] || 'idle')
  pet.dataset.mood = mood
  if (mood === 'sleepy') { setView('side'); pet.style.setProperty('--side-flip', '1') }
  else if (state !== 'working') setView('front')
  if (speak) setBubble(pick(moodLines[mood] || moodLines.calm), duration || 3000)
  if (duration) setTimeout(() => { if (pet.dataset.mood === mood && manualMood === 'auto' && mood !== 'sleepy') pet.dataset.mood = 'calm' }, duration)
}
function setExpression(mood) {
  manualMood = mood === 'auto' ? 'auto' : mood
  express(manualMood === 'auto' ? 'calm' : manualMood)
}
function pat() {
  if (state === 'sleeping') {
    setState('idle')
    setView('front')
    setBubble(pick(lines.wake))
    return
  }
  setState('idle')
  pet.classList.remove('patting')
  void pet.offsetWidth
  pet.classList.add('patting')
  clearTimeout(patTimer)
  patTimer = setTimeout(() => pet.classList.remove('patting'), 1050)
  express('happy', true, 2600)
  setBubble(pick(moodLines.pat || moodLines.happy))
}
function sleep() {
  express('sleepy')
}
function work() {
  express('working')
}
function think() {
  express('thinking')
}
function turn() {
  if (state === 'sleeping') return
  const order = ['back', 'side', 'front']
  let i = 0
  setBubble(pick(lines.turn), 2200)
  const timer = setInterval(() => {
    setView(order[i++])
    if (i >= order.length) { clearInterval(timer); setView('front') }
  }, 230)
}
function handleCommand(command) {
  if (command === 'pat') pat()
  else if (command === 'sleep') { state === 'sleeping' ? pat() : sleep() }
  else if (command === 'work') work()
  else if (command === 'turn') turn()
  else if (command.startsWith('expression:')) setExpression(command.slice('expression:'.length))
}

pet.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  dragStart = { x: event.screenX, y: event.screenY, moved: false }
  lastMoveX = event.screenX
  pet.setPointerCapture?.(event.pointerId)
  pet.classList.add('dragging')
  window.chanPet?.dragStart()
})
pet.addEventListener('pointermove', event => {
  if (!dragStart) return
  const dx = event.screenX - dragStart.x
  const dy = event.screenY - dragStart.y
  if (Math.abs(dx) + Math.abs(dy) > 4) {
    dragStart.moved = true
    if (Math.abs(dx) > 2) pet.style.setProperty('--side-flip', dx < 0 ? '-1' : '1')
    if (state !== 'sleeping') setView('side')
  }
})
function finishDrag(event) {
  if (!dragStart) return
  const moved = dragStart.moved
  dragStart = null
  pet.classList.remove('dragging')
  window.chanPet?.dragEnd()
  if (moved) {
    setView('front')
    setBubble(pick(lines.drag), 2200)
  }
  if (event && event.type === 'pointerup' && !moved) pat()
}
pet.addEventListener('pointerup', finishDrag)
pet.addEventListener('pointercancel', finishDrag)
pet.addEventListener('contextmenu', event => {
  event.preventDefault()
  window.chanPet?.menu()
})
window.chanPet?.onDragResult(result => {
  if (!result?.moved) return
  if (state !== 'sleeping') setView('side')
  setTimeout(() => { if (!dragStart && state !== 'sleeping') setView('front') }, 420)
})
window.chanPet?.onCommand(handleCommand)
pet.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pat() }
})
document.addEventListener('dblclick', event => {
  if (!event.target.closest('#pet')) return
  if (state === 'sleeping') pat()
  else sleep()
})

resizeHandle.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  resizeHandle.setPointerCapture?.(event.pointerId)
  window.chanPet?.resizeStart()
})
resizeHandle.addEventListener('pointerup', event => {
  event.preventDefault()
  event.stopPropagation()
  window.chanPet?.resizeEnd()
})
resizeHandle.addEventListener('pointercancel', () => window.chanPet?.resizeEnd())
resizeHandle.addEventListener('keydown', event => {
  if (event.key === 'ArrowUp' || event.key === '+' || event.key === '=') { event.preventDefault(); window.chanPet?.resize('in') }
  if (event.key === 'ArrowDown' || event.key === '-') { event.preventDefault(); window.chanPet?.resize('out') }
})
let wheelAt = 0
window.addEventListener('wheel', event => {
  event.preventDefault()
  const now = Date.now()
  if (now - wheelAt < 110) return
  wheelAt = now
  window.chanPet?.resize(event.deltaY < 0 ? 'in' : 'out')
}, { passive: false })

function fitViewport() {
  const scale = Math.min(window.innerWidth / 360, window.innerHeight / 430)
  document.body.style.transform = `scale(${scale})`
}
window.addEventListener('resize', fitViewport)
fitViewport()

setState('idle')
setView('front')
setTimeout(() => setBubble(pick(lines.hello), 3600), 500)
setTimeout(() => { if (state === 'idle' && !dragStart) turn() }, 26000)
const autoMoods = ['happy', 'shy', 'thinking', 'hungry', 'sleepy', 'surprised', 'angry', 'sad', 'calm']
let idlePats = 0
setInterval(() => {
  if (dragStart || manualMood !== 'auto') return
  idlePats += 1
  const mood = autoMoods[Math.floor(Math.random() * autoMoods.length)]
  express(mood, true, mood === 'sleepy' ? 6500 : 3600)
  if (mood === 'sleepy') setTimeout(() => { if (state === 'sleeping' && manualMood === 'auto') express('calm', false) }, 6600)
}, 12000)

gear.addEventListener('pointerdown', event => {
  if (event.button !== 0) return
  event.preventDefault()
  event.stopPropagation()
  window.chanPet?.settings()
})
gear.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); window.chanPet?.settings() }
})
