(function () {
  var handlers = { dragResult: null, command: null }
  window.chanPet = {
    dragStart: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'dragStart' }) },
    dragEnd: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'dragEnd' }) },
    menu: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'menu' }) },
    resize: function (direction) { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'resize', direction: direction }) },
    resizeStart: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'resizeStart' }) },
    resizeEnd: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'resizeEnd' }) },
    settings: function () { window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet.postMessage({ type: 'settings' }) },
    onDragResult: function (callback) { handlers.dragResult = callback },
    onCommand: function (callback) { handlers.command = callback },
  }
  window.__chanPetResult = function (result) { if (handlers.dragResult) handlers.dragResult(result) }
  window.__chanPetCommand = function (command) { if (handlers.command) handlers.command(command) }
  window.__chanPetExpression = function (name) { if (handlers.command) handlers.command('expression:' + name) }
})()
