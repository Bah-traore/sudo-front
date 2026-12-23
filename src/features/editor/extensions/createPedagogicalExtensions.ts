import { Extension, type Attribute, type Extensions } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'
import { Mapping } from '@tiptap/pm/transform'
import StarterKit from '@tiptap/starter-kit'
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableHeader from '@tiptap/extension-table-header'
import TableCell from '@tiptap/extension-table-cell'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import Highlight from '@tiptap/extension-highlight'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import { PedagogicalBlock } from './PedagogicalBlock'
import { InteractiveAnimation } from './InteractiveAnimation'
import { createBlockId, isBlockId, REFERENCEABLE_BLOCK_TYPES } from '../blockIdentity'

export const imageLayouts = [
  { value: 'block', label: 'Dans le flux' },
  { value: 'left', label: 'Alignée à gauche' },
  { value: 'center', label: 'Centrée' },
  { value: 'right', label: 'Alignée à droite' },
  { value: 'float-left', label: 'Habillage à gauche' },
  { value: 'float-right', label: 'Habillage à droite' },
  { value: 'wide', label: 'Pleine largeur' },
] as const
export type ImageLayout = (typeof imageLayouts)[number]['value']

export const wrappingStyles = [
  { value: 'inline', label: 'En ligne', icon: 'inline' },
  { value: 'square', label: 'Carré', icon: 'square' },
  { value: 'tight', label: 'Serré', icon: 'tight' },
  { value: 'top', label: 'En haut', icon: 'top' },
  { value: 'bottom', label: 'En bas', icon: 'bottom' },
  { value: 'through', label: 'Traversant', icon: 'through' },
] as const
export type WrappingStyle = (typeof wrappingStyles)[number]['value']

const DjangoImage = Image.extend({
  draggable: true,
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-media-id'),
        renderHTML: (attributes) => attributes.mediaId
          ? { 'data-media-id': attributes.mediaId }
          : {},
      },
      layout: {
        default: 'block',
        parseHTML: (element) => element.getAttribute('data-layout') || 'block',
        renderHTML: (attributes) => typeof attributes.layout === 'string'
          ? { 'data-layout': attributes.layout }
          : {},
      },
      lockAspectRatio: {
        default: true,
        parseHTML: (element) => element.getAttribute('data-lock-aspect-ratio') !== 'false',
        renderHTML: (attributes) => {
          const width = Number(attributes.width)
          const height = Number(attributes.height)
          const locked = attributes.lockAspectRatio !== false
          const style = [
            Number.isFinite(width) && width > 0 ? `width:${Math.round(width)}px` : '',
            locked ? 'height:auto' : Number.isFinite(height) && height > 0 ? `height:${Math.round(height)}px` : '',
            'max-width:100%',
          ].filter(Boolean).join(';')
          return { 'data-lock-aspect-ratio': String(locked), style }
        },
      },
      opacity: {
        default: 100,
        parseHTML: (element) => Number(element.getAttribute('data-opacity')) || 100,
        renderHTML: (attributes) => {
          const opacity = Number(attributes.opacity)
          return Number.isFinite(opacity) && opacity >= 0 && opacity <= 100
            ? { 'data-opacity': String(opacity), style: `opacity:${opacity / 100}` }
            : {}
        },
      },
      rotation: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-rotation')) || 0,
        renderHTML: (attributes) => {
          const rotation = Number(attributes.rotation)
          return Number.isFinite(rotation) && rotation !== 0
            ? { 'data-rotation': String(rotation), style: `transform:rotate(${rotation}deg)` }
            : {}
        },
      },
      flipHorizontal: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-flip-horizontal') === 'true',
        renderHTML: (attributes) => attributes.flipHorizontal
          ? { 'data-flip-horizontal': 'true', style: 'transform:scaleX(-1)' }
          : {},
      },
      flipVertical: {
        default: false,
        parseHTML: (element) => element.getAttribute('data-flip-vertical') === 'true',
        renderHTML: (attributes) => attributes.flipVertical
          ? { 'data-flip-vertical': 'true', style: 'transform:scaleY(-1)' }
          : {},
      },
      wrappingStyle: {
        default: 'inline',
        parseHTML: (element) => element.getAttribute('data-wrapping-style') || 'inline',
        renderHTML: (attributes) => typeof attributes.wrappingStyle === 'string'
          ? { 'data-wrapping-style': attributes.wrappingStyle }
          : {},
      },
      textDistanceTop: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-text-distance-top')) || 0,
        renderHTML: () => ({}),
      },
      textDistanceBottom: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-text-distance-bottom')) || 0,
        renderHTML: () => ({}),
      },
      textDistanceLeft: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-text-distance-left')) || 0,
        renderHTML: () => ({}),
      },
      textDistanceRight: {
        default: 0,
        parseHTML: (element) => Number(element.getAttribute('data-text-distance-right')) || 0,
        renderHTML: () => ({}),
      },
      textMargins: {
        default: null,
        parseHTML: (element) => {
          const top = Number(element.getAttribute('data-text-distance-top')) || 0
          const bottom = Number(element.getAttribute('data-text-distance-bottom')) || 0
          const left = Number(element.getAttribute('data-text-distance-left')) || 0
          const right = Number(element.getAttribute('data-text-distance-right')) || 0
          if (top === 0 && bottom === 0 && left === 0 && right === 0) return null
          return { top, bottom, left, right }
        },
        renderHTML: (attributes) => {
          const top = Number(attributes.textDistanceTop ?? 0)
          const bottom = Number(attributes.textDistanceBottom ?? 0)
          const left = Number(attributes.textDistanceLeft ?? 0)
          const right = Number(attributes.textDistanceRight ?? 0)
          if (top === 0 && bottom === 0 && left === 0 && right === 0) return {}
          return {
            'data-text-distance-top': String(top),
            'data-text-distance-bottom': String(bottom),
            'data-text-distance-left': String(left),
            'data-text-distance-right': String(right),
            style: `margin:${top}px ${right}px ${bottom}px ${left}px`,
          }
        },
      },
      altText: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-alt-text') || '',
        renderHTML: (attributes) => attributes.altText
          ? { 'data-alt-text': attributes.altText, alt: attributes.altText }
          : {},
      },
    }
  },
})

