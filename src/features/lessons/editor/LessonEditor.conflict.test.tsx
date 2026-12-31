import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../../api/client'
import type { PedagogicalDocumentV3 } from '../../editor/types/document'

const conflictHarness = vi.hoisted(() => {
  type HookSlot = {
    kind: 'state' | 'ref' | 'memo' | 'effect'
    value?: any
    deps?: readonly unknown[]
    cleanup?: () => void
  }

  const harness: {
    slots: HookSlot[]
    index: number
    draft: { document: PedagogicalDocumentV3; metadata: any } | null
    autosaveStatus: 'idle' | 'error' | 'saved-server'
    autosaveError: string
    autosaveOptions: any
    getLessonDocument: any
    saveLessonDocument: any
    PedagogicalEditor: (props: any) => null
    beginRender: () => void
    reset: () => void
    useState: (initial: any) => [any, (next: any) => void]
    useRef: (initial: any) => { current: any }
    useMemo: (factory: () => any, deps?: readonly unknown[]) => any
    useCallback: (callback: any, deps?: readonly unknown[]) => any
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void
    runAutosave: () => Promise<void>
  } = {
    slots: [],
    index: 0,
    draft: null,
    autosaveStatus: 'idle',
    autosaveError: '',
    autosaveOptions: null,
    getLessonDocument: vi.fn(),
    saveLessonDocument: vi.fn(),
    PedagogicalEditor: () => null,
    beginRender() { this.index = 0 },
    reset() {
      for (const slot of this.slots) slot.cleanup?.()
      this.slots = []
      this.index = 0
    },
    useState(initial) {
      const index = this.index++
      if (!this.slots[index]) {
        const state = { value: typeof initial === 'function' ? initial() : initial }
        const set = (next: any) => {
          state.value = typeof next === 'function' ? next(state.value) : next
        }
        this.slots[index] = { kind: 'state', value: { state, set } }
      }
      const stored = this.slots[index].value
      return [stored.state.value, stored.set]
    },
    useRef(initial) {
      const index = this.index++
      if (!this.slots[index]) this.slots[index] = { kind: 'ref', value: { current: initial } }
      return this.slots[index].value
    },
    useMemo(factory, deps) {
      const index = this.index++
      const previous = this.slots[index]
      const changed = !previous || !deps || !previous.deps
        || deps.length !== previous.deps.length
        || deps.some((value, depIndex) => !Object.is(value, previous.deps?.[depIndex]))
      if (changed) this.slots[index] = { kind: 'memo', value: factory(), deps }
      return this.slots[index].value
    },
    useCallback(callback, deps) { return this.useMemo(() => callback, deps) },
    useEffect(effect, deps) {
      const index = this.index++
      const previous = this.slots[index]
      const changed = !previous || !deps || !previous.deps
        || deps.length !== previous.deps.length
        || deps.some((value, depIndex) => !Object.is(value, previous.deps?.[depIndex]))
      if (!changed) return
      previous?.cleanup?.()
      const slot: HookSlot = { kind: 'effect', deps }
      this.slots[index] = slot
      const cleanup = effect()
      slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined
    },
    async runAutosave() {
      const options = this.autosaveOptions
      try {
        await options.saveRemote(options.value)
        this.draft = null
        this.autosaveStatus = 'saved-server'
        this.autosaveError = ''
        options.onRemoteSaved?.()
      } catch (reason) {
        this.autosaveStatus = 'error'
        this.autosaveError = reason instanceof Error ? reason.message : 'Échec de sauvegarde'
      }
    },
  }
  return harness
})

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: conflictHarness.useState.bind(conflictHarness),
    useRef: conflictHarness.useRef.bind(conflictHarness),
    useMemo: conflictHarness.useMemo.bind(conflictHarness),
    useCallback: conflictHarness.useCallback.bind(conflictHarness),
    useEffect: conflictHarness.useEffect.bind(conflictHarness),
  }
})

vi.mock('../../../api/lesson-editor.api', () => ({
  getLessonDocument: (...args: unknown[]) => conflictHarness.getLessonDocument(...args),
  saveLessonDocument: (...args: unknown[]) => conflictHarness.saveLessonDocument(...args),
}))

vi.mock('../../../api/media.api', () => ({ uploadLessonImage: vi.fn() }))
vi.mock('../../editor/components/PedagogicalEditor', () => ({ PedagogicalEditor: conflictHarness.PedagogicalEditor }))
vi.mock('../../editor/preview/MobilePreviewPanel', () => ({ MobilePreviewPanel: () => null }))
vi.mock('../../editor/preview/previewStore', () => ({ usePreviewStore: () => ({ toggle: vi.fn() }) }))
vi.mock('../../editor/lib/useOfflineAutosave', () => ({
  useOfflineAutosave: (options: any) => {
    conflictHarness.autosaveOptions = options
    if (options.enabled) conflictHarness.draft = structuredClone(options.value)
    return {
      status: conflictHarness.autosaveStatus,
      error: conflictHarness.autosaveError,
      restoreDraft: conflictHarness.useCallback(async () => conflictHarness.draft, [options.key]),
      saveNow: conflictHarness.useCallback(() => conflictHarness.runAutosave(), [options.key, options.value]),
      discardDraft: conflictHarness.useCallback(async () => { conflictHarness.draft = null }, [options.key]),
    }
  },
}))

