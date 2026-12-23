import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/core'
import {
  collectBlockIds,
  createBlockId,
  ensureBlockIds,
  hasUniqueBlockIds,
  isBlockId,
} from './blockIdentity'

const validIds = [
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '30000000-0000-4000-8000-000000000003',
]

describe('identité UUID des blocs référencables', () => {
  it('génère des UUID v4 valides et uniques', () => {
    const ids = Array.from({ length: 100 }, createBlockId)
    expect(ids.every(isBlockId)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('attribue un UUID aux blocs référencables sans modifier les nœuds structurels', () => {
    const legacy: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Texte ancien' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
      ],
    }
    let index = 0
    const normalized = ensureBlockIds(legacy, () => validIds[index++])
    const [paragraph, list] = normalized.document.content || []

    expect(normalized.changed).toBe(true)
    expect(paragraph.attrs?.id).toBe(validIds[0])
    expect(list.attrs?.id).toBe(validIds[1])
    expect(list.content?.[0].attrs?.id).toBeUndefined()
    expect(list.content?.[0].content?.[0].attrs?.id).toBe(validIds[2])
    expect(paragraph.content?.[0].attrs?.id).toBeUndefined()
  })

  it('préserve les UUID valides et renouvelle uniquement les doublons suivants', () => {
    const document: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { id: validIds[0] }, content: [{ type: 'text', text: 'Original' }] },
        { type: 'heading', attrs: { id: validIds[0], level: 2 }, content: [{ type: 'text', text: 'Copie' }] },
      ],
    }
    const normalized = ensureBlockIds(document, () => validIds[1])
    const ids = collectBlockIds(normalized.document)

    expect(ids).toEqual([validIds[0], validIds[1]])
    expect(hasUniqueBlockIds(normalized.document)).toBe(true)
    expect(normalized.document.content?.[0].content?.[0].text).toBe('Original')
  })

  it('répare les anciens IDs malformés et ne regénère rien au rechargement', () => {
    const legacy: JSONContent = {
      type: 'doc',
      content: [{ type: 'image', attrs: { id: 'blk_legacy', src: '/image.png' } }],
    }
    const first = ensureBlockIds(legacy, () => validIds[0])
    const reloaded = JSON.parse(JSON.stringify(first.document)) as JSONContent
    const second = ensureBlockIds(reloaded, () => validIds[1])

    expect(isBlockId(first.document.content?.[0].attrs?.id)).toBe(true)
    expect(second.changed).toBe(false)
    expect(second.document.content?.[0].attrs?.id).toBe(first.document.content?.[0].attrs?.id)
    expect(second.document.content?.[0].attrs?.src).toBe('/image.png')
  })

  it('conserve les UUID pendant une modification et une sérialisation JSON', () => {
    const original: JSONContent = {
      type: 'pedagogicalBlock',
      attrs: { id: validIds[0], kind: 'example', title: 'Avant' },
      content: [{ type: 'paragraph', attrs: { id: validIds[1] }, content: [{ type: 'text', text: 'Exemple' }] }],
    }
    const modified = {
      ...original,
      attrs: { ...(original.attrs || {}), title: 'Après' },
    }
    const reloaded = JSON.parse(JSON.stringify(modified)) as JSONContent

    expect(reloaded.attrs?.id).toBe(validIds[0])
    expect(reloaded.content?.[0].attrs?.id).toBe(validIds[1])
    expect(hasUniqueBlockIds(reloaded)).toBe(true)
  })

  it('indique les IDs absents ou dupliqués comme non uniques', () => {
    expect(hasUniqueBlockIds({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe(false)
    expect(hasUniqueBlockIds({
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { id: validIds[0] } },
        { type: 'heading', attrs: { id: validIds[0] } },
      ],
    })).toBe(false)
  })
})
