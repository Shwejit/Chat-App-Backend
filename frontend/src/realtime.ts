import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { getAccessToken, refreshToken, type Id, type Message, type Receipt } from './api'

type Status = 'connecting' | 'live' | 'offline'
type Events = {
  'new-message': (message: Message) => void
  'direct-chat-created': (event: { roomId: Id }) => void
  'user-typing': (event: { userId: Id }) => void
  'user-stop-typing': (event: { userId: Id }) => void
  'user-online': (event: { userId: Id }) => void
  'user-offline': (event: { userId: Id }) => void
  'messages-seen': (event: { roomId: Id; receipts: Receipt[] }) => void
  'message-delivered-update': (receipt: Receipt) => void
  'error-message': (event: { message: string }) => void
}
type Commands = {
  'join-room': (room: string, acknowledge: (result: { ok: boolean; message?: string }) => void) => void
  'typing': (event: { roomId: string }) => void
  'stop-typing': (event: { roomId: string }) => void
  'send-message': (event: { roomId: string; content: string }) => void
  'message-seen': (event: { roomId: string }) => void
  'message-delivered': (event: { messageId: Id }) => void
}
type ChatSocket = Socket<Events, Commands>

type Callbacks = {
  connected: () => void
  directChat: () => void
  message: (message: Message) => void
  typing: (id: Id, active: boolean) => void
  presence: (id: Id, online: boolean) => void
  receipts: (receipts: Receipt[]) => void
  error: (message: string) => void
}

export function useRealtime(room: string, callbacks: Callbacks) {
  const socketRef = useRef<ChatSocket | null>(null)
  const handlers = useRef(callbacks)
  const [status, setStatus] = useState<Status>('connecting')
  const [attempt, setAttempt] = useState(0)
  useLayoutEffect(() => { handlers.current = callbacks }, [callbacks])

  useEffect(() => {
    let disposed = false
    let retried = false
    setStatus('connecting')
    // The backend reads the raw token from the Authorization handshake header.
    const socket: ChatSocket = io({
      autoConnect: false,
      forceNew: true,
      transports: ['polling'],
      extraHeaders: { Authorization: getAccessToken() },
      timeout: 7000,
    })
    socketRef.current = socket
    socket.on('connect', async () => {
      retried = false
      handlers.current.connected()
      if (room) {
        try {
          const result = await socket.timeout(5000).emitWithAck('join-room', room)
          if (disposed || !socket.connected) return
          if (!result.ok) {
            setStatus('offline')
            handlers.current.error(result.message || 'Could not open this conversation.')
            return
          }
        } catch {
          if (!disposed) setStatus('offline')
          return
        }
      }
      setStatus('live')
    })
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', async (error) => {
      setStatus('offline')
      if (error.message !== 'Authentication Error' || retried) return
      retried = true
      try {
        const authorization = await refreshToken()
        if (disposed) return
        socket.io.opts.extraHeaders = { Authorization: authorization }
        socket.connect()
      } catch {
        if (!disposed) handlers.current.error('Live sign-in expired. Try reconnecting or sign in again.')
      }
    })
    socket.on('new-message', (message) => handlers.current.message(message))
    socket.on('direct-chat-created', () => handlers.current.directChat())
    socket.on('user-typing', ({ userId }) => handlers.current.typing(userId, true))
    socket.on('user-stop-typing', ({ userId }) => handlers.current.typing(userId, false))
    socket.on('user-online', ({ userId }) => handlers.current.presence(userId, true))
    socket.on('user-offline', ({ userId }) => handlers.current.presence(userId, false))
    socket.on('message-delivered-update', (receipt) => handlers.current.receipts([receipt]))
    socket.on('messages-seen', ({ receipts }) => handlers.current.receipts(receipts))
    socket.on('error-message', ({ message }) => handlers.current.error(message))
    socket.connect()
    return () => {
      disposed = true
      socketRef.current = null
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [room, attempt])

  const emit = useCallback(<K extends Exclude<keyof Commands, 'join-room'>>(event: K, data: Parameters<Commands[K]>[0]) => {
    const socket = socketRef.current
    if (!socket?.connected) return false
    // Socket.IO's generic emit type cannot keep the payload correlated after key indexing.
    const send = socket.emit as (name: K, payload: Parameters<Commands[K]>[0]) => ChatSocket
    send.call(socket, event, data)
    return true
  }, [])
  const reconnect = useCallback(() => setAttempt((value) => value + 1), [])
  return { status, emit, reconnect }
}
