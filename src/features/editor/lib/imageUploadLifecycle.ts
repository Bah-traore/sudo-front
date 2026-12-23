import type { Editor } from '@tiptap/core'

export interface ImageUploadSession {
  generation: number
  documentKey?: string
  context: string
  editor: Editor | null
  mounted: boolean
}

export interface UploadedLessonImage {
  id: number
  src: string
  alt: string
  title: string
}

export type LessonImageUpload = (
  file: File,
  alt: string,
  onProgress: (percent: number) => void,
) => Promise<UploadedLessonImage>

interface UploadImageIntoSessionOptions {
  file: File
  alt: string
  session: ImageUploadSession
  getCurrentSession: () => ImageUploadSession
  imageUpload: LessonImageUpload
  replacementPosition: number | null
  clearReplacementPosition: (position: number | null) => void
  setStatus: (status: string) => void
}

function sessionIsCurrent(
  captured: ImageUploadSession,
  current: ImageUploadSession,
  editor: Editor,
) {
  return captured.mounted
    && current.mounted
    && captured.generation === current.generation
    && captured.documentKey === current.documentKey
    && captured.context === current.context
    && captured.editor === editor
    && current.editor === editor
    && !editor.isDestroyed
}
/** Upload and insert only into the exact editor session that started the request. */
export async function uploadImageIntoSession({
  file,
  alt,
  session,
  getCurrentSession,
  imageUpload,
  replacementPosition,
  clearReplacementPosition,
  setStatus,
}: UploadImageIntoSessionOptions): Promise<boolean> {
  const editor = session.editor
  if (!editor || !sessionIsCurrent(session, getCurrentSession(), editor)) return false

  const updateStatus = (status: string) => {
    if (sessionIsCurrent(session, getCurrentSession(), editor)) setStatus(status)
  }

  updateStatus('Téléversement…')
  try {
    const uploaded = await imageUpload(file, alt, (percent) => {
      updateStatus(`Téléversement : ${percent} %`)
    })
    if (!sessionIsCurrent(session, getCurrentSession(), editor)) return false

    const existingNode = replacementPosition === null
      ? null
      : editor.state.doc.nodeAt(replacementPosition)
    if (replacementPosition !== null && existingNode?.type.name !== 'image') {
      updateStatus('L’image à remplacer n’est plus disponible dans cette leçon.')
      return false
    }
    const existingAttrs = existingNode?.attrs || {}
    const attrs = {
      ...existingAttrs,
      src: uploaded.src,
      alt: uploaded.alt,
      title: uploaded.title,
      mediaId: String(uploaded.id),
      width: existingAttrs.width ?? null,
      height: existingAttrs.height ?? null,
      layout: existingAttrs.layout || 'block',
    }

    if (replacementPosition !== null) {
      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(replacementPosition, undefined, attrs),
      )
    } else {
      editor.chain().focus().insertContent({ type: 'image', attrs }).run()
    }
    clearReplacementPosition(replacementPosition)
    updateStatus('Image insérée')
    return true
  } catch (reason) {
    updateStatus(reason instanceof Error ? reason.message : 'Le téléversement a échoué.')
    return false
  }
}
