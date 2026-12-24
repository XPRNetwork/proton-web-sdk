type MessageHandler = (event: MessageEvent) => void

export const popup = {
  closed: false,
  lastMessage: null as {data: unknown; origin: string} | null,
  close() {
    this.closed = true
  },
  postMessage(data: unknown, origin: string) {
    this.lastMessage = {data, origin}
  },
}

export const otherWindow = {
  closed: false,
  close() {},
  postMessage() {},
}

export const listeners: MessageHandler[] = []
export const intervals: Array<() => void> = []

;(globalThis as any).window = {
  location: {href: 'https://app.example/'},
  addEventListener: (_type: string, handler: MessageHandler) => {
    listeners.push(handler)
  },
  open: () => popup,
}
;(globalThis as any).setInterval = (handler: () => void) => {
  intervals.push(handler)
  return intervals.length
}
