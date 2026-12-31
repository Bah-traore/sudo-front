import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { postForm } from '../../api/client'
import { getNationalReferenceState, saveNationalReferenceEntry } from '../../api/national-reference.api'
import type { NationalClassOption, NationalCurriculum, NationalCycle, NationalReferenceFormValues, NationalReferenceKind, NationalReferenceState, NationalSeries } from '../../api/national-reference.api'
import { useAppToast } from '../../app/providers'
import { PagedList } from '../../components/ui/PagedList'
import './reference-national.css'

type FormValue = string | boolean
type FormValues = Record<string, FormValue>
type SelectOption = { value: string; label: string }
type FieldConfig = { name: string; label: string; type: 'text' | 'number' | 'textarea' | 'select' | 'checkbox'; required?: boolean; options?: SelectOption[]; help?: string }
type EditorState = { kind: NationalReferenceKind; id: number | null; values: FormValues; lockedFields: string[] }

const STEP_ITEMS = [
  { id: '01', title: 'Années scolaires' },
  { id: '02', title: 'Documents officiels et matières' },
  { id: '03', title: 'Programmes pédagogiques' },
  { id: '04', title: 'Contributeurs et Premium' },
] as const

type NationalStep = '01' | '02' | '03' | '04'

function stepFromHash(): NationalStep {
  const hash = window.location.hash
  if (!hash.startsWith('#')) return '01'
  const requested = new URL(hash.slice(1), window.location.origin).searchParams.get('etape')
  return requested === '02' || requested === '03' || requested === '04' ? requested : '01'
}

function slugify(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function allClasses(state: NationalReferenceState) {
  return state.cycles.flatMap((cycle) => cycle.classes.map((schoolClass) => ({ ...schoolClass, cycleName: cycle.nom })))
}

function allSeries(state: NationalReferenceState) {
  return state.cycles.flatMap((cycle) => cycle.series.map((series) => ({ ...series, cycleName: cycle.nom })))
}

function buildCode(kind: NationalReferenceKind, values: FormValues, state: NationalReferenceState, editingId: number | null) {
  const systemId = String(values.systeme_educatif || '')
  const cycleId = String(values.cycle || '')
  const programId = String(values.programme || '')
  const classId = String(values.school_class || '')
  const seriesId = String(values.series || '')
  const version = String(values.version || '')
  let sourceName = String(values.nom || '')
  let maxLength = 80
  let existingCodes: string[] = []
  if (kind === 'cycles_reference') {
    maxLength = 60
    existingCodes = state.cycles.filter((item) => String(item.systeme_educatif_id || '') === systemId && item.id !== editingId).map((item) => item.code)
  } else if (kind === 'classes_reference') {
    maxLength = 80
    existingCodes = allClasses(state).filter((item) => String(item.cycle_id) === cycleId && item.id !== editingId).map((item) => item.code)
  } else if (kind === 'series_reference') {
    maxLength = 60
    existingCodes = allSeries(state).filter((item) => String(item.cycle_id) === cycleId && item.id !== editingId).map((item) => item.code)
  } else if (kind === 'programme') {
    existingCodes = state.official_programs.filter((item) => String(item.systeme_educatif_id) === systemId && item.version === version && item.id !== editingId).map((item) => item.code)
  } else if (kind === 'matieres_reference') {
    existingCodes = state.subjects.filter((item) => item.id !== editingId).map((item) => item.code)
  } else if (kind === 'curriculums') {
    const schoolClass = allClasses(state).find((item) => String(item.id) === classId)
    const series = allSeries(state).find((item) => String(item.id) === seriesId)
    sourceName = schoolClass ? `${schoolClass.code}-${series?.code || 'commun'}` : ''
    maxLength = 120
    existingCodes = state.curriculums.filter((item) => String(item.programme_id || '') === programId && String(item.school_class_id) === classId && String(item.series_id || '') === seriesId && item.id !== editingId).map((item) => item.code)
  }
  const base = (slugify(sourceName) || kind.replaceAll('_', '-')).slice(0, maxLength).replace(/-+$/g, '')
  const used = new Set(existingCodes.map((code) => code.toLowerCase()))
  let candidate = base
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    const ending = `-${suffix}`
    candidate = `${base.slice(0, maxLength - ending.length).replace(/-+$/g, '')}${ending}`
    suffix += 1
  }
  return candidate
}

