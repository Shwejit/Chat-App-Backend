import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AudioLines, Moon, Sun, X } from 'lucide-react'

export function Brand({ wordmark = true }: { wordmark?: boolean }) {
  return <div className="brand"><span className="brand-mark"><AudioLines size={22} strokeWidth={2.5} /></span>{wordmark && <span>samewave<span className="brand-period">.</span></span>}</div>
}

export function IconButton({ label, children, className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return <button type="button" {...props} aria-label={label} title={label} className={`icon-button ${className}`}>{children}</button>
}

export function ThemeButton({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return <IconButton label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggle}>{dark ? <Sun /> : <Moon />}</IconButton>
}

export function Avatar({ name, tone = '', size = '' }: { name: string; tone?: string; size?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase()
  const color = Array.from(tone || name).reduce((sum, letter) => sum + (letter.codePointAt(0) || 0), 0) % 5
  return <span aria-hidden="true" className={`avatar avatar-${color} ${size}`}>{initials || '?'}</span>
}

export function Modal({ title, close, children, wide = false }:
  { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} aria-label={title} className={`modal ${wide ? 'wide' : ''}`}
    onCancel={(event) => { event.preventDefault(); close() }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) close()
    }}>
    <div className="modal-head"><h2>{title}</h2><IconButton label="Close dialog" onClick={close}><X /></IconButton></div>
    {children}
  </dialog>
}

export function WaveArt({ className = '' }: { className?: string }) {
  return <div className={`wave-art ${className}`} aria-hidden="true">
    <div className="art-grid" />
    <div className="art-orbit orbit-one" />
    <div className="art-orbit orbit-two" />
    <div className="art-cross art-cross-top">+</div>
    <div className="art-cross art-cross-bottom">+</div>
    <div className="art-disc disc-back" />
    <div className="art-disc disc-front" />
    <div className="art-center"><AudioLines strokeWidth={1.6} /></div>
  </div>
}