import { LessonEditor } from './LessonEditor'

const serverDocument: PedagogicalDocumentV3 = {
  schema_version: 3,
  format: 'gest-pedagogical-editor',
  context: 'lesson',
  title: 'Leçon de contrôle',
  content: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Version serveur' }] }],
  },
  metadata: {},
  blocks: [],
}

function serverResponse(document: PedagogicalDocumentV3) {
  return {
    success: true,
    id: 42,
    title: document.title,
    main_content: '',
    content_json: document,
    expected_document_generation: 3,
    expected_document_revision: `ldoc1-${'a'.repeat(64)}`,
    expected_source_tuple_fingerprint: `lsrc1-${'b'.repeat(64)}`,
    expected_lesson_title: document.title,
  }
}

function findElement(node: any, predicate: (element: any) => boolean): any | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate)
      if (found) return found
    }
    return undefined
  }
  if (!node || typeof node !== 'object') return undefined
  if (node.type && predicate(node)) return node
  return findElement(node.props?.children, predicate)
}

function renderLesson() {
  conflictHarness.beginRender()
  return LessonEditor({ lessonId: '42' })
}

async function flushPromises() {
  for (let index = 0; index < 12; index += 1) await Promise.resolve()
}

describe('LessonEditor recovery after a document conflict', () => {
  beforeEach(() => {
    conflictHarness.reset()
    conflictHarness.draft = null
    conflictHarness.autosaveStatus = 'idle'
    conflictHarness.autosaveError = ''
    conflictHarness.autosaveOptions = null
    conflictHarness.getLessonDocument.mockReset().mockResolvedValue(serverResponse(serverDocument))
    conflictHarness.saveLessonDocument.mockReset()
  })

  it('keeps the draft, blocks saves until reload, then offers it for explicit restoration', async () => {
    conflictHarness.saveLessonDocument
      .mockRejectedValueOnce(new ApiError('Version serveur plus récente', 409, 'revision_stale'))
      .mockImplementationOnce(async (_lessonId: string, document: PedagogicalDocumentV3) => serverResponse(document))

    let tree = renderLesson()
    await flushPromises()
    tree = renderLesson()
    await flushPromises()
    tree = renderLesson()

    const editor = findElement(tree, (element) => element.type === conflictHarness.PedagogicalEditor)
    expect(editor).toBeDefined()
    editor.props.onContentChange({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Brouillon local' }] }],
    })
    tree = renderLesson()
    expect(conflictHarness.draft?.document.content.content?.[0].content?.[0].text).toBe('Brouillon local')

    const saveButton = () => findElement(tree, (element) => (
      element.type === 'button' && element.props.className?.includes('lesson-editor-button-primary')
    ))
    saveButton().props.onClick()
    await flushPromises()
    tree = renderLesson()

    const conflictedEditor = findElement(tree, (element) => element.type === conflictHarness.PedagogicalEditor)
    expect(conflictedEditor.props.initialContent.content?.[0].content?.[0].text).toBe('Brouillon local')
    expect(saveButton().props.disabled).toBe(true)
    expect(conflictHarness.saveLessonDocument).toHaveBeenCalledTimes(1)
    expect(conflictHarness.draft?.document.content.content?.[0].content?.[0].text).toBe('Brouillon local')

    await expect(conflictHarness.autosaveOptions.saveRemote(conflictHarness.autosaveOptions.value))
      .rejects.toMatchObject({ code: 'revision_stale' })
    expect(conflictHarness.saveLessonDocument).toHaveBeenCalledTimes(1)

    conflictHarness.reset()
    tree = renderLesson()
    await flushPromises()
    tree = renderLesson()
    await flushPromises()
    tree = renderLesson()
    await flushPromises()
    tree = renderLesson()

    const recovery = findElement(tree, (element) => (
      element.type === 'aside' && element.props.className === 'lesson-editor-recovery'
    ))
    expect(recovery).toBeDefined()
    const reloadedEditor = findElement(tree, (element) => element.type === conflictHarness.PedagogicalEditor)
    expect(reloadedEditor.props.initialContent.content?.[0].content?.[0].text).toBe('Version serveur')
    const restoreButton = findElement(recovery, (element) => (
      element.type === 'button' && element.props.children === 'Restaurer'
    ))
    expect(restoreButton).toBeDefined()
    restoreButton.props.onClick()
    tree = renderLesson()

    const restoredEditor = findElement(tree, (element) => element.type === conflictHarness.PedagogicalEditor)
    expect(restoredEditor.props.initialContent.content?.[0].content?.[0].text).toBe('Brouillon local')
    saveButton().props.onClick()
    await flushPromises()
    tree = renderLesson()

    expect(conflictHarness.saveLessonDocument).toHaveBeenCalledTimes(2)
    expect(conflictHarness.saveLessonDocument.mock.calls[1][1].content.content?.[0].content?.[0].text)
      .toBe('Brouillon local')
    expect(conflictHarness.draft).toBeNull()
  })
})
