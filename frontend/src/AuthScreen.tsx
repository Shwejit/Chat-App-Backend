import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { api, errorText, type User } from './api'
import { Brand, IconButton, ThemeButton, WaveArt } from './ui'

export function AuthScreen({ onAuth, dark, toggleTheme, expired, restoreError, retry }: {
  onAuth: (user: User) => void
  dark: boolean
  toggleTheme: () => void
  expired: boolean
  restoreError: string
  retry: () => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [body, setBody] = useState({ name: '', email: '', password: '' })
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const register = mode === 'register'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const { name, email, password } = body
    if (register && name.trim().length < 2) {
      setError('Enter a name with at least two characters.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const user = await api.authenticate(mode, { email: email.trim(), password, ...(register && { name: name.trim() }) })
      onAuth(user)
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-shell">
    <section className="auth-panel" aria-label="Account access">
      <header className="auth-header"><Brand /><ThemeButton dark={dark} toggle={toggleTheme} /></header>
      <div className="auth-body">
        <div className="auth-form-wrap">
          <h1>{register ? 'Find your people.' : 'Good to have you back.'}</h1>
          <p className="muted">{register ? 'Create an account to start or join a room.' : 'Sign in to pick up your conversations.'}</p>
          {expired && !error && <p role="status" className="form-message">Your session expired. Sign in to continue.</p>}
          {restoreError && !error && <div role="status" className="form-message">{restoreError} <button className="text-button" type="button" onClick={retry}>Retry session</button></div>}
          <form onSubmit={submit} className="form-stack" key={mode}>
            {register && <label>Display name<input autoComplete="name" required minLength={2} maxLength={100} value={body.name} onChange={(e) => setBody({ ...body, name: e.target.value })} placeholder="Your name" /></label>}
            <label>Email address<input type="email" autoComplete="email" required value={body.email} onChange={(e) => setBody({ ...body, email: e.target.value })} placeholder="you@example.com" /></label>
            <label>Password
              <span className="password-input">
                <input type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : 6} value={body.password}
                  onChange={(e) => setBody({ ...body, password: e.target.value })} placeholder={register ? 'At least 8 characters' : 'Your password'} />
                <IconButton label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</IconButton>
              </span>
            </label>
            {error && <p role="alert" className="form-message">{error}</p>}
            <button className="primary auth-submit" disabled={busy} type="submit"><span>{busy ? 'One moment…' : register ? 'Create account' : 'Sign in'}</span><ArrowRight size={18} /></button>
          </form>
          <div className="auth-switch">{register ? 'Already on Samewave?' : 'New to Samewave?'} <button disabled={busy} className="text-button" onClick={() => {
            setMode(register ? 'login' : 'register')
            setError('')
            setVisible(false)
            setBody({ ...body, password: '' })
          }}>{register ? 'Sign in' : 'Create an account'}</button></div>
        </div>
      </div>
    </section>
    <aside className="auth-poster" aria-hidden="true">
      <WaveArt />
      <div className="poster-caption">Good things happen<br />on the <em>same wavelength.</em></div>
    </aside>
  </main>
}
