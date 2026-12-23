import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

type ToastKind = 'success' | 'error'
type ToastMessage = { id: number; message: string; kind: ToastKind } | null
type ToastContextValue = {
  showToast: (message: string, kind?: ToastKind) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function AppProviders({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage>(null)
  const timer = useRef<number | null>(null)

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    setToast({ id: Date.now(), message, kind })
    timer.current = window.setTimeout(() => setToast(null), 3600)
  }, [])

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
  }, [])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className={'toast toast-' + toast.kind} role={toast.kind === 'error' ? 'alert' : 'status'}>
          <span className="toast-mark" aria-hidden="true">{toast.kind === 'error' ? '!' : '✓'}</span>
          <span>{toast.message}</span>
          <button type="button" aria-label="Fermer la notification" onClick={() => setToast(null)}>×</button>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useAppToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useAppToast doit être utilisé dans AppProviders.')
  return context.showToast
}
