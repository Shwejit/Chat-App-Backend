import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, CheckCheck, ChevronDown, Ellipsis, Hash, MessageCircle, Search, SmilePlus, X } from 'lucide-react'
import { errorText, keyOf, roomName, type Message, type Room } from './api'
import { receiptLabel, type Feed, type Receipts } from './chat-model'
import { Avatar, IconButton } from './ui'

const dayLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const timeLabel = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const dayKey = (value: string) => new Date(value).toDateString()
const emojis = ['🙂', '😂', '❤️', '👍', '🙌', '👀', '✨', '🎉', '🤝', '🔥', '💡', '👋']

export function Conversation({
  room, feed, me, nameOf, receipts, typing, live, sending, draft, setDraft, send,
  fetchHistory, onBottom, back, details, onType, stopTyping,
}: {
  room: Room
  feed: Feed
  me: string
  nameOf: (id: string) => string
  receipts: Receipts
  typing: string[]
  live: boolean
  sending: boolean
  draft: string
  setDraft: (draft: string) => void
  send: (content: string) => Promise<void>
  fetchHistory: (older: boolean) => Promise<void>
  onBottom: (value: boolean) => void
  back: () => void
  details: () => void
  onType: (value: string) => void
  stopTyping: () => void
}) {
  const [atBottom, setAtBottom] = useState(true)
  const [unseen, setUnseen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [emoji, setEmoji] = useState(false)
  const [error, setError] = useState('')
  const [older, setOlder] = useState(false)
  const title = roomName(room)
  const history = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const anchor = useRef<{ height: number; top: number } | null>(null)
  const last = feed.messages.at(-1)
  const lastId = last?.id
  const previousLast = useRef(lastId)
  const stick = useRef(true)
  const isFiltering = Boolean(query.trim())
  const messages = isFiltering
    ? feed.messages.filter((message) => message.content.toLowerCase().includes(query.trim().toLowerCase()))
    : feed.messages

  function jump() {
    const list = history.current
    if (list) list.scrollTop = list.scrollHeight
    stick.current = true
    setAtBottom(true)
    setUnseen(false)
  }

  useLayoutEffect(() => {
    const list = history.current
    if (!list) return
    if (anchor.current && !isFiltering) {
      list.scrollTop = anchor.current.top + list.scrollHeight - anchor.current.height
      anchor.current = null
    } else if (stick.current || last?.sender_id != null && keyOf(last.sender_id) === me && previousLast.current !== lastId) {
      list.scrollTop = list.scrollHeight
    } else if (previousLast.current !== lastId) {
      setUnseen(true)
    }
    previousLast.current = lastId
  }, [feed.messages, last, lastId, me, isFiltering])

  useEffect(() => { onBottom(atBottom && !searching && feed.pages > 0) }, [atBottom, searching, onBottom, feed.pages])

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    const content = draft.trim()
    if (!content || !live || sending) return
    setError('')
    setEmoji(false)
    try {
      await send(content)
      setDraft('')
      jump()
    } catch (failure) {
      setError(errorText(failure))
    }
  }

  async function loadOlder() {
    if (older) return
    setOlder(true)
    setError('')
    const list = history.current
    if (list && !isFiltering) anchor.current = { height: list.scrollHeight, top: list.scrollTop }
    try { await fetchHistory(true) }
    catch (failure) {
      anchor.current = null
      setError(errorText(failure))
    } finally { setOlder(false) }
  }

  function insertEmoji(character: string) {
    const start = input.current?.selectionStart ?? draft.length
    const end = input.current?.selectionEnd ?? start
    const content = draft.slice(0, start) + character + draft.slice(end)
    if (content.length <= 1000) {
      setDraft(content)
      onType(content)
      requestAnimationFrame(() => {
        input.current?.focus()
        input.current?.setSelectionRange(start + character.length, start + character.length)
      })
    }
    setEmoji(false)
  }

  function renderMessage(message: Message, previous?: Message) {
    const self = keyOf(message.sender_id) === me
    const sender = self ? 'You' : message.sender_name || nameOf(keyOf(message.sender_id))
    const sameDay = previous && dayKey(previous.created_at) === dayKey(message.created_at)
    const grouped = sameDay && keyOf(previous.sender_id) === keyOf(message.sender_id)
      && new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() < 120_000
    const delivery = self ? receiptLabel(receipts[keyOf(message.id)]) : undefined
    return <li key={message.id}>
      {!sameDay && <div className="day-divider"><span>{dayLabel(message.created_at)}</span></div>}
      <article className={`message ${self ? 'own' : ''} ${grouped ? 'grouped' : ''}`} aria-label={`${sender} at ${timeLabel(message.created_at)}`}>
        {!self && !grouped && <Avatar name={sender} tone={keyOf(message.sender_id)} />}
        <div className="message-content">
          {!self && !grouped && <span className="sender">{sender}</span>}
          <div className="message-bubble">
            <span>{message.content}</span>
            <span className="message-meta">
              <time dateTime={message.created_at}>{timeLabel(message.created_at)}</time>
              {delivery && <span role="img" title={delivery.label} aria-label={delivery.label} className={`receipt ${delivery.kind}`}>
                {delivery.kind === 'sent' ? <Check size={15} /> : <CheckCheck size={17} />}
              </span>}
            </span>
          </div>
        </div>
      </article>
    </li>
  }

  return <section className="conversation" aria-label={room.direct_peer_id ? `Conversation with ${title}` : `Conversation in ${title}`}>
    <header className="pane-header chat-header">
      <IconButton label="Back to rooms" className="mobile-back" onClick={back}><ArrowLeft /></IconButton>
      {room.direct_peer_id ? <Avatar name={title} tone={keyOf(room.direct_peer_id)} /> :
        <span className="room-symbol"><Hash size={21} /></span>}
      <div className="header-title"><h1>{title}</h1><p>{room.direct_peer_id ? 'Direct message' : `Room #${room.id}`}</p></div>
      <div className="header-actions">
        <IconButton label={searching ? 'Close message search' : 'Find in conversation'} aria-expanded={searching} onClick={() => {
          setSearching(!searching)
          setQuery('')
        }}>{searching ? <X /> : <Search />}</IconButton>
        <IconButton label={room.direct_peer_id ? 'Conversation details' : 'Room details'} onClick={details}><Ellipsis /></IconButton>
      </div>
    </header>
    {searching && <div className="message-search">
      <Search size={17} /><input autoFocus aria-label="Search loaded messages" placeholder="Find in loaded messages…" value={query} onChange={(event) => setQuery(event.target.value)} />
      <span>{query.trim() ? `${messages.length} found` : 'Loaded messages'}</span>
    </div>}
    <div className="history-wrap">
      <div ref={history} className="history" tabIndex={0} aria-label="Message history" onScroll={() => {
        const list = history.current
        if (!list) return
        const bottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40
        stick.current = bottom
        setAtBottom(bottom)
        if (bottom) setUnseen(false)
      }}>
        <div className={`history-inner ${messages.length ? '' : 'empty-history'}`}>
          {!feed.pages && !feed.error && <p role="status" className="placeholder-text">Opening conversation…</p>}
          {feed.error && <div className="inline-error" role="status">{feed.error} <button className="text-button" onClick={() => void fetchHistory(false)}>Retry</button></div>}
          {feed.hasOlder && <button className="quiet history-more" onClick={() => void loadOlder()} disabled={older}><ChevronDown size={15} />{older ? 'Loading…' : 'Load earlier messages'}</button>}
          {!messages.length && feed.pages > 0 && <div className="chat-empty">
            <span className="room-symbol"><MessageCircle /></span>
            <h2>{isFiltering ? 'No matching messages' : 'It starts with a hello.'}</h2>
            <p>{isFiltering ? 'Try a different search or load earlier messages.' : `Send the first message ${room.direct_peer_id ? 'to' : 'in'} ${title}.`}</p>
          </div>}
          {messages.length > 0 && <ol className="message-list">{messages.map((message, index) => renderMessage(message, messages[index - 1]))}</ol>}
        </div>
      </div>
      {!isFiltering && !atBottom && <button className="quiet jump-button" onClick={jump}><ArrowDown size={16} />{unseen ? 'New messages' : 'Latest messages'}</button>}
    </div>
    <footer className="composer-area">
      <div className="typing-line" role="status">
        {typing.length ? <><span className="typing-dots"><i /><i /><i /></span>{typing.length === 1 ? `${nameOf(typing[0])} is typing…` : `${typing.length} people are typing…`}</> : ''}
      </div>
      {error && <div className="inline-error" role="alert">{error}<IconButton label="Dismiss message error" onClick={() => setError('')}><X size={16} /></IconButton></div>}
      <form className="composer" onSubmit={(event) => void submit(event)}>
        <textarea ref={input} rows={2} aria-label="Message" placeholder={`Message ${title}`} value={draft} maxLength={1000} readOnly={sending}
          onChange={(e) => { setDraft(e.target.value); onType(e.target.value) }} onBlur={stopTyping}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void submit()
            }
          }} />
        <div className="composer-tools">
          <div className="emoji-wrap">
            <IconButton label="Insert emoji" aria-expanded={emoji} onClick={() => setEmoji(!emoji)} disabled={sending}><SmilePlus /></IconButton>
            {emoji && <div className="emoji-menu" aria-label="Emojis" onKeyDown={(event) => { if (event.key === 'Escape') setEmoji(false) }}>
              {emojis.map((character) => <button key={character} type="button" onClick={() => insertEmoji(character)}>{character}</button>)}
            </div>}
          </div>
          <span className="composer-hint">{sending ? 'Sending…' : draft.length > 900 ? `${draft.length}/1000` : live ? <><kbd>Shift ↵</kbd> for a new line</> : 'Waiting for live connection'}</span>
          <button type="submit" className="send-button" aria-label="Send message" disabled={!draft.trim() || !live || sending} title="Send message"><ArrowUp size={20} /></button>
        </div>
      </form>
    </footer>
  </section>
}
