import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSONContent } from '@tiptap/core'
import { ApiError } from '../../../api/client'
import {
  getLessonDocument,
  saveLessonDocument,
  type LessonMetadata,
  type LessonDocumentPreconditions,
} from '../../../api/lesson-editor.api'
import { uploadLessonImage } from '../../../api/media.api'
import { PedagogicalEditor } from '../../editor/components/PedagogicalEditor'
import { createDocumentEnvelope, toEditorContent } from '../../editor/lib/editorDocument'
import { useOfflineAutosave } from '../../editor/lib/useOfflineAutosave'
import { isPedagogicalDocumentV3, type PedagogicalDocumentV3, type TiptapNode } from '../../editor/types/document'
import { MobilePreviewPanel } from '../../editor/preview/MobilePreviewPanel'
import { usePreviewStore } from '../../editor/preview/previewStore'
import { getFangaSources } from '../../../api/fanga.api'
import type { FangaSource } from '../../../api/fanga.api'
import { FangaSource as FangaSourceBadge } from '../../fanga-source'
import { canApplyDocumentResponse, isDocumentConflictCode, SerialSaveQueue } from './saveCoordination'
import './lesson-editor.css'

interface LessonEditorProps {
  lessonId: string
  curriculumId?: number
}

interface LessonEditorDraft {
  document: PedagogicalDocumentV3
  metadata: LessonMetadata
}

const EMPTY_LESSON_METADATA: LessonMetadata = {
  description: '',
  resume: '',
  prerequis: '',
  duree_minutes: 10,
  premium_requis: false,
}

function isLessonEditorDraft(value: unknown): value is LessonEditorDraft {
  if (!value || typeof value !== 'object') return false
  const draft = value as Partial<LessonEditorDraft>
  const metadata = draft.metadata
  return isPedagogicalDocumentV3(draft.document)
    && Boolean(metadata)
    && typeof metadata?.description === 'string'
    && typeof metadata?.resume === 'string'
    && typeof metadata?.prerequis === 'string'
    && typeof metadata?.duree_minutes === 'number'
    && typeof metadata?.premium_requis === 'boolean'
}

function metadataFromResponse(value: LessonMetadata | undefined): LessonMetadata {
  return value ? { ...EMPTY_LESSON_METADATA, ...value } : { ...EMPTY_LESSON_METADATA }
}

function prepareDocumentForSave(document: PedagogicalDocumentV3): PedagogicalDocumentV3 {
  function cleanNode(node: TiptapNode): TiptapNode {
    const attrs = node.attrs ? { ...node.attrs } : undefined
    if (attrs && (node.type === 'tableHeader' || node.type === 'tableCell')) delete attrs.align
    return {
      ...node,
      ...(attrs ? { attrs } : {}),
      ...(node.content ? { content: node.content.map(cleanNode) } : {}),
    }
  }
  return { ...document, content: cleanNode(document.content) }
}

