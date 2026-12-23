import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SceneEditorDialog } from './SceneEditorDialog'
import { createSceneExample, sceneExampleOptions } from './sceneExamples'
import { AnimationSceneSchema } from './sceneSchema'
import { evaluateScene, createInitialSceneControlState } from './sceneRuntime'

describe('modèles de départ et éditeur de scène', () => {
  it('fournit des exemples Zod valides pour la géologie, la cellule et la mitose', () => {
    for (const option of sceneExampleOptions) {
      const example = createSceneExample(option.value)
      expect(AnimationSceneSchema.safeParse(example).success).toBe(true)
      expect(evaluateScene(example, createInitialSceneControlState(example)).layers.length).toBeGreaterThan(0)
    }
  })

  it('montre les panneaux de scène et l’aperçu dans le navigateur', () => {
    const html = renderToStaticMarkup(<SceneEditorDialog onSave={() => undefined} onCancel={() => undefined} onUseReadyTemplate={() => undefined} />)
    expect(html).toContain('Éditeur de scène')
    expect(html).toContain('Calques')
    expect(html).toContain('Contrôles')
    expect(html).toContain('Variables')
    expect(html).toContain('Fiches')
    expect(html).toContain('Réinitialiser')
    expect(html).toContain('Sans interaction')
  })
})