const cellBackgroundAttribute: Attribute = {
  default: null,
  parseHTML: (element: HTMLElement) => element.getAttribute('data-background-color') || element.style.backgroundColor || null,
  renderHTML: (attributes) => {
    const color = typeof attributes.backgroundColor === 'string' ? attributes.backgroundColor : ''
    return color
      ? { 'data-background-color': color, style: `background-color: ${color}` }
      : {}
  },
}

const ColorTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), backgroundColor: cellBackgroundAttribute }
  },
})

const ColorTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), backgroundColor: cellBackgroundAttribute }
  },
})

const AlignedBlockMath = BlockMath.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      alignment: {
        default: 'left',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-alignment') || 'left',
        renderHTML: (attributes) => ({ 'data-alignment': attributes.alignment }),
      },
    }
  },
  addNodeView() {
    const renderNode = this.parent?.()
    if (!renderNode) return null
    return (props) => {
      const nodeView = renderNode(props)
      const setAlignment = (alignment: unknown) => {
        const value = alignment === 'center' || alignment === 'right' ? alignment : 'left'
        nodeView.dom.setAttribute('data-alignment', value)
      }
      setAlignment(props.node.attrs.alignment)
      return {
        ...nodeView,
        update: (node, decorations, innerDecorations) => {
          const updated = nodeView.update?.(node, decorations, innerDecorations) ?? node.type === props.node.type
          if (updated) setAlignment(node.attrs.alignment)
          return updated
        },
      }
    }
  },
})

interface PositionedBlock {
  node: ProseMirrorNode
  position: number
}

const referenceableTypes = new Set<string>(REFERENCEABLE_BLOCK_TYPES)

function positionedBlocks(document: ProseMirrorNode): PositionedBlock[] {
  const blocks: PositionedBlock[] = []
  document.descendants((node, position) => {
    if (referenceableTypes.has(node.type.name)) blocks.push({ node, position })
  })
  return blocks
}

