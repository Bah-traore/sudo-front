import type { Extensions } from '@tiptap/core'
import { createPedagogicalExtensions, imageLayouts, type ImageLayout } from './createPedagogicalExtensions'

export function createLessonExtensions(
  onMathClick?: (latex: string, position: number, mode: 'inline' | 'block') => void,
): Extensions {
  return createPedagogicalExtensions(onMathClick)
}

export { imageLayouts, type ImageLayout }
