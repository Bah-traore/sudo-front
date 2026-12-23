import { describe, expect, it } from 'vitest'
import type { JSONContent } from '@tiptap/core'
import { createStructuredBlock, initialPedagogicalBlockValues, updateStructuredBlock, validatePedagogicalBlockForm } from './blockForm'
import { pedagogicalBlockRegistry } from './blockRegistry'

function validValues(definition: (typeof pedagogicalBlockRegistry)[number]) {
  return Object.fromEntries(definition.fields.map((field) => {
    switch (field.input) {
      case 'reference': return [field.name, { type: 'lesson', id: 'lesson-1', label: '' }]
      case 'items': return [field.name, [{ type: 'text', value: 'Exemple' }]]
      case 'table': return [field.name, { headers: ['Terme', 'Valeur'], rows: [['x', '1']] }]
      case 'annotations': return [field.name, [{ label: 'A', description: '' }]]
      case 'resource': return [field.name, '42']
      default: return [field.name, 'Exemple pédagogique']
    }
  }))
}

const structuredBlocks = pedagogicalBlockRegistry.filter((definition) => !definition.legacy)

describe('formulaires des blocs structurés', () => {
  it('valide les valeurs des 22 schémas Zod du registre', () => {
    expect(structuredBlocks).toHaveLength(22)
    for (const definition of structuredBlocks) {
      const result = validatePedagogicalBlockForm(definition, validValues(definition))
      expect(result.success, definition.type).toBe(true)
    }
  })

  it('retourne les erreurs françaises sur les champs obligatoires vides', () => {
    for (const definition of structuredBlocks) {
      const initial = initialPedagogicalBlockValues(definition)
      const invalid = Object.fromEntries(definition.fields.map((field) => [field.name, field.optional ? initial[field.name] : undefined]))
      const result = validatePedagogicalBlockForm(definition, invalid)
      expect(result.success, definition.type).toBe(false)
      expect(Object.keys(result.errors).length, definition.type).toBeGreaterThan(0)
    }
  })

  it('accepte les champs facultatifs vides sans effacer les valeurs requises', () => {
    for (const definition of structuredBlocks) {
      const values = validValues(definition)
      for (const field of definition.fields) if (field.optional) values[field.name] = ''
      expect(validatePedagogicalBlockForm(definition, values).success, definition.type).toBe(true)
    }
  })

  it('crée un bloc structuré validé avec un UUID et conserve les valeurs', () => {
    const definition = structuredBlocks.find(({ type }) => type === 'vocabulary')!
    const values = { term: 'Nombre complexe', definition: 'Une expression a + ib.' }
    const node = createStructuredBlock(definition, values)
    expect(node?.attrs?.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(node?.attrs?.fields).toEqual(values)
  })

  it('modifie les champs sans changer l’UUID ni les enfants Tiptap', () => {
    const definition = structuredBlocks.find(({ type }) => type === 'vocabulary')!
    const children: JSONContent[] = [{ type: 'paragraph', content: [{ type: 'text', text: 'Texte historique' }] }]
    const original: JSONContent = { type: 'pedagogicalBlock', attrs: { id: 'd0a1e2f3-4567-4890-8abc-def012345678', kind: 'vocabulary', title: 'Vocabulaire', fields: { term: 'Ancien', definition: 'Ancienne' } }, content: children }
    const updated = updateStructuredBlock(original, definition, { term: 'Nouveau', definition: 'Définition' })
    expect(updated?.attrs?.id).toBe(original.attrs?.id)
    expect(updated?.content).toEqual(children)
    expect(updated?.attrs?.fields).toEqual({ term: 'Nouveau', definition: 'Définition' })
    const reloaded = JSON.parse(JSON.stringify(updated)) as JSONContent
    expect(reloaded).toEqual(updated)
  })

  it('refuse de convertir un ancien type en formulaire structuré', () => {
    const legacy = pedagogicalBlockRegistry.find(({ type }) => type === 'definition')!
    expect(createStructuredBlock(legacy, { content: 'texte' })).toBeNull()
  })
})