function optionsFor(kind: NationalReferenceKind, field: string, values: FormValues, state: NationalReferenceState): SelectOption[] {
  const classes = allClasses(state)
  const series = allSeries(state)
  if (field === 'systeme_educatif') return state.systems.map((item) => ({ value: String(item.id), label: `${item.country_name} · ${item.nom}` }))
  if (field === 'cycle') return state.cycles.map((item) => ({ value: String(item.id), label: item.nom }))
  if (field === 'school_class') {
    let matching = classes
    if (kind === 'classes_series' && values.series) {
      const relatedCycleId = series.find((item) => String(item.id) === String(values.series))?.cycle_id
      if (relatedCycleId) matching = matching.filter((item) => item.cycle_id === relatedCycleId)
    }
    return matching.map((item) => ({ value: String(item.id), label: `${item.nom} · ${item.cycleName}` }))
  }
  if (field === 'series') {
    let matching = series
    if (kind === 'classes_series' && values.school_class) {
      const schoolClass = classes.find((item) => String(item.id) === String(values.school_class))
      if (schoolClass) matching = matching.filter((item) => item.cycle_id === schoolClass.cycle_id)
    } else if (kind === 'curriculums' && values.school_class) {
      const schoolClass = classes.find((item) => String(item.id) === String(values.school_class))
      if (schoolClass) matching = matching.filter((item) => item.cycle_id === schoolClass.cycle_id && (item.classes.some((linkedClass) => linkedClass.id === schoolClass.id) || String(item.id) === String(values.series || '')))
    }
    return matching.map((item) => ({ value: String(item.id), label: `${item.nom} · ${item.cycleName}` }))
  }
  if (field === 'programme') return state.official_programs.map((item) => ({ value: String(item.id), label: `${item.nom}${item.version ? ` · ${item.version}` : ''}` }))
  if (field === 'subject') return state.subjects.filter((item) => item.actif).map((item) => ({ value: String(item.id), label: item.nom }))
  if (field === 'curriculum') return state.curriculums.map((item) => ({ value: String(item.id), label: `${item.school_class_nom} · ${item.series_nom || 'Commun'} · ${item.programme_nom}` }))
  return []
}

function fieldsFor(kind: NationalReferenceKind, state: NationalReferenceState, values: FormValues): FieldConfig[] {
  const text = (name: string, label: string, required = false, help?: string): FieldConfig => ({ name, label, type: 'text', required, help })
  const number = (name: string, label: string, required = false): FieldConfig => ({ name, label, type: 'number', required })
  const area = (name: string, label: string): FieldConfig => ({ name, label, type: 'textarea' })
  const select = (name: string, label: string, required = true): FieldConfig => ({ name, label, type: 'select', required, options: optionsFor(kind, name, values, state) })
  const check = (name: string, label: string): FieldConfig => ({ name, label, type: 'checkbox' })
  switch (kind) {
    case 'cycles_reference': return [select('systeme_educatif', 'Système éducatif'), text('nom', 'Nom du cycle', true), text('code', 'Code généré', false, 'Proposé depuis le nom ; un suffixe est ajouté en cas de conflit.'), area('description', 'Description'), number('ordre', 'Ordre'), check('actif', 'Cycle actif')]
    case 'classes_reference': return [select('cycle', 'Cycle national'), text('nom', 'Nom de l’année scolaire', true), number('niveau', 'Numéro de l’année', true), text('code', 'Code généré', false, 'Proposé depuis le nom ; un suffixe est ajouté en cas de conflit.'), area('description', 'Description'), number('ordre', 'Ordre'), check('actif', 'Année active')]
    case 'series_reference': return [select('cycle', 'Cycle national'), text('nom', 'Nom de la série', true), text('code', 'Code généré', false, 'Proposé depuis le nom ; un suffixe est ajouté en cas de conflit.'), area('description', 'Description'), number('ordre', 'Ordre'), check('actif', 'Série active')]
    case 'classes_series': return [select('school_class', 'Année scolaire'), select('series', 'Série nationale')]
    case 'programme': return [select('systeme_educatif', 'Système éducatif'), text('nom', 'Nom du document officiel', true), text('code', 'Code généré', false, 'Proposé depuis le nom et la version ; un suffixe est ajouté en cas de conflit.'), area('description', 'Description'), text('version', 'Version'), number('annee_debut', 'Année de début'), number('annee_fin', 'Année de fin'), text('langue_principale', 'Langue principale'), number('ordre', 'Ordre'), { name: 'statut', label: 'Statut', type: 'select', options: [{ value: 'BROUILLON', label: 'Brouillon' }, { value: 'ACTIF', label: 'Actif' }, { value: 'ARCHIVE', label: 'Archivé' }] }, check('publie', 'Document publié')]
    case 'matieres_reference': return [text('nom', 'Nom de la matière', true), text('code', 'Code généré', false, 'Proposé depuis le nom ; un suffixe est ajouté en cas de conflit.'), area('description', 'Description'), check('actif', 'Matière active')]
    case 'series_matieres': return [select('series', 'Série nationale'), select('subject', 'Matière mutualisée'), check('obligatoire', 'Matière obligatoire'), number('ordre', 'Ordre')]
    case 'curriculums': return [select('programme', 'Document officiel'), select('school_class', 'Année scolaire'), select('series', 'Série (laisser vide pour un programme commun)', false), text('code', 'Code généré', false, 'Composé depuis l’année et la série.'), { name: 'statut', label: 'Statut', type: 'select', options: [{ value: 'BROUILLON', label: 'Brouillon' }, { value: 'REVISION', label: 'En relecture' }, { value: 'ACTIF', label: 'Actif' }, { value: 'ARCHIVE', label: 'Archivé' }] }, number('valide_depuis', 'Valide depuis'), number('valide_jusqua', 'Valide jusqu’à'), text('source_reference', 'Source du programme')]
    case 'curriculum_matieres': return [select('curriculum', 'Programme pédagogique'), select('subject', 'Matière mutualisée'), check('obligatoire', 'Matière obligatoire'), check('actif', 'Matière active'), number('ordre', 'Ordre')]
  }
}

