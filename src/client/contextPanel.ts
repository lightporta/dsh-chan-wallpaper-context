export interface ContextPanelStore {
  subscribe(listener: () => void): () => void
  getSnapshot(): boolean
  set(open: boolean): void
}

const stores = new Map<string, ContextPanelStore>()

export function contextPanelOf(sessionId: string): ContextPanelStore {
  const key = sessionId || ''
  const existing = stores.get(key)
  if (existing !== undefined) return existing
  let open = false
  const listeners = new Set<() => void>()
  const store: ContextPanelStore = {
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot: () => open,
    set(next) {
      if (next === open) return
      open = next
      for (const listener of [...listeners]) listener()
    },
  }
  stores.set(key, store)
  return store
}

export function openContextPanel(sessionId = ''): void {
  const key = sessionId || ''
  for (const [otherKey, otherStore] of stores) {
    if (otherKey !== key) otherStore.set(false)
  }
  contextPanelOf(key).set(true)
}

export function closeContextPanel(sessionId = ''): void {
  contextPanelOf(sessionId).set(false)
}
