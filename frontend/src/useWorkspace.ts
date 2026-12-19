import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorText, keyOf, type Id, type Message, type Room, type User } from './api'
import { mergeMessages, mergeReceipts, PAGE_SIZE, type Feed, type Notice, type Receipts } from './chat-model'
import { readPreference, savePreference } from './preferences'
import { useRealtime } from './realtime'

const emptyFeed: Feed = { messages: [], pages: 0, hasOlder: false, error: '' }
type PendingSend = { room: string; content: string; finish: (error?: string) => void }

export function useWorkspace(user: User, room: string, viewing: boolean) {
  const me = keyOf(user.id)
  const [rooms, setRooms] = useState<Room[]>([])
  const [roomStatus, setRoomStatus] = useState({ loading: true, error: '' })
  const roomRequest = useRef(0)
  const [feeds, setFeeds] = useState<Record<string, Feed>>({})
  const feedRef = useRef<Record<string, Feed>>({})
  const flights = useRef(new Map<string, Promise<void>>())
  const [notices, setNotices] = useState<Notice[]>([])
  const [receipts, setReceipts] = useState<Receipts>({})
  const [online, setOnline] = useState<Record<string, boolean>>({})
  const [typing, setTyping] = useState<Record<string, true>>({})
  const typingTimers = useRef(new Map<string, number>())
  const localTyping = useRef<{ room: string; timer: number; announcedAt: number } | undefined>(undefined)
  const pending = useRef<PendingSend | null>(null)
  const [sending, setSending] = useState(false)
  const [alert, setAlert] = useState('')
  const deliveryQueue = useRef(new Map<string, Id>())
  const [seenVersion, bumpSeen] = useState(0)
  const [acknowledged] = useState(() => new Set(readPreference<string[]>(`delivered:${me}`, [])))
  const context = useRef({ room, viewing })
  context.current = { room, viewing }

  const refreshRooms = useCallback(async (background = false) => {
    const request = ++roomRequest.current
    if (!background) setRoomStatus({ loading: true, error: '' })
    try {
      const next = await api.rooms()
      if (request === roomRequest.current) {
        setRooms(next)
        setRoomStatus({ loading: false, error: '' })
      }
      return next
    } catch (error) {
      if (request === roomRequest.current) {
        setRoomStatus((previous) => background && !previous.loading ? previous : { loading: false, error: errorText(error) })
      }
      throw error
    }
  }, [])

  useEffect(() => { void refreshRooms().catch(() => {}) }, [refreshRooms])

  const updateFeed = useCallback((id: string, update: (feed: Feed) => Feed) => {
    feedRef.current = { ...feedRef.current, [id]: update(feedRef.current[id] || emptyFeed) }
    setFeeds(feedRef.current)
  }, [])

  const capture = useCallback((id: string, message: Message) => {
    if (keyOf(message.sender_id) === me) return
    const read = context.current.room === id && context.current.viewing
    setNotices((previous) => {
      if (previous.some((item) => keyOf(item.message.id) === keyOf(message.id))) return previous
      return [{ room: id, message, read }, ...previous].slice(0, 100)
    })
    const messageKey = keyOf(message.id)
    if (!acknowledged.has(messageKey)) {
      deliveryQueue.current.set(messageKey, message.id)
      bumpSeen((value) => value + 1)
    }
  }, [acknowledged, me])

  const fetchHistory = useCallback((id: string, older = false) => {
    const requestKey = `${id}:${older ? 'older' : 'latest'}`
    const inflight = flights.current.get(requestKey)
    if (inflight) return inflight
    const first = feedRef.current[id] || emptyFeed
    const page = older ? first.pages + 1 : 1
    const request = api.messages(id, page, PAGE_SIZE).then((messages) => {
      const before = feedRef.current[id] || emptyFeed
      const latest = before.messages.at(-1)
      updateFeed(id, (feed) => ({
        messages: mergeMessages(feed.messages, messages),
        pages: Math.max(feed.pages, page),
        hasOlder: older || feed.pages < 2 ? messages.length === PAGE_SIZE : feed.hasOlder,
        error: '',
      }))
      if (older || !before.pages) return
      const known = new Set(before.messages.map((message) => keyOf(message.id)))
      for (const message of messages.slice().reverse()) {
        if (!known.has(keyOf(message.id)) && (!latest || Number(message.id) > Number(latest.id))) {
          capture(id, message)
        }
      }
    }).catch((error) => {
      if (!older) updateFeed(id, (feed) => ({ ...feed, error: errorText(error) }))
      if (older) throw error
    }).finally(() => { flights.current.delete(requestKey) })
    flights.current.set(requestKey, request)
    return request
  }, [capture, updateFeed])

  const { emit, status, reconnect } = useRealtime(room, {
    connected() {
      void refreshRooms(true).catch(() => {})
      if (room) void fetchHistory(room)
    },
    directChat() {
      void refreshRooms(true).catch(() => {})
    },
    message(message) {
      const id = keyOf(message.room_id ?? room)
      if (!feeds[id] && !rooms.some((item) => keyOf(item.id) === id)) {
        void refreshRooms(true).catch(() => {})
      }
      updateFeed(id, (feed) => ({ ...feed, messages: mergeMessages(feed.messages, [message]) }))
      if (keyOf(message.sender_id) !== me) capture(id, message)
      const outgoing = pending.current
      if (outgoing?.room === id && outgoing.content === message.content && keyOf(message.sender_id) === me) {
        outgoing.finish()
      }
    },
    typing(id, active) {
      if (!room || keyOf(id) === me) return
      const sender = keyOf(id)
      window.clearTimeout(typingTimers.current.get(sender))
      const clear = () => {
        typingTimers.current.delete(sender)
        setTyping((previous) => {
          const next = { ...previous }
          delete next[sender]
          return next
        })
      }
      if (!active) {
        clear()
        return
      }
      setTyping((previous) => ({ ...previous, [sender]: true }))
      typingTimers.current.set(sender, window.setTimeout(clear, 3500))
    },
    presence(id, active) { setOnline((previous) => ({ ...previous, [keyOf(id)]: active })) },
    receipts(updates) {
      setReceipts((previous) => mergeReceipts(previous, updates))
      // Another tab may have confirmed a receipt. Keep this browser from resetting it.
      for (const receipt of updates) {
        if (keyOf(receipt.user_id) !== me) continue
        const id = keyOf(receipt.message_id)
        deliveryQueue.current.delete(id)
        acknowledged.add(id)
      }
      if (updates.some((receipt) => keyOf(receipt.user_id) === me)) {
        savePreference(`delivered:${me}`, Array.from(acknowledged).slice(-2000))
      }
    },
    error(message) {
      setAlert(message === 'Join room first' ? 'Join this room before sending a message.' : 'The live server could not complete the last action.')
    },
  })

  useEffect(() => {
    if (!room) return
    void fetchHistory(room)
  }, [room, fetchHistory])

  useEffect(() => {
    let disposed = false
    let timer = 0
    const sync = async () => {
      const ids = rooms.map(({ id }) => keyOf(id))
      for (let i = 0; i < ids.length && !disposed; i += 4) {
        await Promise.all(ids.slice(i, i + 4).map((id) => fetchHistory(id)))
      }
      if (!disposed) timer = window.setTimeout(sync, document.hidden ? 15_000 : 5000)
    }
    void sync()
    return () => { disposed = true; window.clearTimeout(timer) }
  }, [rooms, fetchHistory])

  useEffect(() => {
    if (status !== 'live' || !deliveryQueue.current.size) return
    const timer = window.setTimeout(() => {
      for (const [id, messageId] of deliveryQueue.current) {
        if (!emit('message-delivered', { messageId })) return
        deliveryQueue.current.delete(id)
        acknowledged.add(id)
      }
      savePreference(`delivered:${me}`, Array.from(acknowledged).slice(-2000))
      bumpSeen((value) => value + 1)
    }, 240)
    return () => window.clearTimeout(timer)
  }, [acknowledged, emit, me, status, seenVersion])

  useEffect(() => {
    if (!room || !viewing) return
    setNotices((previous) => previous.some((item) => item.room === room && !item.read)
      ? previous.map((item) => item.room === room ? { ...item, read: true } : item)
      : previous)
    if (status !== 'live') return
    const markSeen = () => {
      if (context.current.room === room && context.current.viewing && !deliveryQueue.current.size) {
        emit('message-seen', { roomId: room })
      }
    }
    const first = window.setTimeout(markSeen, 450)
    const followUp = window.setTimeout(markSeen, 1600)
    return () => { window.clearTimeout(first); window.clearTimeout(followUp) }
  }, [room, viewing, status, emit, seenVersion])

  useEffect(() => {
    setTyping({})
    const timers = typingTimers.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
      window.clearTimeout(localTyping.current?.timer)
      localTyping.current = undefined
    }
  }, [room, status])

  const stopTyping = () => {
    const active = localTyping.current
    if (!active) return
    window.clearTimeout(active.timer)
    localTyping.current = undefined
    if (active.room === room) emit('stop-typing', { roomId: room })
  }
  const announceTyping = (content: string) => {
    if (!room || status !== 'live' || !content.trim()) {
      stopTyping()
      return
    }
    const active = localTyping.current
    window.clearTimeout(active?.timer)
    const now = Date.now()
    const shouldAnnounce = !active || active.room !== room || now - active.announcedAt > 1900
    if (shouldAnnounce) emit('typing', { roomId: room })
    localTyping.current = {
      room,
      announcedAt: shouldAnnounce ? now : active.announcedAt,
      timer: window.setTimeout(stopTyping, 1700),
    }
  }

  const send = (content: string) => {
    if (!room || pending.current) return Promise.reject(new Error('Wait for the previous message to finish sending.'))
    return new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        void fetchHistory(room)
        pending.current?.finish('The server did not confirm this message. Check the conversation before resending.')
      }, 8000)
      pending.current = {
        room,
        content,
        finish(error) {
          window.clearTimeout(timeout)
          pending.current = null
          setSending(false)
          if (error) reject(new Error(error))
          else resolve()
        },
      }
      stopTyping()
      if (!emit('send-message', { roomId: room, content })) {
        pending.current.finish('The live connection is offline. Your draft is still here.')
        return
      }
      setSending(true)
    })
  }

  return {
    rooms, roomStatus, refreshRooms, feeds, feed: feeds[room] || emptyFeed, fetchHistory,
    notices, markNoticesRead: () => setNotices((previous) => previous.map((item) => ({ ...item, read: true }))),
    receipts, online, typing, status, reconnect, sending, send, announceTyping, stopTyping,
    alert, clearAlert: () => setAlert(''),
  }
}
