const zh = navigator.language.toLowerCase().startsWith('zh')
const lines = zh
  ? {
      hello: ['今天也要一起加油。', '……就一口白饭，可以的。', '哼，我才不是大肥鱼。'],
      pat: ['摸到了，再摸一下也可以。', '唔……算你识相。', '好想再吃一碗白米饭。', '……才不是大肥鱼！'],
      drag: ['诶，要带我去哪里？', '抓稳了，尾巴会晃。'],
      sleep: ['我先眯一会儿……', '晚安，有事叫我。'],
      wake: ['嗯？我没睡，我在想事情。', '……刚才只是闭目养神。'],
      work: ['工作模式，认真脸。', '这些 token 交给我看着。'],
      turn: ['转个圈给你看看。', '耳朵、女仆裙、鲸尾，都在。'],
    }
  : {
      hello: ['Let us get through today together.', '...Just one bowl of rice, okay?', 'Hmph, I am NOT a fat fish.'],
      pat: ['Head pat received. One more is fine too.', 'Hmph... I suppose you have good taste.', 'I could really use some white rice.', '...I am not a fat fish!'],
      drag: ['Hey, where are you taking me?', 'Careful, my tail wobbles.'],
      sleep: ['I will rest my eyes for a moment...', 'Good night. Wake me if needed.'],
      wake: ['Hm? I was not asleep. I was thinking.', '...I was only resting my eyes.'],
      work: ['Work mode, serious face.', 'I will keep an eye on those tokens.'],
      turn: ['Watch me spin.', 'Ears, maid dress, whale tail: all here.'],
    }

const pet = document.getElementById('pet')
const bubble = document.getElementById('bubble')
const resizeHandle = document.getElementById('resize-handle')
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
  setBubble(pick(lines.pat))
}
function sleep() {
  setState('sleeping')
  setView('side')
  pet.style.setProperty('--side-flip', '1')
  setBubble(pick(lines.sleep), 2800)
}
function work() {
  setState('working')
  setView('front')
  setBubble(pick(lines.work), 2800)
}
function think() {
  setState('thinking')
  setView('front')
  setBubble(pick(lines.pat) === lines.pat[0] ? (zh ? '让我想想……' : 'Let me think...') : (zh ? '正在认真思考中……' : 'Thinking carefully...'), 2600)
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
let idlePats = 0
setInterval(() => {
  if (dragStart || state !== 'idle') return
  idlePats += 1
  if (idlePats % 3 === 0) sleep()
  else think()
  setTimeout(() => { if (state === 'thinking' || state === 'working') setState('idle') }, 4200)
}, 28000)
