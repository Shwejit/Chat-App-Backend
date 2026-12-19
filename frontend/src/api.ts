export type Id = number | string
export type User = { id: Id; name: string; email: string; created_at?: string }
export type RoomMember = Pick<User, 'id' | 'name'>
export type Room = {
  id: Id
  name: string
  created_by: Id
  created_at: string
  direct_peer_id?: Id | null
  direct_peer_name?: string | null
}
export type Message = {
  id: Id
  room_id?: Id
  sender_id: Id
  sender_name?: string
  content: string
  created_at: string
}
export type Receipt = { message_id: Id; user_id: Id; status: 'sent' | 'delivered' | 'seen'; updated_at: string }
export type Presence = { id?: Id; last_seen?: string | null; isOnline: boolean }
export type Credentials = { name?: string; email: string; password: string }
export type Session = { user: User; accessToken: string }

export const keyOf = (id: Id) => String(id)
export const roomName = (room: Room) => room.direct_peer_name || room.name

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.'

let token = ''
let refreshRequest: Promise<string> | undefined
let sessionVersion = 0
let onExpired = () => {}

export function configureAuth(expired: () => void) {
  onExpired = expired
}

function resetAuth() {
  sessionVersion += 1
  token = ''
  refreshRequest = undefined
}

async function request<T>(path: string, options: RequestInit = {}, accessToken = ''): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: options.signal || AbortSignal.timeout(15_000),
    })
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body || body.success === false) {
    const fallback = {
      401: path === '/auth/login' ? 'Email or password is incorrect.' : 'Your session has expired.',
      403: 'You do not have access to this room.',
      404: 'That room or user could not be found.',
      409: path === '/auth/register' ? 'This email is already registered.' : 'You have already joined this room.',
    }[response.status] || 'The server could not complete this request.'
    const detail = response.status < 500
      ? body?.errors?.[0]?.message || body?.message
      : undefined
    throw new ApiError(response.status, detail || fallback)
  }
  return body as T
}

const post = (body?: object): RequestInit => ({ method: 'POST', body: body && JSON.stringify(body) })

export function refreshToken(): Promise<string> {
  if (refreshRequest) return refreshRequest
  const version = sessionVersion
  const pending = request<{ accessToken: string }>('/auth/refresh', post()).then(({ accessToken }) => {
    if (version !== sessionVersion) throw new ApiError(401, 'Your session has changed.')
    token = accessToken
    return accessToken
  }).finally(() => {
    if (refreshRequest === pending) refreshRequest = undefined
  })
  refreshRequest = pending
  return pending
}

async function protectedRequest<T>(path: string, options?: RequestInit) {
  const version = sessionVersion
  const original = token
  try {
    return await request<T>(path, options, original)
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || version !== sessionVersion) throw error
    let renewed: string
    try {
      renewed = token && token !== original ? token : await refreshToken()
    } catch (refreshError) {
      if (version === sessionVersion && refreshError instanceof ApiError && refreshError.status === 401) onExpired()
      throw refreshError
    }
    return request<T>(path, options, renewed)
  }
}

export const getAccessToken = () => token

export const api = {
  async restore() {
    await refreshToken()
    return (await protectedRequest<{ user: User }>('/auth/me')).user
  },
  async authenticate(mode: 'login' | 'register', credentials: Credentials) {
    const session = await request<Session>(`/auth/${mode}`, post(credentials))
    resetAuth()
    token = session.accessToken
    return session.user
  },
  async logout() {
    await request('/auth/logout', post())
    resetAuth()
  },
  isUnauthenticated: (error: unknown) => error instanceof ApiError && error.status === 401,
  rooms: () => protectedRequest<{ rooms: Room[] }>('/rooms').then((result) => result.rooms),
  roomMembers: (room: Id, signal: AbortSignal) =>
    protectedRequest<{ members: RoomMember[] }>(`/rooms/${encodeURIComponent(room)}/members`, { signal })
      .then((result) => result.members),
  createRoom: (name: string) => protectedRequest<{ room: Room }>('/rooms', post({ name })).then((result) => result.room),
  joinRoom: (room: string) => protectedRequest(`/rooms/${room}/join`, post()),
  openDirectChat: (peer: Id) => protectedRequest<{ roomId: Id }>(`/rooms/direct/${encodeURIComponent(peer)}`, post()).then((result) => result.roomId),
  leaveRoom: (room: string) => protectedRequest(`/rooms/${room}/leave`, post()),
  messages: (room: string, page = 1, limit = 30) =>
    protectedRequest<{ messages: Message[] }>(`/rooms/${room}/messages?page=${page}&limit=${limit}`)
      .then((result) => result.messages),
  people: () => protectedRequest<{ data: User[] }>('/users').then((result) => result.data),
  person: (id: Id) => protectedRequest<{ data: User }>(`/users/${encodeURIComponent(id)}`).then((result) => result.data),
  presence: (id: Id) => protectedRequest<Presence>(`/users/presence/${encodeURIComponent(id)}`),
}
