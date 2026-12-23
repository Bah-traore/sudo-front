import { useCallback, useEffect, useRef, useState } from 'react'
import { readDraft, removeDraft, saveDraft } from './draftStorage'

export type AutosaveStatus =
  | 'idle'
  | 'saving-local'
  | 'saved-local'
  | 'saving-server'
  | 'saved-server'
  | 'offline'
  | 'error'

interface UseOfflineAutosaveOptions<T> {
  key: string
  value: T
  saveRemote?: (value: T) => Promise<unknown>
  onRemoteSaved?: () => void
  enabled?: boolean
  debounceMs?: number
}

interface UseOfflineAutosaveResult<T> {
  status: AutosaveStatus
  error: string
  restoreDraft: () => Promise<T | null>
  saveNow: () => Promise<void>
  discardDraft: () => Promise<void>
}

export function useOfflineAutosave<T>({
  key,
  value,
  saveRemote,
  onRemoteSaved,
  enabled = true,
  debounceMs = 1200,
}: UseOfflineAutosaveOptions<T>): UseOfflineAutosaveResult<T> {
  const [status, setStatus] = useState<AutosaveStatus>('idle')
  const [error, setError] = useState('')
  const latestValue = useRef(value)
  const remoteSaver = useRef(saveRemote)
  const onRemoteSavedRef = useRef(onRemoteSaved)
  const version = useRef(0)
  const inFlight = useRef<Promise<void> | null>(null)
  const saveAgain = useRef(false)

  useEffect(() => {
    latestValue.current = value
    remoteSaver.current = saveRemote
    onRemoteSavedRef.current = onRemoteSaved
  }, [onRemoteSaved, saveRemote, value])

  const saveNow = useCallback(async () => {
    const saver = remoteSaver.current
    const currentVersion = version.current
    if (!saver) {
      setStatus(navigator.onLine ? 'saved-local' : 'offline')
      return
    }
    if (!navigator.onLine) {
      setStatus('offline')
      return
    }
    if (inFlight.current) {
      saveAgain.current = true
      await inFlight.current
      return
    }

    setStatus('saving-server')
    setError('')
    const operation = (async () => {
      await saver(latestValue.current)
      if (currentVersion === version.current) {
        await removeDraft(key)
        setStatus('saved-server')
        onRemoteSavedRef.current?.()
      } else {
        setStatus('saved-local')
      }
    })()
    inFlight.current = operation
    try {
      await operation
    } catch (reason) {
      setStatus('error')
      setError(reason instanceof Error ? reason.message : 'La synchronisation a échoué. Le brouillon local est conservé.')
    } finally {
      inFlight.current = null
      if (saveAgain.current) {
        saveAgain.current = false
        if (navigator.onLine) void saveNow()
      }
    }
  }, [key])

  useEffect(() => {
    if (!enabled) return
    const currentVersion = ++version.current
    setStatus('saving-local')
    setError('')
    void saveDraft(key, value).then(() => {
      if (version.current === currentVersion) setStatus(navigator.onLine ? 'saved-local' : 'offline')
    }).catch((reason: unknown) => {
      if (version.current === currentVersion) {
        setStatus('error')
        setError(reason instanceof Error ? reason.message : 'La sauvegarde locale a échoué.')
      }
    })

    const timer = window.setTimeout(() => { void saveNow() }, debounceMs)
    const onOnline = () => { void saveNow() }
    const onPageHide = () => { void saveDraft(key, latestValue.current) }
    window.addEventListener('online', onOnline)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [debounceMs, enabled, key, saveNow, value])

  const restoreDraft = useCallback(async () => {
    const draft = await readDraft<T>(key)
    return draft?.value ?? null
  }, [key])
  const discardDraft = useCallback(() => removeDraft(key), [key])

  return { status, error, restoreDraft, saveNow, discardDraft }
}
