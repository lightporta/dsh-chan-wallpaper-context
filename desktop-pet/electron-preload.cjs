'use strict'

const { contextBridge, ipcRenderer } = require('electron')

// Expose the exact same `window.webkit.messageHandlers.{chanPet,settings}.postMessage`
// bridge used by the macOS WKWebView app so `index.html`, `pet.js`, and `settings.html`
// run 100% identically across Windows, Linux, and macOS.
contextBridge.exposeInMainWorld('webkit', {
  messageHandlers: {
    chanPet: {
      postMessage(payload) {
        ipcRenderer.send('chanPet', payload)
      },
    },
    settings: {
      postMessage(payload) {
        ipcRenderer.send('settings', payload)
      },
    },
  },
})
