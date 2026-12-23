import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Editor } from '@tiptap/core'

const hookHarness = vi.hoisted(() => {
  type Slot = { kind: string; value?: any; deps?: readonly unknown[]; cleanup?: () => void }
  const harness: {
    slots: Slot[]
    index: number
    editor: any
    beginRender: () => void
    useRef: (initial: unknown) => { current: any }
    useState: (initial: unknown) => [any, (value: any) => void]
    useEffect: () => void
    useLayoutEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void
    useMemo: <T>(factory: () => T) => T
    unmount: () => void
  } = {
    slots: [],
    index: 0,
    editor: null,
    beginRender() { this.index = 0 },
    useRef(initial) {
      const index = this.index++
      if (!this.slots[index]) this.slots[index] = { kind: 'ref', value: { current: initial } }
      return this.slots[index].value
    },
    useState(initial) {
      const index = this.index++
      if (!this.slots[index]) {
        const value = typeof initial === 'function' ? initial() : initial
        this.slots[index] = { kind: 'state', value: [value, vi.fn()] }
      }
      return this.slots[index].value
    },
    useEffect() { this.index++ },
    useLayoutEffect(effect, deps) {
      const index = this.index++
      const previous = this.slots[index]
      const changed = !previous
        || !deps
        || !previous.deps
        || deps.length !== previous.deps.length
        || deps.some((value, depIndex) => !Object.is(value, previous.deps?.[depIndex]))
      if (!changed) return
      previous?.cleanup?.()
      const cleanup = effect()
      this.slots[index] = { kind: 'layout', deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined }
    },
    useMemo(factory) {
      this.index++
      return factory()
    },
    unmount() {
      for (const slot of this.slots) slot?.cleanup?.()
    },
  }
  return harness
})

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useRef: hookHarness.useRef.bind(hookHarness),
    useState: hookHarness.useState.bind(hookHarness),
    useEffect: hookHarness.useEffect.bind(hookHarness),
    useLayoutEffect: hookHarness.useLayoutEffect.bind(hookHarness),
    useMemo: hookHarness.useMemo.bind(hookHarness),
  }
})

vi.mock('@tiptap/react', () => ({
  EditorContent: () => null,
  useEditor: () => hookHarness.editor,
}))

vi.mock('./EditorContextMenu', () => ({ EditorContextMenu: () => null }))

import { PedagogicalEditor } from './PedagogicalEditor'

function makeEditor() {
  const insertions: unknown[] = []
  const chain: any = {}
  chain.focus = () => chain
  chain.insertContent = (content: unknown) => {
    insertions.push(content)
    return chain
  }
  chain.run = () => undefined
  const editor = {
    isDestroyed: false,
    getAttributes: () => ({ layout: 'block' }),
    isActive: () => false,
    can: () => ({ undo: () => true, redo: () => true }),
    chain: () => chain,
    state: { doc: { nodeAt: () => null } },
    view: { dispatch: vi.fn() },
  } as unknown as Editor
  return { editor, insertions }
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

function renderEditor(documentKey: string, imageUpload: (file: File, alt: string, onProgress: (percent: number) => void) => Promise<any>) {
  hookHarness.beginRender()
  const tree = PedagogicalEditor({
    context: 'lesson',
    documentKey,
    initialContent: { type: 'doc', content: [{ type: 'paragraph' }] },
    imageUpload,
  })
  const input = findElement(tree, (element) => (
    element.type === 'input' && element.props['aria-label'] === 'Choisir une image'
  ))
  if (!input) throw new Error('Le composant ne contient pas son champ d’upload image.')
  return input
}

function chooseFile(input: any, filename = 'schema.png') {
  const file = { name: filename } as File
  input.props.onChange({ target: { files: [file] }, currentTarget: { value: filename } })
  return file
}

async function settleAsyncCallback() {
  await Promise.resolve()
  await Promise.resolve()
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('PedagogicalEditor image upload lifecycle', () => {
  let editor: ReturnType<typeof makeEditor>

  beforeEach(() => {
    hookHarness.unmount()
    hookHarness.slots = []
    hookHarness.index = 0
    editor = makeEditor()
    hookHarness.editor = editor.editor
  })

  it('inserts a successful upload through the component callback into its initiating editor', async () => {
    const upload = vi.fn(async (_file, alt) => ({ id: 42, src: '/media/42.png', alt, title: alt }))
    const input = renderEditor('lesson-1', upload)

    chooseFile(input, 'figure.png')
    await settleAsyncCallback()

    expect(upload).toHaveBeenCalledOnce()
    expect(upload.mock.calls[0][1]).toBe('figure')
    expect(editor.insertions).toHaveLength(1)
    expect(editor.insertions[0]).toMatchObject({ type: 'image', attrs: { mediaId: '42' } })
  })

  it('discards a late response after the component switches lessons', async () => {
    const request = deferred<{ id: number; src: string; alt: string; title: string }>()
    const upload = vi.fn(() => request.promise)
    const input = renderEditor('lesson-1', upload)

    chooseFile(input)
    renderEditor('lesson-2', upload)
    request.resolve({ id: 7, src: '/media/7.png', alt: 'schema', title: 'schema' })
    await settleAsyncCallback()

    expect(editor.insertions).toHaveLength(0)
  })

  it('discards a late response after the component unmounts', async () => {
    const request = deferred<{ id: number; src: string; alt: string; title: string }>()
    const input = renderEditor('lesson-1', () => request.promise)

    chooseFile(input)
    hookHarness.unmount()
    request.resolve({ id: 8, src: '/media/8.png', alt: 'schema', title: 'schema' })
    await settleAsyncCallback()

    expect(editor.insertions).toHaveLength(0)
  })

  it('keeps two uploads in the same lesson independent', async () => {
    const first = deferred<{ id: number; src: string; alt: string; title: string }>()
    const second = deferred<{ id: number; src: string; alt: string; title: string }>()
    const upload = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const input = renderEditor('lesson-1', upload)

    chooseFile(input, 'first.png')
    chooseFile(input, 'second.png')
    second.resolve({ id: 2, src: '/media/2.png', alt: 'second', title: 'second' })
    first.resolve({ id: 1, src: '/media/1.png', alt: 'first', title: 'first' })
    await settleAsyncCallback()

    expect(editor.insertions).toHaveLength(2)
    expect(editor.insertions.map((value: any) => value.attrs.mediaId).sort()).toEqual(['1', '2'])
  })

  it('does not insert after a network failure', async () => {
    const input = renderEditor('lesson-1', async () => { throw new Error('réseau indisponible') })

    chooseFile(input)
    await settleAsyncCallback()

    expect(editor.insertions).toHaveLength(0)
  })

  it('invalidates an upload across rapid lesson changes', async () => {
    const request = deferred<{ id: number; src: string; alt: string; title: string }>()
    const upload = vi.fn(() => request.promise)
    const input = renderEditor('lesson-1', upload)

    chooseFile(input)
    renderEditor('lesson-2', upload)
    renderEditor('lesson-3', upload)
    request.resolve({ id: 9, src: '/media/9.png', alt: 'schema', title: 'schema' })
    await settleAsyncCallback()

    expect(editor.insertions).toHaveLength(0)
  })
})
