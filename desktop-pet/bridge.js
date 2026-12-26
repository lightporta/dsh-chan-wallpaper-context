(function () {
  var handlers = { dragResult: null, command: null, liveEvent: null, impact: null, roamDone: null, flags: null }
  function post(payload) {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chanPet) {
      window.webkit.messageHandlers.chanPet.postMessage(payload)
    }
  }
  window.chanPet = {
    dragStart: function () { post({ type: 'dragStart' }) },
    dragEnd: function () { post({ type: 'dragEnd' }) },
    roamStep: function (dx, durationMs) { post({ type: 'roamStep', dx: dx, durationMs: durationMs }) },
    roamStop: function () { post({ type: 'roamStop' }) },
    menu: function () { post({ type: 'menu' }) },
    resize: function (direction) { post({ type: 'resize', direction: direction }) },
    resizeStart: function () { post({ type: 'resizeStart' }) },
    resizeEnd: function () { post({ type: 'resizeEnd' }) },
    settings: function () { post({ type: 'settings' }) },
    onDragResult: function (callback) { handlers.dragResult = callback },
    onCommand: function (callback) { handlers.command = callback },
    onLiveEvent: function (callback) { handlers.liveEvent = callback },
    onImpact: function (callback) { handlers.impact = callback },
    onRoamDone: function (callback) { handlers.roamDone = callback },
    onFlags: function (callback) { handlers.flags = callback },
  }
  window.__chanPetResult = function (result) { if (handlers.dragResult) handlers.dragResult(result) }
  window.__chanPetCommand = function (command) { if (handlers.command) handlers.command(command) }
  window.__chanPetExpression = function (name) { if (handlers.command) handlers.command('expression:' + name) }
  window.__chanPetLiveEvent = function (event) { if (handlers.liveEvent) handlers.liveEvent(event) }
  window.__chanPetImpact = function (info) { if (handlers.impact) handlers.impact(info) }
  window.__chanPetRoamDone = function (info) { if (handlers.roamDone) handlers.roamDone(info) }
  window.__chanPetFlags = function (flags) { if (handlers.flags) handlers.flags(flags) }
})()