/** Repairs only missing IDs and collisions introduced by an applied transaction. */
export function createBlockIdentityPlugin(): Plugin {
  return new Plugin({
    appendTransaction(transactions, oldState, newState) {
      if (!transactions.some((transaction) => transaction.docChanged)) return null

      const mapping = new Mapping()
      transactions.forEach((transaction) => mapping.appendMapping(transaction.mapping))
      const oldPositionsById = new Map<string, Set<number>>()
      for (const block of positionedBlocks(oldState.doc)) {
        const id = block.node.attrs.id
        if (!isBlockId(id)) continue
        const mapped = mapping.mapResult(block.position, 1)
        if (mapped.deleted) continue
        const key = id.toLowerCase()
        const positions = oldPositionsById.get(key) || new Set<number>()
        positions.add(mapped.pos)
        oldPositionsById.set(key, positions)
      }

      const blocks = positionedBlocks(newState.doc)
      const groups = new Map<string, PositionedBlock[]>()
      for (const block of blocks) {
        const id = block.node.attrs.id
        if (!isBlockId(id)) continue
        const key = id.toLowerCase()
        const group = groups.get(key) || []
        group.push(block)
        groups.set(key, group)
      }

      // Prefer the node that carried the ID through the transaction mapping.
      // If the ID is new to this document, keep the first occurrence in document order.
      const preserved = new Set<PositionedBlock>()
      const usedIds = new Set<string>()
      for (const [id, group] of groups) {
        const previousPositions = oldPositionsById.get(id)
        const existing = previousPositions
          ? group.find((block) => previousPositions.has(block.position))
          : undefined
        const keeper = existing || group[0]
        if (keeper) {
          preserved.add(keeper)
          usedIds.add(id)
        }
      }

      let transaction = newState.tr
      let changed = false
      for (const block of blocks) {
        const currentId = block.node.attrs.id
        const key = isBlockId(currentId) ? currentId.toLowerCase() : ''
        if (key && preserved.has(block)) continue

        let nextId = ''
        for (let attempt = 0; attempt < 100; attempt += 1) {
          const candidate = createBlockId()
          if (!isBlockId(candidate) || usedIds.has(candidate.toLowerCase())) continue
          nextId = candidate
          usedIds.add(candidate.toLowerCase())
          break
        }
        if (!nextId) throw new Error('Impossible de générer un UUID unique pour ce bloc.')
        transaction = transaction.setNodeMarkup(block.position, undefined, {
          ...block.node.attrs,
          id: nextId,
        }, block.node.marks)
        changed = true
      }

      return changed ? transaction : null
    },
  })
}

const BlockIdentity = Extension.create({
  name: 'blockIdentity',

  addGlobalAttributes() {
    return [{
      types: REFERENCEABLE_BLOCK_TYPES.filter((type) => type !== 'pedagogicalBlock'),
      attributes: {
        id: {
          default: null,
          parseHTML: (element) => element.getAttribute('data-block-id'),
          renderHTML: (attributes) => typeof attributes.id === 'string'
            ? { 'data-block-id': attributes.id }
            : {},
        },
      },
    }]
  },

  addProseMirrorPlugins() {
    return [createBlockIdentityPlugin()]
  },
})

export function createPedagogicalExtensions(
  onMathClick?: (latex: string, position: number, mode: 'inline' | 'block') => void,
): Extensions {
  return [
    StarterKit,
    Underline,
    TextStyle,
    Color,
    Highlight.configure({ multicolor: true }),
    Link.configure({ openOnClick: false }),
    AlignedBlockMath.configure({
      katexOptions: { throwOnError: false },
      onClick: (node, position) => onMathClick?.(String(node.attrs.latex || ''), position, 'block'),
    }),
    InlineMath.configure({
      katexOptions: { throwOnError: false },
      onClick: (node, position) => onMathClick?.(String(node.attrs.latex || ''), position, 'inline'),
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Table.configure({ resizable: true }),
    TableRow,
    ColorTableHeader,
    ColorTableCell,
    DjangoImage.configure({ allowBase64: false }),
    PedagogicalBlock,
    InteractiveAnimation,
    BlockIdentity,
  ]
}
