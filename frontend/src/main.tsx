import { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import './styles.css'
import { api, configureAuth, errorText, type User } from './api'
import { AuthScreen } from './AuthScreen'
import { Workspace } from './Workspace'
import { readPreference, savePreference } from './preferences'
import { Brand } from './ui'

function App() {
  const [dark, setDark] = useState(() => readPreference('dark', matchMedia('(prefers-color-scheme: dark)').matches))
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)
  const [restoreError, setRestoreError] = useState('')

  const restore = useCallback(async () => {
    setLoading(true)
    setRestoreError('')
    try {
      const restored = await api.restore()
      setUser(restored)
      setExpired(false)
    } catch (error) {
      if (!api.isUnauthenticated(error)) setRestoreError(errorText(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    configureAuth(() => {
      setUser(null)
      setExpired(true)
    })
    void restore()
  }, [restore])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#181917' : '#f7f5ef')
    savePreference('dark', dark)
  }, [dark])

  const theme = { dark, toggleTheme: () => setDark((value) => !value) }
  if (loading) return <main className="app-loading" role="status"><Brand /><span>Opening Samewave…</span></main>
  if (!user) return <AuthScreen {...theme} expired={expired} restoreError={restoreError} retry={() => void restore()} onAuth={(next) => {
    setUser(next)
    setExpired(false)
    setRestoreError('')
  }} />
  return <Workspace key={user.id} {...theme} user={user} onLogout={() => setUser(null)} />
}

createRoot(document.getElementById('root')!).render(<App />)