function titleFor(kind: NationalReferenceKind) {
  const titles: Record<NationalReferenceKind, string> = { cycles_reference: 'cycle national', classes_reference: 'année scolaire', series_reference: 'série nationale', classes_series: 'association série / année', programme: 'document officiel', matieres_reference: 'matière mutualisée', series_matieres: 'matière de série', curriculums: 'programme pédagogique', curriculum_matieres: 'matière du programme' }
  return titles[kind]
}

function valuesFromClass(item: NationalClassOption): FormValues { return { cycle: String(item.cycle_id), nom: item.nom, niveau: String(item.niveau), code: item.code, description: item.description, ordre: String(item.ordre), actif: item.actif, code_auto: '0' } }
function valuesFromCycle(item: NationalCycle, systemId: number): FormValues { return { systeme_educatif: String(item.systeme_educatif_id || systemId), nom: item.nom, code: item.code, description: item.description, ordre: String(item.ordre), actif: item.actif, code_auto: '0' } }
function valuesFromSeries(item: NationalSeries): FormValues { return { cycle: String(item.cycle_id), nom: item.nom, code: item.code, description: item.description, ordre: String(item.ordre), actif: item.actif, code_auto: '0' } }
function valuesFromProgram(item: NationalReferenceState['official_programs'][number]): FormValues { return { systeme_educatif: String(item.systeme_educatif_id), nom: item.nom, code: item.code, description: item.description, ordre: String(item.ordre), publie: item.publie, version: item.version, annee_debut: item.annee_debut == null ? '' : String(item.annee_debut), annee_fin: item.annee_fin == null ? '' : String(item.annee_fin), langue_principale: item.langue_principale, statut: item.statut, code_auto: '0' } }
function valuesFromCurriculum(item: NationalCurriculum): FormValues { return { programme: String(item.programme_id || ''), school_class: String(item.school_class_id), series: String(item.series_id || ''), code: item.code, statut: item.statut, valide_depuis: item.valide_depuis == null ? '' : String(item.valide_depuis), valide_jusqua: item.valide_jusqua == null ? '' : String(item.valide_jusqua), source_reference: item.source_reference, code_auto: '0' } }

