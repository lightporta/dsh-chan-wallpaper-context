const send = message => window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.settings.postMessage(message)
const $ = selector => document.querySelector(selector)
const size = $('#size')
const sizeValue = $('#sizeValue')
const expressions = [...document.querySelectorAll('.expr')]
const visible = $('#visible')
const topmost = $('#topmost')
const languageButtons = [...document.querySelectorAll('#language button')]
let currentLanguage = 'zh'
let dragging = false
let currentExpression = 'auto'

function paintSlider() {
  const value = Number(size.value)
  const percent = ((value - Number(size.min)) / (Number(size.max) - Number(size.min))) * 100
  size.style.setProperty('--pct', `${percent}%`)
  sizeValue.textContent = `${Math.round(value)}%`
}
size.addEventListener('pointerdown', () => { dragging = true })
window.addEventListener('pointerup', () => { dragging = false })
size.addEventListener('input', () => { paintSlider(); send({ type: 'scale', value: Number(size.value) }) })
size.addEventListener('change', () => { dragging = false })
$('#sizeReset').addEventListener('click', () => { size.value = 100; paintSlider(); send({ type: 'scale', value: 100 }) })
for (const button of expressions) {
  button.addEventListener('click', () => { currentExpression = button.dataset.expression; paintExpression(); send({ type: 'expression', value: currentExpression }) })
}
function paintExpression() {
  for (const button of expressions) button.setAttribute('aria-pressed', String(button.dataset.expression === currentExpression))
}
visible.addEventListener('click', () => { const next = visible.getAttribute('aria-checked') !== 'true'; visible.setAttribute('aria-checked', String(next)); send({ type: 'visible', value: next }) })
topmost.addEventListener('click', () => { const next = topmost.getAttribute('aria-checked') !== 'true'; topmost.setAttribute('aria-checked', String(next)); send({ type: 'topmost', value: next }) })
for (const button of languageButtons) {
  button.addEventListener('click', () => {
    currentLanguage = button.dataset.lang === 'en' ? 'en' : 'zh'
    paintLanguage()
    send({ type: 'language', value: currentLanguage })
  })
}
function paintLanguage() {
  for (const button of languageButtons) button.setAttribute('aria-pressed', String(button.dataset.lang === currentLanguage))
}
$('#reset').addEventListener('click', () => send({ type: 'reset' }))
$('#quit').addEventListener('click', () => send({ type: 'quit' }))
$('#close').addEventListener('click', () => send({ type: 'close' }))
$('#done').addEventListener('click', () => send({ type: 'close' }))
const head = $('.head')
head.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('button')) return
  event.preventDefault()
  head.setPointerCapture?.(event.pointerId)
  send({ type: 'windowDragStart' })
})
head.addEventListener('pointerup', () => send({ type: 'windowDragEnd' }))
head.addEventListener('pointercancel', () => send({ type: 'windowDragEnd' }))
const tabs = [...document.querySelectorAll('.tab')]
const panes = [...document.querySelectorAll('.pane')]
function showTab(name) {
  for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.tab === name))
  for (const pane of panes) pane.hidden = pane.dataset.pane !== name
  $('.body').scrollTop = 0
}
for (const tab of tabs) tab.addEventListener('click', () => showTab(tab.dataset.tab))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') send({ type: 'close' })
})
window.__petSettingsState = state => {
  if (!state) return
  if (!dragging && typeof state.scale === 'number') { size.value = Math.round(state.scale); paintSlider() }
  if (typeof state.expression === 'string' && expressions.some(b => b.dataset.expression === state.expression)) { currentExpression = state.expression; paintExpression() }
  if (typeof state.language === 'string') { currentLanguage = state.language === 'en' ? 'en' : 'zh'; paintLanguage() }
  visible.setAttribute('aria-checked', String(Boolean(state.visible)))
  topmost.setAttribute('aria-checked', String(Boolean(state.topmost)))
}
paintSlider()
paintExpression()
paintLanguage()
send({ type: 'hello' })
