import { applicationBlock } from './block-application'
import { annotatedDiagramBlock } from './block-annotated-diagram'
import { corollaryBlock } from './block-corollary'
import { counterexampleBlock } from './block-counterexample'
import { exampleBlock } from './block-example'
import { exampleSentenceBlock } from './block-example-sentence'
import { experimentBlock } from './block-experiment'
import { figureBlock } from './block-figure'
import { flashQuestionBlock } from './block-flash-question'
import { formulaBlock } from './block-formula'
import { frequentErrorBlock } from './block-frequent-error'
import { historyMarkerBlock } from './block-history-marker'
import { intuitionBlock } from './block-intuition'
import { lawBlock } from './block-law'
import { languageRuleBlock } from './block-language-rule'
import { mapBlock } from './block-map'
import { methodBlock } from './block-method'
import { noteBlock } from './block-note'
import { propertyBlock } from './block-property'
import { proofBlock } from './block-proof'
import { reminderBlock } from './block-reminder'
import { sourceDocumentBlock } from './block-source-document'
import { stepBlock } from './block-step'
import { structuredTableBlock } from './block-structured-table'
import { theoremBlock } from './block-theorem'
import { tipBlock } from './block-tip'
import { takeawayBlock } from './block-takeaway'
import { unitBlock } from './block-unit'
import { vocabularyBlock } from './block-vocabulary'
import { warningBlock } from './block-warning'
import { conjugationTableBlock } from './block-conjugation-table'
import { definitionBlock } from './block-definition'
import type { PedagogicalBlockDefinition, PedagogicalSubject } from './blockTypes'

/** Single source of truth for legacy and planned pedagogical block types. */
export const pedagogicalBlockRegistry: readonly PedagogicalBlockDefinition[] = [
  definitionBlock,
  propertyBlock,
  theoremBlock,
  proofBlock,
  stepBlock,
  exampleBlock,
  methodBlock,
  noteBlock,
  warningBlock,
  applicationBlock,
  frequentErrorBlock,
  intuitionBlock,
  reminderBlock,
  takeawayBlock,
  tipBlock,
  counterexampleBlock,
  figureBlock,
  structuredTableBlock,
  vocabularyBlock,
  flashQuestionBlock,
  corollaryBlock,
  formulaBlock,
  historyMarkerBlock,
  mapBlock,
  sourceDocumentBlock,
  lawBlock,
  unitBlock,
  experimentBlock,
  annotatedDiagramBlock,
  languageRuleBlock,
  exampleSentenceBlock,
  conjugationTableBlock,
]

export const legacyPedagogicalBlockKinds = pedagogicalBlockRegistry
  .filter((definition) => definition.legacy)
  .map(({ type, label }) => ({ value: type, label }))

export function getPedagogicalBlocksForSubject(subject?: PedagogicalSubject | null) {
  return pedagogicalBlockRegistry.filter((definition) => (
    definition.subjects === 'all'
    || (subject !== undefined && subject !== null && definition.subjects.includes(subject))
  ))
}
