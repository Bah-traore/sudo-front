import { getSchema, type JSONContent } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorState } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'
import { createPedagogicalExtensions, createBlockIdentityPlugin } from './extensions/createPedagogicalExtensions'
import { findBlockById, hasUniqueBlockIds, isBlockId } from './blockIdentity'

const schema = getSchema(createPedagogicalExtensions())
const paragraph = (text: string, id?: string): JSONContent => ({
  type: 'paragraph', ...(id ? { attrs: { id } } : {}),
  content: text ? [{ type: 'text', text }] : [],
})
function createState(content: JSONContent[]): EditorState {
  return EditorState.create({
    schema,
    doc: schema.nodeFromJSON({ type: 'doc', content }),
    plugins: [createBlockIdentityPlugin()],
  })
}
function apply(state: EditorState, transaction: EditorState['tr']): EditorState {
  return state.applyTransaction(transaction).state
}
function blockId(node: ProseMirrorNode): string | null {
  return typeof node.attrs.id === 'string' ? node.attrs.id : null
}

describe('transactions ProseMirror de l’identité des blocs', () => {
  it('attribue un UUID à un bloc créé par insertion', () => {
    const originalId = '10000000-0000-4000-8000-000000000001'
    let state = createState([paragraph('Départ', originalId)])
    state = apply(state, state.tr.insert(state.doc.content.size, schema.nodeFromJSON(paragraph('Nouveau'))))
    expect(isBlockId(blockId(state.doc.child(1)))).toBe(true)
    expect(blockId(state.doc.child(0))).toBe(originalId)
  })

  it('conserve l’UUID lors d’une modification sans transaction de réparation', () => {
    const id = '20000000-0000-4000-8000-000000000002'
    const state = createState([paragraph('Texte', id)])
    const applied = state.applyTransaction(state.tr.insertText(' modifié', 6))
    expect(blockId(applied.state.doc.child(0))).toBe(id)
    expect(applied.transactions).toHaveLength(1)
  })

  it('conserve les UUID au déplacement de blocs', () => {
    const firstId = '30000000-0000-4000-8000-000000000003'
    const secondId = '40000000-0000-4000-8000-000000000004'
    let state = createState([paragraph('Premier', firstId), paragraph('Second', secondId)])
    const start = state.doc.child(0).nodeSize
    const second = state.doc.child(1)
    state = apply(state, state.tr.delete(start, start + second.nodeSize).insert(0, second))
    expect(blockId(state.doc.child(0))).toBe(secondId)
    expect(blockId(state.doc.child(1))).toBe(firstId)
    expect(hasUniqueBlockIds(state.doc.toJSON() as JSONContent)).toBe(true)
  })

  it('renouvelle chaque UUID référencable dans un bloc pédagogique dupliqué', () => {
    const parentId = '50000000-0000-4000-8000-000000000005'
    const childId = '60000000-0000-4000-8000-000000000006'
    let state = createState([{
      type: 'pedagogicalBlock', attrs: { id: parentId, kind: 'example', title: 'Exemple' },
      content: [paragraph('Étape', childId)],
    }])
    const original = state.doc.child(0)
    state = apply(state, state.tr.insert(0, original))
    const duplicateIds = [blockId(state.doc.child(0)), blockId(state.doc.child(0).child(0))]
    const originalIds = [blockId(state.doc.child(1)), blockId(state.doc.child(1).child(0))]
    expect(originalIds).toEqual([parentId, childId])
    expect(duplicateIds.every(isBlockId)).toBe(true)
    expect(new Set([...originalIds, ...duplicateIds]).size).toBe(4)
  })

  it('préserve les IDs uniques au collage et renouvelle le seul conflit', () => {
    const originalId = '70000000-0000-4000-8000-000000000007'
    const pastedId = '80000000-0000-4000-8000-000000000008'
    let state = createState([paragraph('Original', originalId)])
    state = apply(state, state.tr.insert(state.doc.content.size, schema.nodeFromJSON(paragraph('Collé', pastedId))))
    state = apply(state, state.tr.insert(0, schema.nodeFromJSON(paragraph('Copie', originalId))))
    const ids = [0, 1, 2].map((index) => blockId(state.doc.child(index)))
    expect(isBlockId(ids[0])).toBe(true)
    expect(ids[0]).not.toBe(originalId)
    expect(ids[1]).toBe(originalId)
    expect(ids[2]).toBe(pastedId)
    expect(new Set(ids).size).toBe(3)
  })

  it('recherche récursivement un nœud imbriqué et retourne type, position, parent et enfants', () => {
    const parentId = '90000000-0000-4000-8000-000000000009'
    const paragraphId = 'a0000000-0000-4000-8000-00000000000a'
    const formulaId = 'b0000000-0000-4000-8000-00000000000b'
    const state = createState([{
      type: 'pedagogicalBlock', attrs: { id: parentId, kind: 'definition', title: 'Définition' },
      content: [{ type: 'paragraph', attrs: { id: paragraphId }, content: [
        { type: 'text', text: 'Valeur ' },
        { type: 'inlineMath', attrs: { id: formulaId, latex: 'x+1' } },
      ] }],
    }])
    const formula = findBlockById(state.doc, formulaId)
    const parent = findBlockById(state.doc, parentId)
    expect(formula?.type).toBe('inlineMath')
    expect(formula && state.doc.nodeAt(formula.position)?.type.name).toBe('inlineMath')
    expect(formula?.parent?.type.name).toBe('paragraph')
    expect(parent?.children[0].id).toBe(paragraphId)
    expect(parent?.children[0].children[0].id).toBe(formulaId)
  })

  it('sérialise et recharge les UUID sans les modifier', () => {
    const id = 'c0000000-0000-4000-8000-00000000000c'
    const state = createState([paragraph('Persisté', id)])
    const reloaded = createState((state.doc.toJSON() as JSONContent).content || [])
    expect(blockId(reloaded.doc.child(0))).toBe(id)
    expect(hasUniqueBlockIds(reloaded.doc.toJSON() as JSONContent)).toBe(true)
  })
})
