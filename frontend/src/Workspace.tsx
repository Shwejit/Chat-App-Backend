import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Bell, Check, ChevronRight, Clipboard, Hash, LogOut, MessageCircle, MessageSquare, Plus, Radio, Search, Ticket, Users, X } from 'lucide-react'
import { api, errorText, keyOf, roomName, type Presence, type Room, type User } from './api'
import { Conversation } from './Conversation'
import { RoomMembers } from './RoomMembers'
import { inviteRoom, readPreference, savePreference } from './preferences'
import { Avatar, Brand, IconButton, Modal, ThemeButton, WaveArt } from './ui'
import { useWorkspace } from './useWorkspace'

type Screen = 'rooms' | 'activity' | 'people'
type Dialog = 'create' | 'join' | 'details' | 'members' | 'account' | 'switcher' | 'leave' | null
const previewTime = (value: string) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function normalizeRoom(value: string) {
  const direct = value.trim().replace(/^#/, '')
  let id = direct
  try { id = new URL(direct).searchParams.get('room') || '' } catch { /* Plain room ID. */ }
  return /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id)) ? id : ''
}

export function Workspace({ user, dark, toggleTheme, onLogout }: {
  user: User
  dark: boolean
  toggleTheme: () => void
  onLogout: () => void
}) {
  const me = keyOf(user.id)
  const [screen, setScreen] = useState<Screen>('rooms')
  const [roomId, setRoomId] = useState(() => inviteRoom() || readPreference(`room:${me}`, ''))
  const [chatOpen, setChatOpen] = useState(Boolean(inviteRoom()))
  const [dialog, setDialog] = useState<Dialog>(null)
  const [field, setField] = useState('')
  const [filter, setFilter] = useState('')
  const [peopleFilter, setPeopleFilter] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [people, setPeople] = useState<User[]>([])
  const [peopleStatus, setPeopleStatus] = useState({ loading: false, error: '' })
  const [person, setPerson] = useState<User | null>(null)
  const [presence, setPresence] = useState<Presence | null>(null)
  const [presenceError, setPresenceError] = useState('')
  const [atBottom, setAtBottom] = useState(false)
  const [focused, setFocused] = useState(() => !document.hidden && document.hasFocus())
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 720px)').matches)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [copied, setCopied] = useState(false)
  const inviteInput = useRef<HTMLInputElement>(null)
  const [desktopAlerts, setDesktopAlerts] = useState(() => readPreference(`desktop-alerts:${me}`, false))
  const [joined, setJoined] = useState<Set<string>>(() => new Set())
  const invited = useRef(inviteRoom())
  const lookupAttempts = useRef(new Set<string>())
  const workspace = useWorkspace(user, joined.has(roomId) ? roomId : '', screen === 'rooms' && (!compact || chatOpen) && focused && atBottom && !dialog && !person)
  const { rooms, roomStatus, fetchHistory, send, notices } = workspace
  const activeRoom = rooms.find((item) => keyOf(item.id) === roomId)
  const count = notices.filter((item) => !item.read).length
  const names = useMemo(() => new Map(people.map((item) => [keyOf(item.id), item.name])), [people])
  const nameOf = (id: string) => id === me ? user.name : names.get(id) || `User #${id}`
  const latestNotice = notices[0]
  const notified = useRef(new Set<string>())
  const activePresence = person ? workspace.online[keyOf(person.id)] : undefined

  const open = useCallback((next: Dialog, value = '') => {
    setIssue('')
    setField(value)
    setCopied(false)
    setDialog(next)
  }, [])

  const refreshPeople = useCallback(async () => {
    setPeopleStatus({ loading: true, error: '' })
    try {
      setPeople(await api.people())
      setPeopleStatus({ loading: false, error: '' })
    } catch (failure) { setPeopleStatus({ loading: false, error: errorText(failure) }) }
  }, [])

  useEffect(() => { void refreshPeople() }, [refreshPeople])

  useEffect(() => {
    const recent = [...Object.keys(workspace.typing)]
    if (latestNotice) recent.push(keyOf(latestNotice.message.sender_id))
    const missing = recent.filter((id) => !names.has(id) && !lookupAttempts.current.has(id))
    if (!missing.length) return
    missing.forEach((id) => lookupAttempts.current.add(id))
    void refreshPeople()
  }, [latestNotice, names, refreshPeople, workspace.typing])

  useEffect(() => {
    if (roomStatus.loading || roomStatus.error) return
    const membership = new Set(rooms.map(({ id }) => keyOf(id)))
    setJoined(membership)
    if (invited.current) {
      if (!membership.has(invited.current)) open('join', invited.current)
      invited.current = ''
    }
    if (roomId && !membership.has(roomId)) setRoomId('')
  }, [rooms, roomStatus, roomId, open])

  useEffect(() => {
    savePreference(`room:${me}`, roomId)
    if (roomId && joined.has(roomId) && inviteRoom()) {
      const url = new URL(location.href)
      if (url.searchParams.get('room') === roomId) {
        url.searchParams.delete('room')
        history.replaceState(null, '', url)
      }
    }
  }, [joined, roomId, me])

  useEffect(() => {
    const updateFocus = () => setFocused(!document.hidden && document.hasFocus())
    const breakpoint = matchMedia('(max-width: 720px)')
    const resize = () => setCompact(breakpoint.matches)
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('dialog[open]')) open('switcher')
      }
    }
    document.addEventListener('visibilitychange', updateFocus)
    window.addEventListener('focus', updateFocus)
    window.addEventListener('blur', updateFocus)
    window.addEventListener('keydown', shortcut)
    breakpoint.addEventListener('change', resize)
    return () => {
      document.removeEventListener('visibilitychange', updateFocus)
      window.removeEventListener('focus', updateFocus)
      window.removeEventListener('blur', updateFocus)
      window.removeEventListener('keydown', shortcut)
      breakpoint.removeEventListener('change', resize)
    }
  }, [open])

  const selectRoom = useCallback((id: string) => {
    if (id !== roomId) setAtBottom(false)
    setRoomId(id)
    setChatOpen(true)
    setScreen('rooms')
    setDialog(null)
  }, [roomId])

  useEffect(() => {
    if (!latestNotice || latestNotice.read || !desktopAlerts || focused ||
        !('Notification' in window) || Notification.permission !== 'granted') return
    const id = keyOf(latestNotice.message.id)
    if (notified.current.has(id)) return
    notified.current.add(id)
    const activityRoom = rooms.find((item) => keyOf(item.id) === latestNotice.room)
    try {
      const notification = new Notification(activityRoom ? roomName(activityRoom) : 'Samewave', {
        body: 'New message in Samewave',
        tag: `samewave-${latestNotice.room}`,
      })
      notification.onclick = () => {
        window.focus()
        selectRoom(latestNotice.room)
        notification.close()
      }
    } catch {
      // Some browsers grant permission but only support service-worker notifications.
    }
  }, [desktopAlerts, focused, latestNotice, rooms, selectRoom])

  useEffect(() => {
    if (!person) return
    let active = true
    setPresence(null)
    setPresenceError('')
    api.presence(person.id).then((value) => { if (active) setPresence(value) }).catch((failure) => {
      if (active) setPresenceError(errorText(failure))
    })
    return () => { active = false }
  }, [person, activePresence])

  const roomResults = (term: string) => rooms.filter((item) => roomName(item).toLowerCase().includes(term.trim().toLowerCase()) ||
    !item.direct_peer_id && keyOf(item.id) === term.trim().replace(/^#/, '')).sort((a, b) => {
    const stamp = (item: Room) => new Date(workspace.feeds[keyOf(item.id)]?.messages.at(-1)?.created_at || item.created_at).getTime()
    return stamp(b) - stamp(a)
  })
  const roomOptions = roomResults(filter)
  const groupRooms = roomOptions.filter((item) => !item.direct_peer_id)
  const directChats = roomOptions.filter((item) => item.direct_peer_id)
  const preview = (room: Room) => workspace.feeds[keyOf(room.id)]?.messages.at(-1)
  const conversationName = (id: string) => {
    const conversation = rooms.find((item) => keyOf(item.id) === id)
    return conversation ? roomName(conversation) : `Room #${id}`
  }
  const unread = (id: string) => notices.filter((item) => !item.read && item.room === id).length
  const isChat = screen === 'rooms' && Boolean(activeRoom)
  const invite = new URL('/', import.meta.env.VITE_PUBLIC_ORIGIN || location.origin)
  if (activeRoom && !activeRoom.direct_peer_id) invite.searchParams.set('room', keyOf(activeRoom.id))
  const localInvite = /^localhost$|^127\.|^\[::1\]$/i.test(invite.hostname)
  const shareLink = `https://wa.me/?text=${encodeURIComponent(activeRoom ? `Join ${roomName(activeRoom)} on Samewave: ${invite.href}` : invite.href)}`

  function navigate(next: Screen) {
    setScreen(next)
    if (next === 'rooms') setChatOpen(false)
    if (next === 'people') void refreshPeople()
  }

  async function roomAction(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const value = field.trim()
    const key = normalizeRoom(value)
    if (dialog === 'create' && value.length < 3) return setIssue('Room names need at least three characters.')
    if (dialog === 'join' && !key) return setIssue('Enter a room number or a Samewave room link.')
    setBusy(true)
    setIssue('')
    let membershipSaved = false
    try {
      if (dialog === 'create') {
        const result = await api.createRoom(value)
        membershipSaved = true
        await workspace.refreshRooms()
        selectRoom(keyOf(result.id))
      } else if (dialog === 'join') {
        if (rooms.some((item) => keyOf(item.id) === key && item.direct_peer_id)) {
          throw new Error('Open this direct chat from your conversation list.')
        }
        if (!joined.has(key)) {
          try { await api.joinRoom(key); membershipSaved = true }
          catch (failure) {
            const current = await workspace.refreshRooms()
            if (!current.some((item) => keyOf(item.id) === key)) throw failure
          }
        }
        await workspace.refreshRooms()
        selectRoom(key)
      } else if (dialog === 'leave' && activeRoom) {
        await api.leaveRoom(roomId)
        workspace.stopTyping()
        setJoined((previous) => new Set([...previous].filter((id) => id !== roomId)))
        setDrafts((previous) => { const next = { ...previous }; delete next[roomId]; return next })
        selectRoom('')
        setChatOpen(false)
        await workspace.refreshRooms()
      }
    } catch (failure) {
      if (membershipSaved) {
        setDialog(null)
      } else {
        setIssue(errorText(failure))
      }
    }
    finally { setBusy(false) }
  }

  async function copyLink() {
    setIssue('')
    try {
      await navigator.clipboard.writeText(invite.href)
      setCopied(true)
    } catch {
      setCopied(false)
      inviteInput.current?.focus()
      inviteInput.current?.select()
      setIssue('Select Copy from your device’s menu or press Ctrl+C / Cmd+C.')
    }
  }

  async function openDirectChat(peer: User) {
    if (busy) return
    setBusy(true)
    setPresenceError('')
    try {
      const id = keyOf(await api.openDirectChat(peer.id))
      await workspace.refreshRooms()
      setPerson(null)
      selectRoom(id)
    } catch (failure) {
      setPresenceError(errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  async function toggleAlerts() {
    setIssue('')
    if (desktopAlerts) {
      setDesktopAlerts(false)
      savePreference(`desktop-alerts:${me}`, false)
      return
    }
    try {
      if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') {
        setIssue('Allow notifications for this site in your browser to enable desktop alerts.')
        return
      }
      setDesktopAlerts(true)
      savePreference(`desktop-alerts:${me}`, true)
    } catch { setIssue('Desktop alerts are unavailable in this browser.') }
  }

  async function inspectPerson(id: string) {
    setIssue('')
    const match = people.find((item) => keyOf(item.id) === id)
    if (match) { setPerson(match); return }
    try { setPerson(await api.person(id)) }
    catch (failure) { setIssue(errorText(failure)) }
  }

  const dialogTitle = {
    create: 'Create a room', join: 'Join a room', details: activeRoom?.direct_peer_id ? 'Conversation details' : 'Room details',
    members: 'Group members', account: 'Your account', switcher: 'Find a room', leave: 'Leave this room?',
  } as const

  const renderRoom = (item: Room) => {
    const id = keyOf(item.id)
    const last = preview(item)
    const badge = unread(id)
    const selected = id === roomId && screen === 'rooms'
    return <button key={id} className={`room-row ${selected ? 'room-active' : ''}`} aria-current={selected ? 'true' : undefined}
      onClick={() => { if (id !== roomId) workspace.stopTyping(); selectRoom(id) }}>
      {item.direct_peer_id ? <Avatar name={roomName(item)} tone={keyOf(item.direct_peer_id)} /> :
        <span className="room-symbol"><Hash size={19} /></span>}
      <span className="room-row-body"><strong>{roomName(item)}</strong><span>{last ? `${keyOf(last.sender_id) === me ? 'You: ' : ''}${last.content}` : item.direct_peer_id ? 'Direct message' : `Room #${id}`}</span></span>
      <span className="room-row-tail">{last && <time dateTime={last.created_at}>{previewTime(last.created_at)}</time>}{badge > 0 && <span className="badge">{badge}</span>}</span>
    </button>
  }

  return <main className={`workspace ${screen !== 'rooms' || isChat && chatOpen ? 'content-open' : ''}`}>
    <nav className="rail" aria-label="Workspace">
      <div className="rail-brand"><Brand wordmark={false} /></div>
      <div className="rail-links">
        <button className={screen === 'rooms' ? 'nav-active' : ''} onClick={() => navigate('rooms')} aria-current={screen === 'rooms' ? 'page' : undefined}><MessageSquare /><span>Rooms</span></button>
        <button className={screen === 'activity' ? 'nav-active' : ''} onClick={() => navigate('activity')} aria-current={screen === 'activity' ? 'page' : undefined}><Bell />{count > 0 && <i className="nav-dot" />}<span>Activity</span></button>
        <button className={screen === 'people' ? 'nav-active' : ''} onClick={() => navigate('people')} aria-current={screen === 'people' ? 'page' : undefined}><Users /><span>People</span></button>
      </div>
      <div className="rail-footer"><ThemeButton dark={dark} toggle={toggleTheme} /><IconButton label="Your account" className="account-button" onClick={() => open('account')}><Avatar name={user.name} tone={me} /></IconButton></div>
    </nav>

    <aside className="rooms-sidebar" aria-label="Rooms list">
      <header className="sidebar-header"><Brand /><ThemeButton dark={dark} toggle={toggleTheme} /></header>
      <div className="sidebar-main">
        <div className="sidebar-title"><h2>Rooms</h2><IconButton label="Create a room" className="add-room" onClick={() => open('create')}><Plus /></IconButton></div>
        <label className="room-search"><Search size={17} /><input aria-label="Filter rooms and direct messages" placeholder="Filter conversations…" value={filter} onChange={(event) => setFilter(event.target.value)} />
          {filter ? <IconButton label="Clear room filter" onClick={() => setFilter('')}><X size={14} /></IconButton> :
            <button type="button" className="shortcut" aria-label="Open quick room switcher" onClick={() => open('switcher')}><kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd></button>}
        </label>
        <div className="room-list">
          <div className="list-heading"><span>Your rooms</span><span>{rooms.filter((item) => !item.direct_peer_id).length}</span></div>
          {roomStatus.loading && !rooms.length && <p className="sidebar-note" role="status">Loading rooms…</p>}
          {roomStatus.error && <div className="sidebar-note" role="status">{roomStatus.error} <button className="text-button" onClick={() => void workspace.refreshRooms().catch(() => {})}>Retry</button></div>}
          {!roomOptions.length && !roomStatus.loading && !roomStatus.error && <p className="sidebar-note">{filter ? 'No rooms match your search.' : 'Create a room or join one with an invite.'}</p>}
          {groupRooms.map(renderRoom)}
          <button className="join-button" onClick={() => open('join')}><Ticket size={18} />Join a room<ChevronRight size={15} /></button>
          <div className="list-heading"><span>Direct messages</span><IconButton label="Find someone to message" onClick={() => navigate('people')}><Plus size={15} /></IconButton></div>
          {directChats.map(renderRoom)}
          {!directChats.length && !filter && !roomStatus.loading && !roomStatus.error && <button className="join-button" onClick={() => navigate('people')}><MessageCircle size={18} />Message someone<ChevronRight size={15} /></button>}
        </div>
      </div>
    </aside>

    <div className="workspace-content">
      {workspace.alert && <div className="toast" role="status">{workspace.alert}<IconButton label="Dismiss alert" onClick={workspace.clearAlert}><X /></IconButton></div>}
      {workspace.status !== 'live' && <div className="connection-banner" role="status"><Radio size={15} />{workspace.status === 'connecting' ? 'Connecting to live chat…' : <>Live chat is offline. <button className="text-button" onClick={workspace.reconnect}>Reconnect</button></>}</div>}
      {screen === 'rooms' && (activeRoom ? <Conversation key={roomId} room={activeRoom} feed={workspace.feed} me={me}
        nameOf={nameOf} receipts={workspace.receipts} typing={Object.keys(workspace.typing)} live={workspace.status === 'live'} sending={workspace.sending}
        draft={drafts[roomId] || ''} setDraft={(value) => setDrafts((previous) => ({ ...previous, [roomId]: value }))}
        send={send} fetchHistory={(older) => fetchHistory(roomId, older)} onBottom={setAtBottom} back={() => setChatOpen(false)}
        details={() => open('details')} onType={workspace.announceTyping} stopTyping={workspace.stopTyping} /> :
        <section className="inbox-empty">
          <WaveArt />
          <div className="empty-copy"><h1>{rooms.length ? 'Where to next?' : 'Make space for conversation.'}</h1>
            <p>{rooms.length ? 'Pick a room to catch up, or start a conversation somewhere new.' : 'Open a room of your own or join one with an invite.'}</p>
            <div className="empty-actions"><button className="primary" onClick={() => open('create')}><Plus size={18} />Create a room</button><button className="quiet" onClick={() => open(rooms.length ? 'switcher' : 'join')}>{rooms.length ? 'Find a room' : 'Join with a link'}<ArrowRight size={17} /></button></div>
          </div>
        </section>)}
      {screen === 'activity' && <section className="secondary-pane">
        <header className="pane-header"><IconButton label="Back to rooms" className="mobile-back" onClick={() => navigate('rooms')}><ArrowLeft /></IconButton>
          <div className="header-title"><h1>Activity</h1><p>Messages received during this session</p></div>
          {count > 0 && <button className="quiet compact-button" onClick={workspace.markNoticesRead}><Check size={17} />Mark all read</button>}</header>
        <div className="secondary-inner">{!notices.filter((item) => joined.has(item.room)).length ? <div className="chat-empty"><span className="room-symbol"><Bell /></span><h2>All quiet here.</h2><p>New messages from your rooms will appear here.</p></div> :
          <ul className="directory-list">{notices.filter((item) => joined.has(item.room)).map((item) => <li key={item.message.id}>
            <button className="directory-row" onClick={() => selectRoom(item.room)}>
              <span className="room-symbol"><Hash size={17} /></span>
              <span><strong>{conversationName(item.room)}</strong><small>{item.message.sender_name || nameOf(keyOf(item.message.sender_id))}: {item.message.content}</small></span>
              <span className="directory-tail">{!item.read && <i className="unread-dot" />}{previewTime(item.message.created_at)}</span>
            </button>
          </li>)}</ul>}</div>
      </section>}
      {screen === 'people' && <section className="secondary-pane">
        <header className="pane-header"><IconButton label="Back to rooms" className="mobile-back" onClick={() => navigate('rooms')}><ArrowLeft /></IconButton>
          <div className="header-title"><h1>People</h1><p>Samewave directory</p></div></header>
        <div className="secondary-inner">
          <label className="room-search directory-search"><Search size={17} /><input aria-label="Filter people" placeholder="Find by name or email…" value={peopleFilter} onChange={(event) => setPeopleFilter(event.target.value)} /></label>
          {peopleStatus.loading && <p role="status" className="placeholder-text">Loading people…</p>}
          {(peopleStatus.error || issue) && <div className="inline-error" role="status">{peopleStatus.error || issue} {peopleStatus.error && <button className="text-button" onClick={() => void refreshPeople()}>Retry</button>}</div>}
          <ul className="directory-list">{people.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(peopleFilter.trim().toLowerCase())).map((item) => {
            const id = keyOf(item.id)
            return <li key={id}><button className="directory-row" onClick={() => void inspectPerson(id)}>
              <Avatar name={item.name} tone={id} /><span><strong>{item.name}{id === me ? ' (you)' : ''}</strong><small>{item.email}</small></span>
              <span className="directory-tail">{workspace.online[id] && <i className="online-dot" />}<ChevronRight size={17} /></span>
            </button></li>
          })}</ul>
          {!peopleStatus.loading && !peopleStatus.error && !people.some((item) => `${item.name} ${item.email}`.toLowerCase().includes(peopleFilter.trim().toLowerCase())) && <p className="placeholder-text">No matching people.</p>}
        </div>
      </section>}
    </div>

    {person && <Modal title="Profile" close={() => setPerson(null)}>
      <div className="profile-card"><Avatar name={person.name} tone={keyOf(person.id)} size="large" />
        <div><strong>{person.name}</strong><p>{person.email}</p></div></div>
      <p className="presence-line">
        {keyOf(person.id) === me && workspace.status === 'live' || activePresence === true ||
          activePresence === undefined && presence?.isOnline ? <><i className="online-dot" />Online</> :
          presenceError ? presenceError : presence?.last_seen ? `Last seen ${new Date(presence.last_seen).toLocaleString()}` :
          presence ? 'No recent presence available' : 'Checking presence…'}
      </p>
      {keyOf(person.id) !== me && <div className="modal-actions profile-actions">
        <button className="primary" disabled={busy} onClick={() => void openDirectChat(person)}><MessageCircle size={17} />{busy ? 'Opening chat…' : 'Message'}</button>
      </div>}
    </Modal>}

    {dialog && <Modal key={dialog} title={dialogTitle[dialog]} wide={dialog === 'switcher'} close={() => { if (!busy) setDialog(null) }}>
      {(dialog === 'create' || dialog === 'join' || dialog === 'leave') && <form className="form-stack" onSubmit={(event) => void roomAction(event)}>
        {dialog === 'leave' ? <p className="muted">You’ll need the room ID or link to rejoin <strong>{activeRoom?.name}</strong>.</p> :
          <label>{dialog === 'create' ? 'Room name' : 'Room ID or link'}<input autoFocus required value={field} maxLength={dialog === 'create' ? 80 : 2048}
            placeholder={dialog === 'create' ? 'e.g. Weekend plans' : 'Paste a link or enter a number'} onChange={(event) => setField(event.target.value)} /></label>}
        {issue && <p className="form-message" role="alert">{issue}</p>}
        <div className="modal-actions"><button type="button" className="quiet" onClick={() => setDialog(null)} disabled={busy}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'One moment…' : dialog === 'create' ? 'Create room' : dialog === 'join' ? 'Join room' : 'Leave room'}</button></div>
      </form>}
    {dialog === 'details' && activeRoom?.direct_peer_id && <div className="profile-card">
      <Avatar name={roomName(activeRoom)} tone={keyOf(activeRoom.direct_peer_id)} size="large" />
      <div><strong>{roomName(activeRoom)}</strong><p>Private conversation between you and {roomName(activeRoom)}.</p></div>
    </div>}
    {dialog === 'details' && activeRoom && !activeRoom.direct_peer_id && <div className="form-stack">
        <div className="profile-card"><span className="room-symbol"><Hash /></span><div><strong>{activeRoom.name}</strong><p>Room #{activeRoom.id} · Created {previewTime(activeRoom.created_at)}</p></div></div>
        <button className="quiet full-button" onClick={() => open('members')}><Users size={18} />View members<ChevronRight className="member-chevron" size={15} /></button>
        <label>Invite link<input ref={inviteInput} readOnly value={invite.href} onFocus={(event) => event.currentTarget.select()} /></label>
        {localInvite && <p className="invite-note">This localhost link only opens on this device. Share from a network or hosted address to invite someone on another device.</p>}
        <div className="invite-actions">
          <button className="quiet" onClick={() => void copyLink()}>{copied ? <Check size={18} /> : <Clipboard size={18} />}{copied ? 'Link copied' : 'Copy link'}</button>
          <a className="quiet whatsapp-action" href={shareLink} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} />Share on WhatsApp</a>
        </div>
        {issue && <p className="form-message" role="status">{issue}</p>}
        <button className="quiet danger full-button" onClick={() => open('leave')}><LogOut size={18} />Leave room</button>
      </div>}
      {dialog === 'members' && activeRoom && !activeRoom.direct_peer_id &&
        <RoomMembers key={activeRoom.id} room={activeRoom} viewerId={me} back={() => open('details')} />}
      {dialog === 'account' && <div className="form-stack">
        <div className="profile-card"><Avatar name={user.name} tone={me} size="large" /><div><strong>{user.name}</strong><p>{user.email}</p></div></div>
        <button className="quiet full-button" onClick={() => void toggleAlerts()}><Bell size={18} />{desktopAlerts ? 'Turn off desktop alerts' : 'Enable desktop alerts'}</button>
        <button className="quiet full-button" onClick={toggleTheme}><span>{dark ? 'Switch to light theme' : 'Switch to dark theme'}</span></button>
        {issue && <p className="form-message" role="alert">{issue}</p>}
        <button className="quiet full-button danger" disabled={busy} onClick={async () => {
          setBusy(true)
          setIssue('')
          try { await api.logout(); onLogout() }
          catch (failure) { setIssue(errorText(failure)); setBusy(false) }
        }}><LogOut size={18} />{busy ? 'Signing out…' : 'Sign out'}</button>
      </div>}
      {dialog === 'switcher' && <form className="form-stack" onSubmit={(event) => {
        event.preventDefault()
        const match = roomResults(field)[0]
        if (match) selectRoom(keyOf(match.id))
      }}>
        <input aria-label="Find room by name or ID" autoFocus placeholder="Search by room name or ID…" value={field} onChange={(event) => setField(event.target.value)} />
        <div className="switcher-results">{roomResults(field).map((item) => <button type="button" className="directory-row" key={item.id} onClick={() => selectRoom(keyOf(item.id))}>
          {item.direct_peer_id ? <Avatar name={roomName(item)} tone={keyOf(item.direct_peer_id)} /> : <span className="room-symbol"><Hash size={17} /></span>}
          <span><strong>{roomName(item)}</strong><small>{item.direct_peer_id ? 'Direct message' : `Room #${item.id}`}</small></span><ChevronRight size={17} />
        </button>)}
          {!roomResults(field).length && <p className="placeholder-text">No matching rooms.</p>}
        </div>
      </form>}
    </Modal>}
  </main>
}
