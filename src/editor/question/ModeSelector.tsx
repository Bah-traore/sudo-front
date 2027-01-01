import { defaultDataType, type ExpectedDataType, type QuestionDraft, type ResponseMode, responseModes } from './types'

const modeGroups: Array<{ title: string; modes: ResponseMode[] }> = [
  { title: 'Saisie structurée', modes: ['numeric', 'math_expression'] },
  { title: 'Choisir ou organiser', modes: ['single_choice', 'multiple_choice', 'matching', 'ordering'] },
  { title: 'Réponse construite', modes: ['fill_blanks', 'table', 'interactive_diagram', 'written_work'] },
]

const labels: Record<ResponseMode, string> = {
  numeric: 'Valeur numérique', math_expression: 'Expression mathématique',
  single_choice: 'Choix unique', multiple_choice: 'Choix multiples',
  fill_blanks: 'Texte à trous', matching: 'Association', ordering: 'Classement',
  table: 'Tableau', interactive_diagram: 'Schéma interactif', written_work: 'Réponse rédigée',
}

const dataTypeLabels: Record<ExpectedDataType, string> = {
  real: 'Réel', integer: 'Entier', decimal: 'Décimal', fraction: 'Fraction', complex: 'Complexe',
  algebraic_expression: 'Expression algébrique', text: 'Texte', choice: 'Choix', choice_set: 'Ensemble de choix',
  ordered_list: 'Liste ordonnée', table_data: 'Données tabulaires', diagram_data: 'Données de schéma',
}

const dataTypeOptions: Partial<Record<ResponseMode, ExpectedDataType[]>> = {
  numeric: ['real', 'integer', 'decimal', 'fraction', 'complex'],
  math_expression: ['fraction', 'complex', 'algebraic_expression'],
}

export function ModeSelector({ value, onChange }: { value: QuestionDraft; onChange: (next: QuestionDraft) => void }) {
  function chooseMode(mode: ResponseMode) {
    const expectedType = (dataTypeOptions[mode] || [defaultDataType(mode)]).includes(value.response.expected_data_type)
      ? value.response.expected_data_type
      : defaultDataType(mode)
    onChange({
      ...value,
      response: { mode, expected_data_type: expectedType },
      content: mode === 'single_choice' || mode === 'multiple_choice'
        ? { ...value.content, config: { ...value.content.config, choices: value.content.config.choices || ['', ''] } }
        : value.content,
    })
  }

  return <section className="qv2-mode-selector" aria-labelledby="qv2-mode-heading">
    <h3 id="qv2-mode-heading">Mode de réponse</h3>
    {modeGroups.map((group) => <fieldset className="qv2-mode-group" key={group.title}>
      <legend>{group.title}</legend>
      <div className="qv2-mode-cards">
        {group.modes.filter((mode) => responseModes.includes(mode)).map((mode) => <button
          key={mode} type="button" className="qv2-mode-card" aria-pressed={value.response.mode === mode}
          onClick={() => chooseMode(mode)}
        >{labels[mode]}</button>)}
      </div>
    </fieldset>)}
    {(dataTypeOptions[value.response.mode]?.length || 0) > 1 && <label className="qv2-inline-field">
      <span>Type de donnée attendu</span>
      <select value={value.response.expected_data_type} onChange={(event) => onChange({
        ...value, response: { mode: value.response.mode, expected_data_type: event.target.value as ExpectedDataType },
      })}>
        {dataTypeOptions[value.response.mode]?.map((item) => <option key={item} value={item}>{dataTypeLabels[item]}</option>)}
      </select>
    </label>}
  </section>
}
