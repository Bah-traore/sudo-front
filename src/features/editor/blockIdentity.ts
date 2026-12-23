import type { JSONContent } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

/** Nodes that represent pedagogical content and can be referenced individually. */
export const REFERENCEABLE_BLOCK_TYPES = [
  'paragraph',
  'heading',
  'inlineMath',
  'blockMath',
  'image',
  'table',
  'bulletList',
  'orderedList',
  'blockquote',
  'codeBlock',
  'pedagogicalBlock',
  'interactiveAnimation',
] as const

const REFERENCEABLE_BLOCK_TYPE_SET = new Set<string>(REFERENCEABLE_BLOCK_TYPES)
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type ReferenceableBlockType = (typeof REFERENCEABLE_BLOCK_TYPES)[number]

export interface BlockIdentityReference {
  id: string
  type: string
  position: number
  node: ProseMirrorNode
  parent: ProseMirrorNode | null
  parentPosition: number | null
  /** Nested referenceable blocks, skipping structural Tiptap nodes. */
  children: BlockIdentityReference[]
}

/** Generates an RFC 4122 version 4 UUID using the browser's secure RNG. */
export function createBlockId(): string {
  const source = globalThis.crypto
  if (typeof source?.randomUUID === 'function') return source.randomUUID()
  if (typeof source?.getRandomValues !== 'function') {
    throw new Error('La génération sécurisée des identifiants UUID est indisponible dans ce navigateur.')
  }

  const bytes = source.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Backwards-compatible name used by the structured-block editor. */
export const createPedagogicalBlockId = createBlockId

export function isBlockId(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Backwards-compatible name used by existing editor tests and callers. */
export const isPedagogicalBlockId = isBlockId

function isReferenceableJsonNode(node: JSONContent): boolean {
  return typeof node.type === 'string' && REFERENCEABLE_BLOCK_TYPE_SET.has(node.type)
}

export function collectBlockIds(document: JSONContent): string[] {
  const ids: string[] = []
  const visit = (node: JSONContent) => {
    if (isReferenceableJsonNode(node) && isBlockId(node.attrs?.id)) ids.push(node.attrs.id)
    node.content?.forEach(visit)
  }
  visit(document)
  return ids
}

/** Backwards-compatible name; it now includes every referenceable block. */
export const collectPedagogicalBlockIds = collectBlockIds

export function hasUniqueBlockIds(document: JSONContent): boolean {
  const ids: string[] = []
  let allPresentAndValid = true
  const visit = (node: JSONContent) => {
    if (isReferenceableJsonNode(node)) {
      const id = node.attrs?.id
      if (!isBlockId(id)) allPresentAndValid = false
      else ids.push(id.toLowerCase())
    }
    node.content?.forEach(visit)
  }
  visit(document)
  return allPresentAndValid && ids.length === new Set(ids).size
}

/** Backwards-compatible name; it now checks every referenceable block. */
export const hasUniquePedagogicalBlockIds = hasUniqueBlockIds

function nextUnusedId(used: Set<string>, reserved: Set<string>, generateId: () => string): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = generateId()
    const key = candidate.toLowerCase()
    if (!isBlockId(candidate) || used.has(key) || reserved.has(key)) continue
    used.add(key)
    reserved.add(key)
    return candidate
  }
  throw new Error('Impossible de générer un UUID unique pour ce bloc.')
}

/** Preserves valid IDs, fills missing IDs, and repairs later collisions. */
export function ensureBlockIds(
  document: JSONContent,
  generateId: () => string = createBlockId,
): { document: JSONContent; changed: boolean } {
  const reserved = new Set<string>()
  const reserveExistingIds = (node: JSONContent) => {
    if (isReferenceableJsonNode(node) && isBlockId(node.attrs?.id)) {
      reserved.add(node.attrs.id.toLowerCase())
    }
    node.content?.forEach(reserveExistingIds)
  }
  reserveExistingIds(document)

  const seen = new Set<string>()
  let changed = false

  const visit = (node: JSONContent): JSONContent => {
    let attrs = node.attrs
    if (isReferenceableJsonNode(node)) {
      const currentId = attrs?.id
      const key = isBlockId(currentId) ? currentId.toLowerCase() : ''
      if (!key || seen.has(key)) {
        const id = nextUnusedId(seen, reserved, generateId)
        attrs = { ...(attrs || {}), id }
        changed = true
      } else {
        seen.add(key)
        reserved.add(key)
      }
    }

    const content = node.content?.map(visit)
    if (attrs === node.attrs && content?.every((child, index) => child === node.content?.[index])) return node
    return { ...node, ...(attrs ? { attrs } : {}), ...(content ? { content } : {}) }
  }

  return { document: visit(document), changed }
}

/** Backwards-compatible name; it now normalizes every referenceable block. */
export const ensurePedagogicalBlockIds = ensureBlockIds

/** Searches the full ProseMirror tree and returns nested block relationships. */
export function findBlockById(document: ProseMirrorNode, id: string): BlockIdentityReference | null {
  if (!isBlockId(id)) return null

  let result: BlockIdentityReference | null = null
  const visit = (
    node: ProseMirrorNode,
    position: number,
    parent: ProseMirrorNode | null,
    parentPosition: number | null,
    parentBlock: BlockIdentityReference | null,
  ) => {
    let nestedParent = parentBlock
    if (REFERENCEABLE_BLOCK_TYPE_SET.has(node.type.name) && isBlockId(node.attrs.id)) {
      const reference: BlockIdentityReference = {
        id: node.attrs.id,
        type: node.type.name,
        position,
        node,
        parent,
        parentPosition: parent?.type.name === 'doc' ? null : parentPosition,
        children: [],
      }
      parentBlock?.children.push(reference)
      if (reference.id.toLowerCase() === id.toLowerCase() && !result) result = reference
      nestedParent = reference
    }

    node.forEach((child, offset) => {
      visit(child, position + 1 + offset, node, position, nestedParent)
    })
  }

  visit(document, -1, null, null, null)
  return result
}
