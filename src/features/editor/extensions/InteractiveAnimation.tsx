import { Node, mergeAttributes } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useState } from 'react'
import { AnimationDialog } from '../interactive-animation/AnimationDialog'
import { AnimationInteractiveSchema } from '../interactive-animation/schema'
import { AnimationSceneSchema } from '../interactive-animation/sceneSchema'
import { AnimationPreview } from '../interactive-animation/AnimationPreview'
import { ScenePreview } from '../interactive-animation/ScenePreview'

function AnimationNodeView({ node, editor, selected, updateAttributes }: NodeViewProps) {
  const [editing, setEditing] = useState(false)
  const parsed = AnimationInteractiveSchema.safeParse(node.attrs.model)
  const parsedScene = AnimationSceneSchema.safeParse(node.attrs.model)
  const model = parsed.success ? parsed.data : parsedScene.success ? parsedScene.data : null
  const localResources = readLocalImageResources(editor.getJSON())
  if (!model) return <NodeViewWrapper className="animation-node-invalid" role="note">Animation indisponible · le texte du cours reste lisible.</NodeViewWrapper>
  return (
    <NodeViewWrapper className={`animation-node${selected ? ' is-selected' : ''}`} contentEditable={false}>
      {parsed.success ? <AnimationPreview model={parsed.data} /> : parsedScene.success ? <ScenePreview scene={parsedScene.data} localResources={localResources} /> : null}
      {selected && <button className="animation-node-edit" type="button" onClick={() => setEditing(true)}>Modifier ce modèle</button>}
      {editing && <AnimationDialog initial={model} localResources={localResources} resources={[...localResources.keys()].map((id) => ({ id, label: `Ressource ${id}` }))} onCancel={() => setEditing(false)} onSave={(nextModel) => { updateAttributes({ model: nextModel }); setEditing(false) }} />}
    </NodeViewWrapper>
  )
}

function readLocalImageResources(document: JSONContent) {
  const resources = new Map<string, string>()
  const visit = (current: JSONContent) => {
    const source = localSource(String(current.attrs?.src || ''))
    if (current.type === 'image' && current.attrs?.mediaId && source) {
      resources.set(String(current.attrs.mediaId), source)
    }
    current.content?.forEach(visit)
  }
  visit(document)
  return resources
}

function localSource(source: string) {
  if ((source.startsWith('/') && !source.startsWith('//')) || source.startsWith('./') || source.startsWith('../')) return source
  if (typeof window === 'undefined') return ''
  try {
    const parsed = new URL(source, window.location.href)
    return parsed.origin === window.location.origin ? `${parsed.pathname}${parsed.search}` : ''
  } catch { return '' }
}

export const InteractiveAnimation = Node.create({
  name: 'interactiveAnimation',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      model: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          try { return JSON.parse(element.getAttribute('data-animation-model') || 'null') as unknown } catch { return null }
        },
        renderHTML: (attributes) => attributes.model && typeof attributes.model === 'object'
          ? { 'data-animation-model': JSON.stringify(attributes.model) }
          : {},
      },
    }
  },
  parseHTML() { return [{ tag: 'figure[data-interactive-animation]' }] },
  renderHTML({ HTMLAttributes, node }) {
    const parsed = AnimationInteractiveSchema.safeParse(node.attrs.model)
    const parsedScene = AnimationSceneSchema.safeParse(node.attrs.model)
    const title = parsed.success ? parsed.data.titre : parsedScene.success ? parsedScene.data.titre : 'Animation interactive'
    const fallback = parsed.success ? parsed.data.repli_statique.description : parsedScene.success ? parsedScene.data.repli_statique.description : 'Cette activité reste accompagnée d’une explication textuelle.'
    return ['figure', mergeAttributes(HTMLAttributes, { 'data-interactive-animation': '', class: 'animation-static-fallback' }), ['figcaption', {}, title], ['p', {}, fallback]]
  },
  addNodeView() { return ReactNodeViewRenderer(AnimationNodeView) },
})
