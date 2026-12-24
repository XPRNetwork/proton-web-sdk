type MessageHandler = (event: MessageEvent) => void

export const popup = {
  closed: false,
  close() {
    this.closed = true
  },
  postMessage() {},
}

export const otherWindow = {
  closed: false,
  close() {},
  postMessage() {},
}

export const listeners: MessageHandler[] = []

;(globalThis as any).window = {
  addEventListener: (_type: string, handler: MessageHandler) => {
    listeners.push(handler)
  },
  open: () => popup,
}
;(globalThis as any).setInterval = () => 0
