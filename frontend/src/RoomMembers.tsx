import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { api, errorText, keyOf, type Room, type RoomMember } from './api'
import { Avatar } from './ui'

export function RoomMembers({ room, viewerId, back }: { room: Room; viewerId: string; back: () => void }) {
  const [members, setMembers] = useState<RoomMember[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api.roomMembers(room.id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setMembers(result)
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(errorText(failure))
    })
    return () => controller.abort()
  }, [room.id, attempt])

  return <div className="form-stack">
    <div className="members-summary">
      <strong>{room.name}</strong>
      {members && <span className="muted">{members.length} {members.length === 1 ? 'member' : 'members'}</span>}
    </div>
    {error ? <p className="form-message" role="alert">{error} <button className="text-button" onClick={() => {
      setError('')
      setAttempt((value) => value + 1)
    }}>Retry</button></p> : !members && <p className="muted" role="status">Loading members…</p>}
    {members && <ul aria-label="Room members">
      {members.map((member) => {
        const id = keyOf(member.id)
        return <li className="member-row" key={id}>
          <Avatar name={member.name} tone={id} />
          <strong>{member.name}{id === viewerId ? ' (you)' : ''}</strong>
          {id === keyOf(room.created_by) && <small>Creator</small>}
        </li>
      })}
    </ul>}
    <button className="quiet full-button" onClick={back}><ArrowLeft size={17} />Back to room details</button>
  </div>
}