export function ReferenceNationalPage() {
  const showToast = useAppToast()
  const [state, setState] = useState<NationalReferenceState | null>(null)
  const [selectedSystemId, setSelectedSystemId] = useState<number | null>(null)
  const [step, setStep] = useState<NationalStep>('01')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<number | null>(null)
  const [statusDraft, setStatusDraft] = useState<Record<number, string>>({})
  const [bulkBusyId, setBulkBusyId] = useState<number | null>(null)

  useEffect(() => {
    const syncStep = () => setStep(stepFromHash())
    syncStep()
    window.addEventListener('hashchange', syncStep)
    return () => window.removeEventListener('hashchange', syncStep)
  }, [])

  useEffect(() => {
    let current = true
    setLoading(true); setError('')
    getNationalReferenceState(selectedSystemId)
      .then((result) => {
        if (!current) return
        setState(result)
        if (selectedSystemId === null && result.selected_system_id !== null) setSelectedSystemId(result.selected_system_id)
        setSelectedCurriculumId((selected) => result.curriculums.some((item) => item.id === selected) ? selected : result.curriculums[0]?.id || null)
      })
      .catch((reason: unknown) => { if (current) setError(reason instanceof Error ? reason.message : 'Impossible de charger le référentiel national.') })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [selectedSystemId, reloadKey])

  const classes = useMemo(() => state ? allClasses(state) : [], [state])
  const series = useMemo(() => state ? allSeries(state) : [], [state])
  const selectedCurriculum = state?.curriculums.find((item) => item.id === selectedCurriculumId) || null
  const currentSystem = state?.systems.find((item) => item.id === selectedSystemId) || null
  function reload() { setReloadKey((value) => value + 1) }

  function navigateToStep(nextStep: NationalStep) {
    setStep(nextStep)
    window.location.hash = `#/apprentissage/referentiel-national?etape=${nextStep}`
  }

  function openContributorsAndPremium() {
    navigateToStep('04')
  }

  function openEditor(kind: NationalReferenceKind, id: number | null, values: FormValues, lockedFields: string[] = []) {
    const defaults: FormValues = { code: '', nom: '', description: '', ordre: '1', actif: true, systeme_educatif: String(selectedSystemId || ''), code_auto: '1' }
    if (kind === 'classes_reference') defaults.niveau = '1'
    if (kind === 'programme') Object.assign(defaults, { version: '', annee_debut: '', annee_fin: '', langue_principale: 'fr', statut: 'BROUILLON', publie: false })
    if (kind === 'series_matieres') Object.assign(defaults, { obligatoire: true })
    if (kind === 'curriculums') Object.assign(defaults, { programme: '', school_class: '', series: '', statut: 'BROUILLON', valide_depuis: '', valide_jusqua: '', source_reference: '' })
    if (kind === 'curriculum_matieres') Object.assign(defaults, { curriculum: '', subject: '', obligatoire: true, actif: true })
    setEditor({ kind, id, values: { ...defaults, ...values }, lockedFields })
  }
  function startCreate(kind: NationalReferenceKind, values: FormValues = {}, lockedFields: string[] = []) { openEditor(kind, null, values, lockedFields) }

  async function save(values: NationalReferenceFormValues) {
    if (!editor) return
    const result = await saveNationalReferenceEntry(editor.kind, editor.id, values)
    setEditor(null); showToast(result.message); reload()
  }

  async function saveCurriculumStatus(curriculum: NationalCurriculum) {
    const status = statusDraft[curriculum.id] || curriculum.statut
    try {
      await saveNationalReferenceEntry('curriculums', curriculum.id, { ...valuesFromCurriculum(curriculum), statut: status })
      showToast('Statut du programme mis à jour.'); reload()
    } catch (reason) { showToast(reason instanceof Error ? reason.message : 'Le statut n’a pas pu être modifié.', 'error') }
  }

  async function createCurriculumsInBulk(programId: number) {
    setBulkBusyId(programId)
    try {
      const result = await postForm<{ created_count: number; subject_count: number }>(`/superadmin/apprentissage/programme/${programId}/bulk-create-curriculums/`, {}, { 'X-Requested-With': 'XMLHttpRequest' })
      showToast(`${result.created_count} programme(s) créé(s), ${result.subject_count} matière(s) associée(s).`); reload()
    } catch (reason) { showToast(reason instanceof Error ? reason.message : 'La création en masse a échoué.', 'error') }
    finally { setBulkBusyId(null) }
  }

  return <main className="national-reference-page">
    <header className="national-reference-heading">
      <div className="national-reference-heading-copy">
        <nav className="national-reference-crumbs" aria-label="Fil d’Ariane">
          <a href="#/apprentissage/referentiel">Référentiel</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Référentiel national</span>
        </nav>
        <h1>Référentiel national</h1>
        <p>Structure les cycles, les matières et les programmes pédagogiques à partir des données existantes.</p>
      </div>
      {state && <label className="national-system-select"><span>Système éducatif</span><select value={selectedSystemId || ''} onChange={(event) => setSelectedSystemId(event.target.value ? Number(event.target.value) : null)}><option value="">Choisir un système</option>{state.systems.map((item) => <option key={item.id} value={item.id}>{item.country_name} · {item.nom}</option>)}</select></label>}
    </header>
    <nav className="national-stepper" aria-label="Étapes du référentiel national">{STEP_ITEMS.map((item, index) => { const complete = Number(item.id) < Number(step); const active = item.id === step; return <button key={item.id} type="button" className={`national-step${active ? ' is-current' : ''}${complete ? ' is-complete' : ''}`} onClick={() => item.id === '04' ? openContributorsAndPremium() : navigateToStep(item.id as NationalStep)} aria-current={active ? 'step' : undefined}><span className="national-step-number">{complete ? '✓' : item.id}</span><span className="national-step-title">{item.title}</span>{index < STEP_ITEMS.length - 1 && <i aria-hidden="true" />}</button> })}</nav>
    {error ? <div className="national-error" role="alert">{error}</div> : loading && !state ? <div className="national-state-message">Chargement du référentiel…</div> : null}
    {!error && !loading && state && !currentSystem && <div className="national-empty-state"><strong>Aucun système éducatif n’est encore configuré.</strong><span>Crée d’abord un système dans la page Pays et systèmes éducatifs.</span><a className="national-button" href="#/apprentissage/referentiel">Ouvrir Pays et systèmes</a></div>}
    {state && currentSystem && <>
      <div className="national-context-bar">
        <span className="national-context-label">Système actif</span>
        <strong>{currentSystem.nom}</strong>
        <span className="national-context-country">{currentSystem.country_name}</span>
        <div className="national-context-counts" aria-label="Volumétrie du système">
          <span><b>{state.counts.cycles}</b> cycle{state.counts.cycles > 1 ? 's' : ''}</span>
          <span><b>{state.counts.classes}</b> année{state.counts.classes > 1 ? 's' : ''}</span>
          <span><b>{state.counts.series}</b> série{state.counts.series > 1 ? 's' : ''}</span>
          <span><b>{state.counts.curriculums}</b> programme{state.counts.curriculums > 1 ? 's' : ''}</span>
        </div>
      </div>
      {step === '01' && <StepOne cycles={state.cycles} classes={classes} series={series} onCreate={startCreate} onEdit={openEditor} />}
      {step === '02' && <StepTwo state={state} series={series} onCreate={startCreate} onEdit={openEditor} onBulk={createCurriculumsInBulk} bulkBusyId={bulkBusyId} />}
      {step === '03' && <StepThree state={state} selected={selectedCurriculum} selectedId={selectedCurriculumId} onSelect={setSelectedCurriculumId} statusDraft={statusDraft} onStatusChange={(id, value) => setStatusDraft((current) => ({ ...current, [id]: value }))} onStatusApply={saveCurriculumStatus} onCreate={startCreate} onEdit={openEditor} />}
      {step === '04' && <StepFour state={state} />}
      <footer className="national-step-navigation">{step !== '01' && <button type="button" className="national-button" onClick={() => navigateToStep(step === '04' ? '03' : step === '03' ? '02' : '01')}>← Étape précédente</button>}<span>{currentSystem.country_name} · {currentSystem.nom}</span>{step !== '04' && <button type="button" className="national-button is-primary" onClick={() => navigateToStep(step === '01' ? '02' : step === '02' ? '03' : '04')}>Continuer : {step === '01' ? 'Documents et matières' : step === '02' ? 'Programmes pédagogiques' : 'Contributeurs et Premium'} →</button>}</footer>
    </>}
    {editor && state && <ReferenceEditor editor={editor} state={state} onClose={() => setEditor(null)} onSave={save} />}
  </main>
}

const CARD_PAGE_SIZE = 8
const CURRICULUM_PAGE_SIZE = 10
const SUBJECT_PAGE_SIZE = 8

function StepOne({ cycles, classes, series, onCreate, onEdit }: { cycles: NationalCycle[]; classes: ReturnType<typeof allClasses>; series: ReturnType<typeof allSeries>; onCreate: (kind: NationalReferenceKind, values?: FormValues, lockedFields?: string[]) => void; onEdit: (kind: NationalReferenceKind, id: number, values: FormValues, lockedFields?: string[]) => void }) {
  return <section className="national-step-panel"><div className="national-panel-intro"><span className="national-panel-index">01</span><div><span className="eyebrow">ÉTAPE 01 SUR 04</span><h2>Années scolaires</h2><p>Créez chaque année une seule fois, puis reliez les séries aux années où elles sont proposées, généralement au lycée ou en formation professionnelle.</p></div></div>
    <div className="national-reference-grid">
      <section className="national-card"><CardHeading title="Cycles nationaux" count={cycles.length} onAdd={() => onCreate('cycles_reference')} /><p className="national-card-help">Les cycles regroupent les années scolaires et les séries du système.</p>{cycles.length === 0 ? <EmptyCard text="Aucun cycle national. Ajoutez le premier cycle." /> : <PagedList items={cycles} pageSize={CARD_PAGE_SIZE} label="Cycles nationaux" renderItem={(cycle) => <article className="national-item" key={cycle.id}><div className="national-item-title"><div><strong>{cycle.nom}</strong><small>{cycle.code} · {cycle.description || 'Cycle scolaire'}</small></div><StatusPill active={cycle.actif} /></div><div className="national-chip-list">{cycle.classes.map((item) => <span className="national-chip" key={item.id}>↳ {item.nom} · Année</span>)}{cycle.series.map((item) => <span className="national-chip" key={item.id}>↳ {item.nom} · Série</span>)}</div><div className="national-actions"><button type="button" onClick={() => onEdit('cycles_reference', cycle.id, valuesFromCycle(cycle, cycle.systeme_educatif_id || 0))}>Modifier</button><button type="button" onClick={() => onCreate('classes_reference', { cycle: String(cycle.id) }, ['cycle'])}>＋ Ajouter une classe</button><button type="button" onClick={() => onCreate('series_reference', { cycle: String(cycle.id) }, ['cycle'])}>＋ Ajouter une série</button></div></article>} />}</section>
      <section className="national-card"><CardHeading title="Années scolaires" count={classes.length} onAdd={() => onCreate('classes_reference')} /><p className="national-card-help">Créez une année une seule fois et reliez les séries qui la proposent.</p>{classes.length === 0 ? <EmptyCard text="Aucune année scolaire. Ajoutez-la depuis un cycle." /> : <PagedList items={classes} pageSize={CARD_PAGE_SIZE} label="Années scolaires" renderItem={(item) => <article className="national-item" key={item.id}><div className="national-item-title"><div><strong>{item.nom} — {item.cycleName}</strong><small>{item.cycleName} · année {item.niveau} · {item.code}</small></div><StatusPill active={item.actif} /></div><div className="national-chip-list">{item.series.map((serie) => <span className="national-chip" key={serie.id}>↳ {serie.nom} · Série proposée</span>)}</div><div className="national-actions"><button type="button" onClick={() => onEdit('classes_reference', item.id, valuesFromClass(item))}>Modifier</button><button type="button" onClick={() => onCreate('classes_series', { school_class: String(item.id) }, ['school_class'])}>＋ Associer une série</button></div></article>} />}</section>
      <section className="national-card"><CardHeading title="Séries nationales" count={series.length} onAdd={() => onCreate('series_reference')} /><p className="national-card-help">Reliez chaque série aux années scolaires concernées et aux matières qu’elle propose.</p>{series.length === 0 ? <EmptyCard text="Aucune série nationale. Ajoutez-la depuis un cycle." /> : <PagedList items={series} pageSize={CARD_PAGE_SIZE} label="Séries nationales" renderItem={(item) => <article className="national-item" key={item.id}><div className="national-item-title"><div><strong>{item.nom} — {item.cycleName}</strong><small>{item.cycleName} · {item.code}</small></div><StatusPill active={item.actif} /></div><div className="national-chip-list">{item.classes.map((schoolClass) => <span className="national-chip" key={schoolClass.id}>↳ {schoolClass.nom} · Année scolaire</span>)}</div><div className="national-actions"><button type="button" onClick={() => onEdit('series_reference', item.id, valuesFromSeries(item))}>Modifier</button><button type="button" onClick={() => onCreate('classes_series', { series: String(item.id) }, ['series'])}>＋ Associer une année</button><button type="button" onClick={() => onCreate('series_matieres', { series: String(item.id) }, ['series'])}>＋ Associer une matière</button></div></article>} />}</section>
    </div>
  </section>
}

function StepFour({ state }: { state: NationalReferenceState }) {
  return <section className="national-step-panel">
    <div className="national-panel-intro"><span className="national-panel-index">04</span><div><span className="eyebrow">ÉTAPE 04 SUR 04</span><h2>Contributeurs et Premium</h2><p>Consultez les profils enseignants, leurs rôles dans les programmes et les formules Premium configurées.</p></div></div>
    <div className="national-reference-grid">
      <section className="national-card"><header className="national-card-heading"><div><h3>Enseignants contributeurs</h3><small>{state.contributors.length} profil{state.contributors.length === 1 ? '' : 's'}</small></div></header><p className="national-card-help">Profils réutilisables pour attribuer des rôles de contribution.</p>
        {state.contributors.length === 0 ? <EmptyCard text="Aucun enseignant contributeur enregistré." /> : <PagedList items={state.contributors} pageSize={CARD_PAGE_SIZE} label="Enseignants contributeurs" renderItem={(item) => <article className="national-item national-item-compact" key={item.id}><div className="national-item-title"><div><strong>{item.name}</strong><small>{item.detail || `${item.contribution_count} contribution(s) liée(s)`}</small></div><StatusPill active={item.active} /></div><div className="national-chip-list"><span className="national-chip">{item.contribution_count} contribution(s) dans ce système</span></div></article>} />}
      </section>
      <section className="national-card"><header className="national-card-heading"><div><h3>Contributions aux programmes</h3><small>{state.contributions.length} attribution{state.contributions.length === 1 ? '' : 's'}</small></div></header><p className="national-card-help">Rôles attribués aux profils dans les programmes de ce système.</p>
        {state.contributions.length === 0 ? <EmptyCard text="Aucune contribution associée à ces programmes." /> : <PagedList items={state.contributions} pageSize={CARD_PAGE_SIZE} label="Contributions aux programmes" renderItem={(item) => <article className="national-item national-item-compact" key={item.id}><div className="national-item-title"><div><strong>{item.name}</strong><small>{item.curriculum} · {item.role}</small></div><StatusPill active={item.active} /></div></article>} />}
      </section>
      <section className="national-card"><header className="national-card-heading"><div><h3>Offres Premium</h3><small>{state.premium_offers.length} formule{state.premium_offers.length === 1 ? '' : 's'}</small></div></header><p className="national-card-help">Tarifs et durées disponibles dans l’application.</p>
        {state.premium_offers.length === 0 ? <EmptyCard text="Aucune formule Premium configurée." /> : <PagedList items={state.premium_offers} pageSize={CARD_PAGE_SIZE} label="Offres Premium" renderItem={(item) => <article className="national-item national-item-compact" key={item.id}><div className="national-item-title"><div><strong>{item.name}</strong><small>{item.price} {item.currency} · {item.duration}</small></div><StatusPill active={item.active && item.published} label={item.active && item.published ? 'Publié' : item.active ? 'Brouillon' : 'Désactivé'} /></div>{item.detail && <p className="national-item-description">{item.detail}</p>}</article>} />}
      </section>
    </div>
  </section>
}

function StepTwo({ state, series, onCreate, onEdit, onBulk, bulkBusyId }: { state: NationalReferenceState; series: ReturnType<typeof allSeries>; onCreate: (kind: NationalReferenceKind, values?: FormValues, lockedFields?: string[]) => void; onEdit: (kind: NationalReferenceKind, id: number, values: FormValues, lockedFields?: string[]) => void; onBulk: (programId: number) => void; bulkBusyId: number | null }) {
  return <section className="national-step-panel"><div className="national-panel-intro"><span className="national-panel-index">02</span><div><span className="eyebrow">ÉTAPE 02 SUR 04</span><h2>Documents officiels et matières</h2><p>Le document officiel sert de source. Les matières sont créées une fois et réutilisées dans plusieurs programmes.</p></div></div>
    <div className="national-reference-grid">
      <section className="national-card"><CardHeading title="Documents officiels" count={state.official_programs.length} onAdd={() => onCreate('programme', { systeme_educatif: String(state.selected_system_id || '') }, ['systeme_educatif'])} /><p className="national-card-help">Document national et version qui servent de source. Ce n’est pas le programme d’une classe.</p>{state.official_programs.length === 0 ? <EmptyCard text="Aucun document officiel. Ajoutez la référence nationale." /> : <PagedList items={state.official_programs} pageSize={CARD_PAGE_SIZE} label="Documents officiels" renderItem={(item) => <article className="national-item" key={item.id}><div className="national-item-title"><div><strong>{item.nom}</strong><small>{item.version ? `Version ${item.version}` : item.code} · {item.statut}</small></div><StatusPill active={item.statut === 'ACTIF' && item.publie} label={item.statut === 'ACTIF' && item.publie ? 'Actif' : item.statut === 'ARCHIVE' ? 'Archivé' : 'Brouillon'} /></div><div className="national-chip-list">{state.curriculums.filter((curriculum) => curriculum.programme_id === item.id).slice(0, 5).map((curriculum) => <span className="national-chip" key={curriculum.id}>↳ {curriculum.school_class_nom} · {curriculum.series_nom || 'Commun'} · Programme</span>)}</div><div className="national-actions"><button type="button" onClick={() => onEdit('programme', item.id, valuesFromProgram(item))}>Modifier</button><button type="button" disabled={bulkBusyId === item.id} onClick={() => onBulk(item.id)}>{bulkBusyId === item.id ? 'Création…' : '＋ Créer en masse (programmes + matières)'}</button></div></article>} />}</section>
      <section className="national-card"><CardHeading title="Matières mutualisées" count={state.subjects.length} onAdd={() => onCreate('matieres_reference')} /><p className="national-card-help">Créez chaque matière canonique une fois, puis réutilisez-la dans les séries et programmes concernés.</p>{state.subjects.length === 0 ? <EmptyCard text="Aucune matière mutualisée. Ajoutez une matière canonique." /> : <PagedList items={state.subjects} pageSize={CARD_PAGE_SIZE} label="Matières mutualisées" renderItem={(item) => <article className="national-item national-item-compact" key={item.id}><div className="national-item-title"><div><strong>{item.nom}</strong><small>{item.code} · {item.description || 'Matière canonique'}</small></div><StatusPill active={item.actif} /></div><div className="national-actions"><button type="button" onClick={() => onEdit('matieres_reference', item.id, { nom: item.nom, code: item.code, description: item.description, actif: item.actif, code_auto: '0' })}>Modifier</button></div></article>} />}</section>
      <section className="national-card"><CardHeading title="Matières par série" count={state.series_subjects.length} onAdd={() => onCreate('series_matieres')} /><p className="national-card-help">Indique quelles matières une série peut proposer. Le programme effectif se compose à l’étape suivante.</p>{state.series_subjects.length === 0 ? <EmptyCard text="Aucune matière associée aux séries." /> : <><PagedList items={state.series_subjects} pageSize={CARD_PAGE_SIZE} label="Matières par série" renderItem={(item) => <article className="national-item national-item-compact" key={item.id}><div className="national-item-title"><div><strong>{item.subject_nom} — {item.series_nom}</strong><small>{item.series_nom} · {item.cycle_nom}</small></div><StatusPill active={item.obligatoire} label={item.obligatoire ? 'Obligatoire' : 'Optionnelle'} /></div><div className="national-actions"><button type="button" onClick={() => onEdit('series_matieres', item.id, { series: String(item.series_id), subject: String(item.subject_id), obligatoire: item.obligatoire, ordre: String(item.ordre) })}>Modifier</button></div></article>} /><div className="national-actions national-actions-footer">{series.slice(0, 3).map((item) => <button type="button" key={item.id} onClick={() => onCreate('series_matieres', { series: String(item.id) }, ['series'])}>＋ {item.nom}</button>)}</div></>}</section>
    </div>
  </section>
}

function StepThree({ state, selected, selectedId, onSelect, statusDraft, onStatusChange, onStatusApply, onCreate, onEdit }: { state: NationalReferenceState; selected: NationalCurriculum | null; selectedId: number | null; onSelect: (id: number) => void; statusDraft: Record<number, string>; onStatusChange: (id: number, value: string) => void; onStatusApply: (curriculum: NationalCurriculum) => void; onCreate: (kind: NationalReferenceKind, values?: FormValues, lockedFields?: string[]) => void; onEdit: (kind: NationalReferenceKind, id: number, values: FormValues, lockedFields?: string[]) => void }) {
  return <section className="national-step-panel"><div className="national-panel-intro"><span className="national-panel-index">03</span><div><span className="eyebrow">ÉTAPE 03 SUR 04</span><h2>Programmes pédagogiques</h2><p>Créez le parcours réel de chaque année : un programme commun pour une année sans série, ou un programme par série.</p></div></div>
    <div className="national-curriculum-layout"><section className="national-card national-curriculum-list"><CardHeading title="Programmes par année et série" count={state.curriculums.length} onAdd={() => onCreate('curriculums')} /><p className="national-card-help">Une année sans spécialité a un programme commun. Une année avec plusieurs séries a un programme par série.</p>{state.curriculums.length === 0 ? <EmptyCard text="Aucun programme pédagogique. Ajoutez-en un ou créez-les en masse depuis un document officiel." /> : <PagedList items={state.curriculums} pageSize={CURRICULUM_PAGE_SIZE} label="Programmes pédagogiques" renderItem={(item) => <article className={`national-curriculum-row${selectedId === item.id ? ' is-selected' : ''}`} key={item.id}><button type="button" className="national-curriculum-select" onClick={() => onSelect(item.id)}><strong>{item.school_class_nom} · {item.series_nom || 'Commun'}</strong><span>{item.programme_nom}{item.programme_version ? ` (${item.programme_version})` : ''} · {item.subjects.filter((subject) => subject.actif).length} matière(s) active(s)</span></button><div className="national-curriculum-status"><StatusPill active={item.statut === 'ACTIF'} label={item.statut === 'ACTIF' ? 'Actif' : item.statut === 'ARCHIVE' ? 'Archivé' : item.statut === 'REVISION' ? 'En relecture' : 'Brouillon'} /><select aria-label={`Statut de ${item.school_class_nom} ${item.series_nom}`} value={statusDraft[item.id] || item.statut} onChange={(event) => onStatusChange(item.id, event.target.value)}><option value="BROUILLON">Brouillon</option><option value="REVISION">En relecture</option><option value="ACTIF">Actif</option><option value="ARCHIVE">Archivé</option></select><button type="button" onClick={() => onStatusApply(item)}>Appliquer</button><button type="button" onClick={() => onEdit('curriculums', item.id, valuesFromCurriculum(item))}>Modifier</button></div></article>} />}</section>
    <aside className="national-card national-curriculum-detail"><span className="eyebrow">PROGRAMME SÉLECTIONNÉ</span>{selected ? <><h3>{selected.school_class_nom} · {selected.series_nom || 'Commun'}</h3><p>{selected.programme_nom}{selected.programme_version ? ` · version ${selected.programme_version}` : ''}</p><div className="national-curriculum-meta"><StatusPill active={selected.statut === 'ACTIF'} label={selected.statut === 'ACTIF' ? 'Actif' : selected.statut === 'ARCHIVE' ? 'Archivé' : selected.statut === 'REVISION' ? 'En relecture' : 'Brouillon'} /><button type="button" onClick={() => onEdit('curriculums', selected.id, valuesFromCurriculum(selected))}>✎ Modifier</button></div><div className="national-subject-list-heading"><strong>Matières du programme</strong><span>{selected.subjects.filter((item) => item.actif).length} actives · {selected.subjects.length} au total</span></div><PagedList items={selected.subjects} pageSize={SUBJECT_PAGE_SIZE} label={`Matières de ${selected.school_class_nom}`} renderItem={(item) => <div className="national-subject-row" key={item.id}><strong>{item.subject_nom}</strong><StatusPill active={item.actif} label={item.actif ? 'Active' : 'Désactivée'} /><span>{item.obligatoire ? 'Obligatoire' : 'Optionnelle'}</span><button type="button" onClick={() => onEdit('curriculum_matieres', item.id, { curriculum: String(selected.id), subject: String(item.subject_id), obligatoire: item.obligatoire, actif: item.actif, ordre: String(item.ordre) })}>Modifier</button></div>} /><button className="national-add-subject" type="button" onClick={() => onCreate('curriculum_matieres', { curriculum: String(selected.id) }, ['curriculum'])}>＋ Ajouter une matière</button></> : <EmptyCard text="Sélectionnez un programme pour voir ses matières." />}</aside></div>
  </section>
}

function CardHeading({ title, count, onAdd }: { title: string; count: number; onAdd: () => void }) { return <header className="national-card-heading"><div><h3>{title}</h3><small>{count} élément{count > 1 ? 's' : ''}</small></div><button type="button" onClick={onAdd}>＋ Ajouter</button></header> }
function EmptyCard({ text }: { text: string }) { return <div className="national-empty-card">{text}</div> }
function StatusPill({ active, label }: { active: boolean; label?: string }) { return <span className={`national-status${active ? ' is-active' : ''}`}>{label || (active ? 'Actif' : 'Désactivé')}</span> }

function ReferenceEditor({ editor, state, onClose, onSave }: { editor: EditorState; state: NationalReferenceState; onClose: () => void; onSave: (values: NationalReferenceFormValues) => Promise<void> }) {
  const [values, setValues] = useState(editor.values)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fields = fieldsFor(editor.kind, state, values)
  const hasCode = fields.some((field) => field.name === 'code')
  function update(name: string, value: FormValue) {
    setValues((current) => {
      const next = { ...current, [name]: value }
      if (hasCode && (name === 'nom' || ['systeme_educatif', 'cycle', 'version', 'programme', 'school_class', 'series'].includes(name))) {
        next.code = buildCode(editor.kind, next, state, editor.id)
        next.code_auto = '1'
      }
      return next
    })
  }
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSaving(true); setError(''); try { await onSave(values) } catch (reason) { setError(reason instanceof Error ? reason.message : 'L’élément n’a pas pu être enregistré.') } finally { setSaving(false) } }
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) onClose() }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [onClose, saving])
  return <div className="national-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><section className="national-dialog" role="dialog" aria-modal="true" aria-labelledby="national-dialog-title"><header><div><span className="eyebrow">RÉFÉRENTIEL NATIONAL</span><h2 id="national-dialog-title">{editor.id ? 'Modifier' : 'Ajouter'} {titleFor(editor.kind)}</h2></div><button type="button" aria-label="Fermer" onClick={onClose}>×</button></header><form onSubmit={submit}><div className="national-form-grid">{fields.map((field) => { const value = values[field.name] ?? (field.type === 'checkbox' ? false : ''); const locked = editor.lockedFields.includes(field.name); if (field.type === 'checkbox') return <label className="national-checkbox" key={field.name}><input type="checkbox" checked={Boolean(value)} disabled={locked} onChange={(event) => update(field.name, event.target.checked)} /><span>{field.label}</span></label>; if (field.type === 'textarea') return <label className="is-wide" key={field.name}><span>{field.label}</span><textarea rows={3} value={String(value)} disabled={locked} onChange={(event) => update(field.name, event.target.value)} /></label>; if (field.type === 'select') return <label key={field.name}><span>{field.label}{field.required ? ' *' : ''}</span><select required={field.required} value={String(value)} disabled={locked} onChange={(event) => update(field.name, event.target.value)}><option value="">{field.required ? 'Choisir…' : 'Aucune'}</option>{(field.options || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>; return <label key={field.name}><span>{field.label}{field.required ? ' *' : ''}</span><input type={field.type} required={field.required} readOnly={field.name === 'code'} min={field.type === 'number' ? 1 : undefined} value={String(value)} disabled={locked} onChange={(event) => update(field.name, event.target.value)} />{field.help && <small>{field.help}</small>}</label> })}</div>{error && <div className="national-dialog-error" role="alert">{error}</div>}<footer><button type="button" className="national-button" onClick={onClose} disabled={saving}>Annuler</button><button type="submit" className="national-button is-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></footer></form></section></div>
}
