import { describe, expect, it } from 'vitest'
import { createAnimationExample } from './schema'
import { AnimationModelV2Schema, migrateAnimationModel, migrateAnimationModelsInDocument } from './animationModelV2'

const templateNames = ['fonction_curseur', 'cercle_trigo', 'plan_complexe', 'schema_legende', 'coupe_strates'] as const
const stableId = '3be36f91-6c50-45a9-83da-5ce8aefbba17'

describe('migration des animations vers le modèle v2', () => {
  it.each(templateNames)('migre le modèle historique %s sans perdre son aperçu statique', (template) => {
    const legacy = createAnimationExample(template)
    const current = migrateAnimationModel(legacy, { createId: () => stableId })
    expect(AnimationModelV2Schema.safeParse(current).success).toBe(true)
    expect(current.kind).toBe('template')
    expect(current.schema_version).toBe(2)
    expect(current.id).toBe(stableId)
    expect(current.repli_statique).toEqual(legacy.repli_statique)
    expect(current.texte_alternatif).toBe(legacy.texte_alternatif)
    if (current.kind === 'template') expect(current.modele.template).toBe(template)
  })

  it('migre les modèles des nœuds Tiptap une seule fois et conserve le document source', () => {
    const document = {
      type: 'doc',
      content: [{ type: 'interactiveAnimation', attrs: { model: createAnimationExample('cercle_trigo') } }],
    }
    const migrated = migrateAnimationModelsInDocument(document, { createId: () => stableId })
    expect(document.content[0].attrs.model.schema_version).toBe(1)
    const migratedModel = (migrated as { content: { attrs: { model: { schema_version: number; id: string } } }[] }).content[0].attrs.model
    expect(migratedModel.schema_version).toBe(2)
    expect(migratedModel.id).toBe(stableId)
  })

  it('ne change pas l’identifiant d’un modèle déjà migré', () => {
    const once = migrateAnimationModel(createAnimationExample('schema_legende'), { createId: () => stableId })
    const again = migrateAnimationModel(once, { createId: () => '694faf8b-3761-4c82-857b-a4b97b8767b9' })
    expect(again.id).toBe(stableId)
  })
})
