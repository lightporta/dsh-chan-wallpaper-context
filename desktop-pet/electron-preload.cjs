'use strict'

const { contextBridge, ipcRenderer } = require('electron')

const controlsMode = process.platform === 'darwin' ? 'native' : 'dsh-only'

contextBridge.exposeInMainWorld('__chanPetEnv', {
  platform: process.platform,
  controlsMode,
})

// Expose the same `window.webkit.messageHandlers.{chanPet,settings}.postMessage`
// bridge used by the macOS WKWebView app so `index.html` and `pet.js` share one protocol.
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