export function LessonEditor({ lessonId, curriculumId }: LessonEditorProps) {
  const [document, setDocument] = useState<PedagogicalDocumentV3 | null>(null)
  const [fangaSource, setFangaSource] = useState<FangaSource | null>(null)
  const [metadata, setMetadata] = useState<LessonMetadata>({ ...EMPTY_LESSON_METADATA })
  const [loading, setLoading] = useState(true)
  const [manualSaving, setManualSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [loadedId, setLoadedId] = useState('')
  const [recoveryDraft, setRecoveryDraft] = useState<LessonEditorDraft | null>(null)
  const checkedRecovery = useRef('')
  const documentRef = useRef(document)
  const activeLessonIdRef = useRef(lessonId)
  const loadedLessonIdRef = useRef(loadedId)
  const localVersionRef = useRef(0)
  const preconditionsRef = useRef(new Map<string, LessonDocumentPreconditions>())
  const expectedMetadataRef = useRef(new Map<string, LessonMetadata>())
  const conflictedLessonsRef = useRef(new Set<string>())
  const saveQueueRef = useRef(new SerialSaveQueue())
  const remoteSaveActiveRef = useRef(false)
  const manualSaveInProgressRef = useRef(false)
  const lastAcceptedSaveRef = useRef<{ lessonId: string; localVersion: number } | null>(null)
  documentRef.current = document
  activeLessonIdRef.current = lessonId
  loadedLessonIdRef.current = loadedId
  const { toggle: toggleMobilePreview } = usePreviewStore()
  const catalogueUrl = curriculumId
    ? `#/apprentissage/programmes/${curriculumId}`
    : '#/apprentissage/programmes'

  const saveRemote = useCallback(async (value: LessonEditorDraft | null) => {
    if (!value) return
    const requestedVersion = localVersionRef.current
    await saveQueueRef.current.run(async () => {
      if (conflictedLessonsRef.current.has(lessonId)) {
        throw new ApiError(
          'Une version plus récente existe. Le brouillon local est conservé; rechargez ou comparez la leçon avant de reprendre.',
          409,
          'revision_stale',
        )
      }
      const preconditions = preconditionsRef.current.get(lessonId)
      if (!preconditions) {
        throw new ApiError('Rechargez la leçon avant de l’enregistrer.', 428, 'preconditions_required')
      }

      const isCurrentLesson = activeLessonIdRef.current === lessonId
        && loadedLessonIdRef.current === lessonId
        && documentRef.current !== null
      const documentToSave = isCurrentLesson ? documentRef.current as PedagogicalDocumentV3 : value.document
      const metadataToSave = isCurrentLesson ? metadata : value.metadata
      const localVersion = isCurrentLesson ? localVersionRef.current : requestedVersion
      const expectedMetadata = expectedMetadataRef.current.get(lessonId) || metadataToSave
      remoteSaveActiveRef.current = true
      try {
        const response = await saveLessonDocument(
          lessonId,
          prepareDocumentForSave(documentToSave),
          preconditions,
          { value: metadataToSave, expected: expectedMetadata },
        )
        preconditionsRef.current.set(lessonId, {
          expected_document_generation: response.expected_document_generation,
          expected_document_revision: response.expected_document_revision,
          expected_source_tuple_fingerprint: response.expected_source_tuple_fingerprint,
          expected_lesson_title: response.expected_lesson_title,
        })
        expectedMetadataRef.current.set(
          lessonId,
          metadataFromResponse(response.expected_lesson_metadata || response.lesson_metadata || metadataToSave),
        )
        lastAcceptedSaveRef.current = { lessonId, localVersion }

        if (canApplyDocumentResponse(
          activeLessonIdRef.current,
          lessonId,
          localVersionRef.current,
          localVersion,
        ) && isPedagogicalDocumentV3(response.content_json)) {
          setDocument(response.content_json)
          setMetadata(metadataFromResponse(response.lesson_metadata || metadataToSave))
        }
      } catch (reason) {
        if (reason instanceof ApiError && isDocumentConflictCode(reason.code)) {
          conflictedLessonsRef.current.add(lessonId)
          throw new ApiError(
            'Une version plus récente de la leçon existe. Votre brouillon local est conservé. Rechargez la leçon ou comparez les versions avant de reprendre.',
            reason.status,
            reason.code,
          )
        }
        throw reason
      } finally {
        remoteSaveActiveRef.current = false
      }
    })
  }, [lessonId, metadata])
  const markSaved = useCallback(() => {
    const accepted = lastAcceptedSaveRef.current
    if (
      accepted
      && accepted.lessonId === activeLessonIdRef.current
      && accepted.localVersion === localVersionRef.current
    ) {
      setDirty(false)
    }
  }, [])
  const autosave = useOfflineAutosave({
    key: `lesson:${lessonId}`,
    value: document ? { document, metadata } : null,
    saveRemote,
    onRemoteSaved: markSaved,
    enabled: Boolean(document && dirty && loadedId === lessonId),
    debounceMs: 1400,
  })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setLoadedId('')
    setDirty(false)
    setRecoveryDraft(null)
    getLessonDocument(lessonId)
      .then((response) => {
        if (!active) return
        preconditionsRef.current.set(lessonId, {
          expected_document_generation: response.expected_document_generation,
          expected_document_revision: response.expected_document_revision,
          expected_source_tuple_fingerprint: response.expected_source_tuple_fingerprint,
          expected_lesson_title: response.expected_lesson_title,
        })
        setMetadata(metadataFromResponse(response.lesson_metadata))
        expectedMetadataRef.current.set(
          lessonId,
          metadataFromResponse(response.expected_lesson_metadata || response.lesson_metadata),
        )
        conflictedLessonsRef.current.delete(lessonId)
        const content = toEditorContent(response.content_json, response.main_content)
        const nextDocument = isPedagogicalDocumentV3(response.content_json)
          ? {
              ...response.content_json,
              title: response.title,
              content: content as unknown as TiptapNode,
            }
          : createDocumentEnvelope('lesson', response.title, content, response.content_json)
        localVersionRef.current += 1
        setDocument(nextDocument)
        setLoadedId(lessonId)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Impossible de charger cette leçon.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [lessonId])

  useEffect(() => {
    let active = true
    getFangaSources([{ type: 'lecon', id: Number(lessonId) }])
      .then((response) => { if (active) setFangaSource(response.sources[`lecon:${lessonId}`] || null) })
      .catch(() => { if (active) setFangaSource(null) })
    return () => { active = false }
  }, [lessonId])

  useEffect(() => {
    if (!document || loadedId !== lessonId || checkedRecovery.current === lessonId) return
    checkedRecovery.current = lessonId
    let active = true
    void autosave.restoreDraft().then((draft) => {
      if (!active || !draft) return
      const recovered = isLessonEditorDraft(draft)
        ? draft
        : isPedagogicalDocumentV3(draft)
          ? { document: draft, metadata: metadataFromResponse(metadata) }
          : null
      if (recovered && JSON.stringify(recovered) !== JSON.stringify({ document, metadata })) {
        setRecoveryDraft(recovered)
      }
    }).catch(() => undefined)
    return () => { active = false }
  }, [autosave.restoreDraft, document, lessonId, loadedId, metadata])

  const editorContent = useMemo(
    () => document?.content as unknown as JSONContent | undefined,
    [document?.content],
  )

  async function saveManually() {
    if (!document || manualSaveInProgressRef.current || remoteSaveActiveRef.current) return
    manualSaveInProgressRef.current = true
    setManualSaving(true)
    try {
      await autosave.saveNow()
    } finally {
      manualSaveInProgressRef.current = false
      setManualSaving(false)
    }
  }

  function updateMetadata<K extends keyof LessonMetadata>(key: K, value: LessonMetadata[K]) {
    localVersionRef.current += 1
    setMetadata((current) => ({ ...current, [key]: value }))
    setDirty(true)
  }

  if (loading) return <div className="lesson-editor-loading" role="status">Ouverture de la leçon…</div>
  if (error && !document) {
    return (
      <section className="lesson-editor-error" role="alert">
        <a className="lesson-editor-back" href={catalogueUrl}>← Retour au catalogue</a>
        <h1>Impossible d’ouvrir cette leçon</h1>
        <p>{error}</p>
      </section>
    )
  }
  if (!document || !editorContent) return null

  return (
    <main className="lesson-editor-page">
      <header className="lesson-editor-heading">
        <div className="lesson-editor-heading-copy">
          <a className="lesson-editor-back" href={catalogueUrl}>← Retour au catalogue</a>
          <span className="lesson-editor-eyebrow">GEST PEDAGOGICAL EDITOR · LEÇON</span>
          <label className="lesson-editor-title-label" htmlFor="lesson-editor-title">Titre de la leçon</label>
          <input
            id="lesson-editor-title"
            className="lesson-editor-title-input"
            maxLength={180}
            value={document.title}
            onChange={(event) => {
              const title = event.target.value
              localVersionRef.current += 1
              setDocument((current) => current ? { ...current, title } : current)
              setDirty(true)
            }}
          />
        </div>
        <div className="lesson-editor-actions">
          <span className="lesson-editor-save-status" aria-live="polite">{autosaveLabel(autosave.status)}</span>
          <button className="lesson-editor-button" type="button" onClick={() => setPreview((value) => !value)}>
            {preview ? 'Reprendre la modification' : 'Aperçu'}
          </button>
          <button className="lesson-editor-button" type="button" onClick={toggleMobilePreview}>
            Aperçu Mobile
          </button>
          <button
            className="lesson-editor-button lesson-editor-button-primary"
            type="button"
            onClick={() => void saveManually()}
            disabled={manualSaving || autosave.status === 'saving-server' || conflictedLessonsRef.current.has(lessonId)}
          >
            {manualSaving || autosave.status === 'saving-server'
              ? 'Enregistrement…'
              : conflictedLessonsRef.current.has(lessonId) ? 'Rechargez pour reprendre' : 'Enregistrer'}
          </button>
        </div>
      </header>

      <section className="lesson-fanga-source" aria-label="Source Fanga"><span>Source de la leçon · visible dans l’aperçu</span><FangaSourceBadge source={fangaSource} /></section>

      {error && <div className="lesson-editor-alert" role="alert">{error}</div>}
      {autosave.status === 'error' && <div className="lesson-editor-alert" role="alert">
        {autosave.error} Le brouillon local est conservé.
        {conflictedLessonsRef.current.has(lessonId) && <button className="lesson-editor-button" type="button" onClick={() => window.location.reload()}>Recharger la version serveur</button>}
      </div>}
      {recoveryDraft && (
        <aside className="lesson-editor-recovery" role="status">
          <p><strong>Brouillon local disponible.</strong> Une version de cette leçon est enregistrée sur cet appareil.</p>
          <button className="lesson-editor-button" type="button" onClick={() => {
            localVersionRef.current += 1
            setDocument(recoveryDraft.document)
            setMetadata(recoveryDraft.metadata)
            setDirty(true)
            setRecoveryDraft(null)
          }}>Restaurer</button>
          <button className="lesson-editor-button" type="button" onClick={() => {
            setRecoveryDraft(null)
            void autosave.discardDraft()
          }}>Ignorer</button>
        </aside>
      )}

      <details className="lesson-metadata-panel">
        <summary>Métadonnées pédagogiques et accès</summary>
        <div className="lesson-metadata-grid">
          <label className="lesson-metadata-field lesson-metadata-field-wide">
            <span>Description</span>
            <textarea
              maxLength={20000}
              rows={3}
              value={metadata.description}
              onChange={(event) => updateMetadata('description', event.target.value)}
            />
          </label>
          <label className="lesson-metadata-field">
            <span>Résumé</span>
            <textarea
              rows={3}
              value={metadata.resume}
              onChange={(event) => updateMetadata('resume', event.target.value)}
            />
          </label>
          <label className="lesson-metadata-field">
            <span>Prérequis</span>
            <textarea
              rows={3}
              value={metadata.prerequis}
              onChange={(event) => updateMetadata('prerequis', event.target.value)}
            />
          </label>
          <label className="lesson-metadata-field">
            <span>Durée estimée (minutes)</span>
            <input
              type="number"
              min={1}
              value={metadata.duree_minutes}
              onChange={(event) => updateMetadata('duree_minutes', Number(event.target.value))}
            />
          </label>
          <label className="lesson-metadata-checkbox">
            <input
              type="checkbox"
              checked={metadata.premium_requis}
              onChange={(event) => updateMetadata('premium_requis', event.target.checked)}
            />
            <span>Réserver cette leçon aux comptes Premium</span>
          </label>
        </div>
      </details>

      <section className="lesson-editor-workspace" aria-label="Document de la leçon">
        <div className="lesson-editor-context-bar">
          <span>Contenu structuré · formules LaTeX conservées</span>
          <span>{preview ? 'Mode aperçu' : 'Modifications enregistrées automatiquement'}</span>
        </div>
        <PedagogicalEditor
          context="lesson"
          documentKey={lessonId}
          imageUpload={(file, alt, onProgress) => uploadLessonImage(lessonId, file, alt, onProgress)}
          initialContent={editorContent}
          readOnly={preview}
          onContentChange={(content: JSONContent) => {
            localVersionRef.current += 1
            setDocument((current) => current
              ? { ...current, content: content as unknown as TiptapNode }
              : current)
            setDirty(true)
          }}
        />
      </section>

      {editorContent && <MobilePreviewPanel content={editorContent} />}
    </main>
  )
}

function autosaveLabel(status: ReturnType<typeof useOfflineAutosave>['status']) {
  switch (status) {
    case 'saving-local': return 'Sauvegarde locale…'
    case 'saved-local': return 'Brouillon conservé sur cet appareil'
    case 'saving-server': return 'Synchronisation…'
    case 'saved-server': return 'Enregistré'
    case 'offline': return 'Hors ligne · brouillon conservé'
    case 'error': return 'Synchronisation interrompue'
    default: return ''
  }
}
