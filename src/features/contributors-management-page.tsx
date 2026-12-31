import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useAppToast } from '../app/providers'
import { transferFanga } from '../api/fanga.api'
import type { ContributorDetail, ContributorInvitation, ContributorList, ContributorRow, ContributorStatus } from '../api/contributors.api'
import {
  changeContributorStatus, confirmContributorPhone, createContributor, decideContributorPaymentChange,
  getContributor, getContributors, inviteContributor, requestContributorEmailChange,
  requestContributorIdentityDocuments, resetContributorCredentials, reviewContributorIdentity, updateContributor,
} from '../api/contributors.api'
import './contributors-management-page.css'

const STATUS_OPTIONS: Array<{ value: ContributorStatus; label: string }> = [
  { value: 'EN_ATTENTE', label: 'En attente' },
  { value: 'ACTIF', label: 'Actif' },
  { value: 'SUSPENDU', label: 'Suspendu' },
  { value: 'DESACTIVE', label: 'Désactivé' },
]

export function ContributorsManagementPage() {
  const toast = useAppToast()
  const [data, setData] = useState<ContributorList | null>(null)
  const [qInput, setQInput] = useState('')
  const [filters, setFilters] = useState({ q: '', statut: '', matiere: '', niveau: '', email_absent: false, page: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editor, setEditor] = useState<{ contributor?: ContributorRow } | null>(null)
  const [invitation, setInvitation] = useState<ContributorInvitation | null>(null)
  useEffect(() => {
    let active = true
    setLoading(true)
    getContributors(filters).then((result) => {
      if (active) setData(result)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Impossible de charger les contributeurs.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters, refresh])

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilters((previous) => ({ ...previous, q: qInput.trim(), page: 1 }))
  }

  function changeFilter(name: 'statut' | 'matiere' | 'niveau', value: string) {
    setFilters((previous) => ({ ...previous, [name]: value, page: 1 }))
  }

  async function openDetails(id: number) {
    setSelectedId(id)
  }

  function saved(sentInvitation?: ContributorInvitation) {
    setEditor(null)
    if (sentInvitation?.sent) setInvitation(sentInvitation)
    setRefresh((value) => value + 1)
    if (!sentInvitation?.sent) toast('Le contributeur a été enregistré.')
  }

  return <main className="contributors-workspace">
    <header className="contributors-hero">
      <div><span className="contributors-eyebrow">FANGA · GESTION DES CONTRIBUTIONS</span><h1>Contributeurs pédagogiques</h1><p>Identités Fanga, attributions de contenus et historique de responsabilité.</p></div>
      <button className="contributors-button is-primary" type="button" onClick={() => setEditor({})}>＋ Nouveau contributeur</button>
    </header>

    {invitation?.sent && <aside className="contributors-credential" role="status"><div><strong>Invitation envoyée</strong><p>Un lien à usage unique valable 24 heures a été envoyé à {invitation.email}.</p></div><button type="button" onClick={() => setInvitation(null)}>Masquer</button></aside>}

    <section className="contributors-panel">
      <form className="contributors-filters" onSubmit={applySearch}>
        <label className="contributors-search"><span>Rechercher</span><input value={qInput} onChange={(event) => setQInput(event.target.value)} placeholder="Nom, téléphone, e-mail…" /></label>
        <label><span>Statut</span><select value={filters.statut} onChange={(event) => changeFilter('statut', event.target.value)}><option value="">Tous les statuts</option>{STATUS_OPTIONS.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
        <label><span>Matière</span><select value={filters.matiere} onChange={(event) => changeFilter('matiere', event.target.value)}><option value="">Toutes les matières</option>{data?.subjects.map((item) => <option value={item.id} key={item.id}>{item.nom}</option>)}</select></label>
        <label><span>Niveau</span><select value={filters.niveau} onChange={(event) => changeFilter('niveau', event.target.value)}><option value="">Tous les niveaux</option>{data?.levels.map((item) => <option value={item.id} key={item.id}>{item.nom}</option>)}</select></label>
        <label className="contributors-filter-check"><input type="checkbox" checked={filters.email_absent} onChange={(event) => setFilters((previous) => ({ ...previous, email_absent: event.target.checked, page: 1 }))} />E-mail absent à vérifier</label>
        <button className="contributors-button is-secondary" type="submit">Rechercher</button>
      </form>
      {error && <div className="contributors-error" role="alert">{error}<button type="button" onClick={() => { setError(''); setRefresh((value) => value + 1) }}>Réessayer</button></div>}
      {loading && <p className="contributors-loading" role="status">Chargement des contributeurs…</p>}
      {!loading && !error && <>
        <div className="contributors-table-wrap"><table className="contributors-table"><thead><tr><th>Contributeur</th><th>Statut</th><th>Contenus attribués</th><th>Programmes</th><th>Actions</th></tr></thead><tbody>
          {data?.results.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{[item.telephone, item.email].filter(Boolean).join(' · ') || 'Contributeur Fanga'}</small></td><td><span className={`contributors-status status-${item.status.toLowerCase()}`}>{item.status_label}</span>{item.status_reason && <small>{item.status_reason}</small>}</td><td>{item.contents_count ?? 0}</td><td>{item.program_count ?? 0}</td><td className="contributors-row-actions"><button type="button" onClick={() => void openDetails(item.id)}>Fiche</button><button type="button" onClick={() => setEditor({ contributor: item })}>Modifier</button></td></tr>)}
        </tbody></table>{data?.results.length === 0 && <div className="contributors-empty">Aucun contributeur ne correspond aux filtres.</div>}</div>
        {data && data.page_count > 1 && <nav className="contributors-pagination" aria-label="Pagination"><button className="contributors-button is-secondary" type="button" disabled={!data.has_previous} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>← Précédent</button><span>Page {data.page} sur {data.page_count} · {data.count} contributeur(s)</span><button className="contributors-button is-secondary" type="button" disabled={!data.has_next} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Suivant →</button></nav>}
      </>}
    </section>
    {editor && <ContributorEditor contributor={editor.contributor} subjects={data?.subjects || []} levels={data?.levels || []} onClose={() => setEditor(null)} onSaved={saved} />}
    {selectedId !== null && <ContributorDetailDialog id={selectedId} onClose={() => setSelectedId(null)} onChanged={() => setRefresh((value) => value + 1)} onInvitation={setInvitation} />}
  </main>
}

function ContributorEditor({ contributor, subjects, levels, onClose, onSaved }: {
  contributor?: ContributorRow; subjects: ContributorList['subjects']; levels: ContributorList['levels'];
  onClose: () => void; onSaved: (invitation?: ContributorInvitation) => void
}) {
  const [step, setStep] = useState(1)
  const [firstName, setFirstName] = useState(contributor?.prenom || '')
  const [lastName, setLastName] = useState(contributor?.nom || '')
  const [name, setName] = useState(contributor?.name || '')
  const [bio, setBio] = useState(contributor?.bio || '')
  const [telephone, setTelephone] = useState(contributor?.telephone || '')
  const [email, setEmail] = useState(contributor?.email || '')
  const [paymentNumber, setPaymentNumber] = useState(contributor?.numero_paiement || '')
  const [paymentHolder, setPaymentHolder] = useState(contributor?.titulaire_mobile_money || '')
  const [subjectIds, setSubjectIds] = useState<number[]>(contributor?.matiere_ids || [])
  const [levelIds, setLevelIds] = useState<number[]>(contributor?.niveau_ids || [])
  const [issueInvitation, setIssueInvitation] = useState(!contributor)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [subjectQuery, setSubjectQuery] = useState('')

  const displayName = name.trim() || [firstName.trim(), lastName.trim()].filter(Boolean).join(' ') || (contributor ? contributor.name : 'Nouveau contributeur')
  const initials = [firstName, lastName].map((part) => part.trim().charAt(0)).filter(Boolean).join('').toUpperCase() || '·'
  const filteredSubjects = subjects.filter((item) => item.nom.toLowerCase().includes(subjectQuery.trim().toLowerCase()))
  const selectedSubjects = subjectIds.map((id) => subjects.find((item) => item.id === id)?.nom).filter((value): value is string => Boolean(value))
  const selectedLevels = levelIds.map((id) => levels.find((item) => item.id === id)?.nom).filter((value): value is string => Boolean(value))
  const emailChanged = Boolean(contributor && email.trim() && email.trim().toLowerCase() !== (contributor.email || '').toLowerCase())

  function toggleId(current: number[], id: number) {
    return current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
  }

  function nextStep() {
    setError('')
    if (step === 1 && (!firstName.trim() || !lastName.trim() || !name.trim() || !email.trim())) {
      setError('Renseignez le prénom, le nom, le nom affiché et l’e-mail pour continuer.')
      return
    }
    setStep((current) => Math.min(3, current + 1))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const values = {
        prenom: firstName.trim(), nom: lastName.trim(), nom_affiche: name.trim(),
        biographie: bio, telephone: telephone.trim(), email: contributor?.email || email.trim(),
        numero_paiement: paymentNumber.trim(), titulaire_mobile_money: paymentHolder.trim(),
        matiere_ids: subjectIds, niveau_ids: levelIds,
      }
      let result = contributor ? await updateContributor(contributor.id, values) : await createContributor(values)
      let sentInvitation: ContributorInvitation | undefined
      if (contributor && email.trim() && email.trim().toLowerCase() !== (contributor.email || '').toLowerCase()) {
        sentInvitation = await requestContributorEmailChange(contributor.id, email.trim())
      } else if (!contributor && issueInvitation) {
        sentInvitation = await inviteContributor(result.id)
      }
      onSaved(sentInvitation)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le contributeur ne peut pas être enregistré.')
    } finally { setBusy(false) }
  }

  return <div className="contributors-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section className="contributors-wizard" role="dialog" aria-modal="true" aria-labelledby="contributor-editor-title">
      <aside className="contributors-wizard-sidebar">
        <span className="contributors-wizard-brand">Fanga · Contribution</span>
        <h2>{contributor ? 'Modifier un contributeur' : 'Créer un contributeur'}</h2>
        <div className="contributors-wizard-steps">
          {[['Identité', 'Qui est-il ?'], ['Enseignement', 'Matières et niveaux'], ['Paiement et accès', 'Mobile Money, invitation']].map(([title, subtitle], index) => {
            const itemStep = index + 1
            return <button type="button" key={title} className={`contributors-wizard-step${step === itemStep ? ' is-current' : ''}${step > itemStep ? ' is-complete' : ''}`} onClick={() => step > itemStep && !busy && setStep(itemStep)} disabled={busy}>
              <span>{step > itemStep ? '✓' : itemStep}</span>
              <strong>{title}</strong>
              <small>{subtitle}</small>
            </button>
          })}
        </div>
        <div className="contributors-wizard-summary">
          <div className="contributors-wizard-summary-head">
            <span className="contributors-wizard-avatar">{initials}</span>
            <div><strong>{displayName}</strong><small>{contributor ? 'Modification du profil' : 'Nouveau profil Fanga'}</small></div>
          </div>
          <ul className="contributors-wizard-summary-list">
            <li><span>E-mail</span><b>{email.trim() || '—'}</b></li>
            <li><span>Matières</span><b>{selectedSubjects.length ? selectedSubjects.length : '—'}</b></li>
            <li><span>Niveaux</span><b>{selectedLevels.length ? selectedLevels.length : '—'}</b></li>
          </ul>
        </div>
      </aside>
      <div className="contributors-wizard-main">
        <button className="contributors-close" type="button" onClick={onClose} disabled={busy} aria-label="Fermer">×</button>
        <form className="contributors-editor-form" onSubmit={(event) => { event.preventDefault(); if (step < 3) nextStep(); else void submit(event) }}>
          {step === 1 && <div className="contributors-wizard-content">
            <span className="contributors-eyebrow">Étape 1 sur 3</span>
            <h3 id="contributor-editor-title">Identité</h3>
            <p className="contributors-wizard-lead">Ces informations identifient le contributeur sur Fanga.</p>
            <div className="contributors-form-grid">
              <label>Prénom<input required maxLength={100} placeholder="Ex. Aminata" value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
              <label>Nom<input required maxLength={120} placeholder="Ex. Coulibaly" value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
              <label className="is-wide">Nom affiché<input required maxLength={180} placeholder="Visible sur les contenus publiés" value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label>Téléphone<input type="tel" maxLength={32} placeholder="+223 00 00 00 00" value={telephone} onChange={(event) => setTelephone(event.target.value)} /></label>
              <label>E-mail<input required type="email" placeholder="nom@exemple.com" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            </div>
          </div>}

          {step === 2 && <div className="contributors-wizard-content">
            <span className="contributors-eyebrow">Étape 2 sur 3</span>
            <h3>Enseignement</h3>
            <p className="contributors-wizard-lead">Choisissez une ou plusieurs matières et niveaux.</p>

            <div className="contributors-panel-field">
              <div className="contributors-panel-field-head">
                <strong>Matières</strong>
                <span>{selectedSubjects.length} sélectionnée{selectedSubjects.length > 1 ? 's' : ''}</span>
              </div>
              <input className="contributors-subject-search" placeholder="Rechercher une matière…" value={subjectQuery} onChange={(event) => setSubjectQuery(event.target.value)} />
              {filteredSubjects.length > 0
                ? <div className="contributors-choice-list">{filteredSubjects.map((item) => <button type="button" className={subjectIds.includes(item.id) ? 'is-selected' : ''} key={item.id} onClick={() => setSubjectIds((current) => toggleId(current, item.id))}>{item.nom}</button>)}</div>
                : <p className="contributors-choice-empty">Aucune matière ne correspond à cette recherche.</p>}
            </div>

            <div className="contributors-panel-field">
              <div className="contributors-panel-field-head">
                <strong>Niveaux</strong>
                <span>{selectedLevels.length} sélectionné{selectedLevels.length > 1 ? 's' : ''}</span>
              </div>
              <div className="contributors-choice-list">{levels.map((item) => <button type="button" className={levelIds.includes(item.id) ? 'is-selected' : ''} key={item.id} onClick={() => setLevelIds((current) => toggleId(current, item.id))}>{item.nom}</button>)}</div>
            </div>

            <label className="contributors-wizard-field">Biographie (facultatif)<textarea rows={4} placeholder="Parcours, expérience d’enseignement…" value={bio} onChange={(event) => setBio(event.target.value)} /></label>
          </div>}

          {step === 3 && <div className="contributors-wizard-content">
            <span className="contributors-eyebrow">Étape 3 sur 3</span>
            <h3>Paiement et accès</h3>
            <p className="contributors-wizard-lead">Vérifiez le numéro avant d’enregistrer.</p>
            <div className="contributors-form-grid">
              <label>Numéro Mobile Money<input maxLength={80} placeholder="+223 00 00 00 00" value={paymentNumber} onChange={(event) => setPaymentNumber(event.target.value)} /></label>
              <label>Titulaire du compte<input maxLength={180} placeholder="Nom enregistré sur le compte" value={paymentHolder} onChange={(event) => setPaymentHolder(event.target.value)} /></label>
            </div>
            {!contributor && <label className="contributors-invitation">
              <input type="checkbox" checked={issueInvitation} onChange={(event) => setIssueInvitation(event.target.checked)} />
              <span>Envoyer l’invitation Fanga par e-mail<small>Un lien à usage unique valable 24 heures sera envoyé à l’adresse indiquée.</small></span>
            </label>}
            {emailChanged && <p className="contributors-wizard-lead">L’adresse e-mail sera modifiée après vérification : un lien sera envoyé à {email.trim()}.</p>}
            <div className="contributors-recap">
              <h4>Récapitulatif</h4>
              <dl>
                <dt>Nom affiché</dt><dd>{displayName}</dd>
                <dt>E-mail</dt><dd>{email.trim() || '—'}</dd>
                <dt>Téléphone</dt><dd>{telephone.trim() || '—'}</dd>
                <dt>Matières</dt><dd>{selectedSubjects.join(', ') || 'Aucune'}</dd>
                <dt>Niveaux</dt><dd>{selectedLevels.join(', ') || 'Aucun'}</dd>
              </dl>
            </div>
          </div>}

          {error && <p className="contributors-error" role="alert">{error}</p>}
          <footer className="contributors-wizard-footer">
            <button className="contributors-button is-secondary" type="button" onClick={step === 1 ? onClose : () => { setError(''); setStep((current) => current - 1) }} disabled={busy}>{step === 1 ? 'Annuler' : 'Retour'}</button>
            <span>Étape {step} sur 3</span>
            <div className="contributors-wizard-footer-actions">
              <button className="contributors-button is-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : step === 3 ? (contributor ? 'Enregistrer les modifications' : 'Créer le contributeur') : 'Suivant'}</button>
            </div>
          </footer>
        </form>
      </div>
    </section>
  </div>
}

function ContributorDetailDialog({ id, onClose, onChanged, onInvitation }: {
  id: number; onClose: () => void; onChanged: () => void; onInvitation: (invitation: ContributorInvitation) => void
}) {
  const toast = useAppToast()
  const [detail, setDetail] = useState<ContributorDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [nextStatus, setNextStatus] = useState<ContributorStatus>('ACTIF')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [transferPublication, setTransferPublication] = useState('')
  const [transferNext, setTransferNext] = useState('')
  const [transferReason, setTransferReason] = useState('')
  const [identityReason, setIdentityReason] = useState('')
  const [identityRequestReason, setIdentityRequestReason] = useState('')

  async function refreshDetail() {
    setLoading(true)
    try {
      const result = await getContributor(id)
      setDetail(result)
      setNextStatus(result.status)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'La fiche ne peut pas être chargée.')
    } finally { setLoading(false) }
  }
  useEffect(() => { void refreshDetail() }, [id])

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail || !window.confirm(`Confirmer le statut « ${STATUS_OPTIONS.find((item) => item.value === nextStatus)?.label} » ?`)) return
    setBusy(true)
    try {
      await changeContributorStatus(id, nextStatus, reason.trim())
      setReason('')
      await refreshDetail()
      onChanged()
      toast('Le statut du contributeur a été mis à jour.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Le statut ne peut pas être modifié.') }
    finally { setBusy(false) }
  }

  async function sendInvitation() {
    if (!detail?.email || !window.confirm('Envoyer un lien d’invitation à usage unique, valable 24 heures ?')) return
    setBusy(true)
    try { const result = await inviteContributor(id); onInvitation(result); toast('L’invitation a été envoyée par e-mail.') }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'L’invitation ne peut pas être envoyée.') }
    finally { setBusy(false) }
  }

  async function resetPassword() {
    if (!window.confirm('Envoyer un lien de réinitialisation valable 24 heures à l’adresse confirmée ?')) return
    setBusy(true)
    try { await resetContributorCredentials(id); toast('Le lien de réinitialisation a été envoyé.') }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'La réinitialisation ne peut pas être envoyée.') }
    finally { setBusy(false) }
  }

  async function reviewIdentity(result: 'VALIDE' | 'REJETE') {
    if (result === 'REJETE' && !identityReason.trim()) {
      setError('Le motif de rejet est obligatoire.')
      return
    }
    if (!window.confirm(result === 'VALIDE' ? 'Valider cette identité ?' : 'Rejeter cette identité ?')) return
    setBusy(true)
    try {
      await reviewContributorIdentity(id, result, identityReason.trim())
      setIdentityReason('')
      await refreshDetail()
      onChanged()
      toast('La décision d’identité est enregistrée.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'La vérification a échoué.') }
    finally { setBusy(false) }
  }

  async function requestIdentityDocuments() {
    if (!identityRequestReason.trim()) {
      setError('Précisez les justificatifs ou informations demandés.')
      return
    }
    if (!window.confirm('Demander des éléments complémentaires au contributeur ?')) return
    setBusy(true)
    try {
      await requestContributorIdentityDocuments(id, identityRequestReason.trim())
      setIdentityRequestReason('')
      await refreshDetail()
      onChanged()
      toast('La demande de justificatifs complémentaires est historisée.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'La demande complémentaire a échoué.') }
    finally { setBusy(false) }
  }

  async function confirmPhone() {
    if (!window.confirm('Confirmer manuellement ce numéro de téléphone ?')) return
    setBusy(true)
    try { await confirmContributorPhone(id); await refreshDetail(); onChanged(); toast('Le téléphone est confirmé.') }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Le téléphone ne peut pas être confirmé.') }
    finally { setBusy(false) }
  }

  async function reviewPaymentChange(requestId: number, decision: 'VALIDEE' | 'REFUSEE') {
    const reasonText = decision === 'REFUSEE' ? window.prompt('Motif du refus Mobile Money :') || '' : ''
    if (decision === 'REFUSEE' && !reasonText.trim()) return
    if (!window.confirm(decision === 'VALIDEE' ? 'Valider la demande avec le délai configuré ?' : 'Refuser cette demande ?')) return
    setBusy(true)
    try {
      const result = await decideContributorPaymentChange(id, requestId, decision, reasonText.trim())
      await refreshDetail()
      onChanged()
      toast(result.effective_at ? 'Le changement pourra prendre effet le ' + new Date(result.effective_at).toLocaleString('fr-FR') + '.' : 'Demande refusée.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'La décision Mobile Money a échoué.') }
    finally { setBusy(false) }
  }

  async function transfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const item = detail?.contents.find((content) => content.publication_id === Number(transferPublication))
    if (!item?.responsible_id || !transferNext || !transferReason.trim()) return
    setBusy(true)
    try {
      await transferFanga(item.publication_id, item.responsible_id, Number(transferNext), transferReason.trim())
      setTransferPublication(''); setTransferNext(''); setTransferReason('')
      await refreshDetail(); onChanged(); toast('La responsabilité a été transférée.')
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Le transfert a échoué.') }
    finally { setBusy(false) }
  }

  return <div className="contributors-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="contributors-dialog contributors-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="contributor-detail-title"><button className="contributors-close" type="button" onClick={onClose} aria-label="Fermer">×</button>
    {loading && <p className="contributors-loading">Chargement de la fiche…</p>}{error && <p className="contributors-error" role="alert">{error}</p>}
    {detail && <><span className="contributors-eyebrow">FICHE CONTRIBUTEUR</span><div className="contributors-detail-heading"><div><h2 id="contributor-detail-title">{detail.name}</h2><p>{[detail.telephone, detail.email].filter(Boolean).join(' · ') || 'Contributeur Fanga'}</p></div><span className={`contributors-status status-${detail.status.toLowerCase()}`}>{detail.status_label}</span></div>{detail.bio && <p className="contributors-biography">{detail.bio}</p>}
      <section className="contributors-detail-section"><h3>Statut et accès Fanga</h3><p>Motif actuel : {detail.status_reason || 'Aucun motif renseigné.'}</p><p>E-mail : {detail.email || 'Absent'} · {detail.email_confirme ? 'confirmé' : 'non confirmé'}</p><form className="contributors-status-form" onSubmit={(event) => void saveStatus(event)}><label>Nouveau statut<select value={nextStatus} onChange={(event) => setNextStatus(event.target.value as ContributorStatus)}>{STATUS_OPTIONS.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label><label>Motif<textarea required rows={2} value={reason} onChange={(event) => setReason(event.target.value)} /></label><button className="contributors-button is-secondary" type="submit" disabled={busy || nextStatus === detail.status}>Confirmer le changement</button><button className="contributors-button is-secondary" type="button" disabled={busy || !detail.email} onClick={() => void sendInvitation()}>Envoyer l’invitation par e-mail</button><button className="contributors-button is-secondary" type="button" disabled={busy || !detail.email_confirme} onClick={() => void resetPassword()}>Réinitialiser le mot de passe</button></form></section>
      <section className="contributors-detail-section"><h3>Contrat de contribution</h3><p>Dernière version acceptée : {detail.contrat_version || 'aucune'}{detail.contrat_accepte_le ? ' · ' + new Date(detail.contrat_accepte_le).toLocaleString('fr-FR') : ''}</p>{detail.contract_acceptances.length ? <ul className="contributors-history">{detail.contract_acceptances.map((item) => <li key={`${item.version}-${item.accepted_at}`}><strong>Version {item.version}</strong><span>{new Date(item.accepted_at).toLocaleString('fr-FR')}</span>{item.document_url && <a href={item.document_url} target="_blank" rel="noreferrer">Document présenté</a>}</li>)}</ul> : <p>Aucune acceptation historisée.</p>}</section>
      <section className="contributors-detail-section"><h3>Vérification de l’identité</h3><p>{detail.identite.type_piece || 'Pièce non envoyée'} · {detail.identite.numero_masque || 'Numéro absent'} · expiration {detail.identite.expire_le || 'inconnue'}</p><p>Résultat : {detail.identite.resultat === 'A_COMPLETER' ? 'Complément demandé' : detail.identite.resultat}{detail.identite.verificateur ? ' · vérifié par ' + detail.identite.verificateur : ''}{detail.identite.motif_rejet ? ' · ' + detail.identite.motif_rejet : ''}</p>{detail.identite.complement_demande && <p>Éléments demandés le {detail.identite.complement_demande_le ? new Date(detail.identite.complement_demande_le).toLocaleString('fr-FR') : '—'} : {detail.identite.complement_demande}</p>}<label>Motif de rejet<textarea rows={2} value={identityReason} onChange={(event) => setIdentityReason(event.target.value)} /></label><div className="contributors-row-actions"><button className="contributors-button is-secondary" type="button" disabled={busy || !detail.identite.numero_masque} onClick={() => void reviewIdentity('VALIDE')}>Valider l’identité</button><button className="contributors-button is-secondary" type="button" disabled={busy || !detail.identite.numero_masque} onClick={() => void reviewIdentity('REJETE')}>Rejeter l’identité</button></div><label>Justificatifs ou informations complémentaires demandés<textarea rows={2} value={identityRequestReason} onChange={(event) => setIdentityRequestReason(event.target.value)} placeholder="Indiquez les éléments à transmettre depuis l’application mobile." /></label><button className="contributors-button is-secondary" type="button" disabled={busy || !identityRequestReason.trim() || detail.identite.resultat === 'VALIDE'} onClick={() => void requestIdentityDocuments()}>Demander des justificatifs complémentaires</button></section>
      <section className="contributors-detail-section"><h3>Téléphone et Mobile Money</h3><p>Téléphone : {detail.telephone || 'Absent'} · {detail.telephone_confirme ? 'confirmé manuellement' : 'à confirmer manuellement'}</p>{detail.telephone && !detail.telephone_confirme && <button className="contributors-button is-secondary" type="button" disabled={busy} onClick={() => void confirmPhone()}>Confirmer ce téléphone</button>}<p>Coordonnées actuelles : {detail.numero_paiement ? '••••' + detail.numero_paiement.slice(-4) : 'non renseignées'} · {detail.titulaire_mobile_money || 'titulaire absent'}</p>{detail.mobile_money_requests.map((item) => <article className="contributors-history" key={item.id}><strong>Demande Mobile Money · {item.status}</strong><span>{item.numero_masque} · {item.titulaire} · re-authentifié le {new Date(item.reauthenticated_at).toLocaleString('fr-FR')}</span>{item.effective_at && <span>Prend effet le {new Date(item.effective_at).toLocaleString('fr-FR')}</span>}{item.status === 'EN_ATTENTE' && <div className="contributors-row-actions"><button className="contributors-button is-secondary" type="button" disabled={busy} onClick={() => void reviewPaymentChange(item.id, 'VALIDEE')}>Valider avec délai</button><button className="contributors-button is-secondary" type="button" disabled={busy} onClick={() => void reviewPaymentChange(item.id, 'REFUSEE')}>Refuser</button></div>}</article>)}</section>
      <section className="contributors-detail-section"><h3>Contenus attribués ({detail.contents.length})</h3>{detail.contents.length ? <><div className="contributors-content-list">{detail.contents.map((item) => <article key={`${item.publication_id}-${item.role}`}><div><strong>{item.title}</strong><small>{item.resource_type} · Version {item.version} · {item.role} · {item.part / 100}%</small></div><span>Responsable : {detail.active_contributors.find((entry) => entry.id === item.responsible_id)?.nom_affiche || 'Historique'}</span></article>)}</div><form className="contributors-transfer-form" onSubmit={(event) => void transfer(event)}><h4>Transférer une responsabilité</h4><select aria-label="Contenu à transférer" required value={transferPublication} onChange={(event) => setTransferPublication(event.target.value)}><option value="">Choisir un contenu</option>{detail.contents.filter((item) => item.responsible_id).map((item) => <option key={`${item.publication_id}-${item.role}`} value={item.publication_id}>{item.title} · v{item.version}</option>)}</select><select aria-label="Nouveau responsable" required value={transferNext} onChange={(event) => setTransferNext(event.target.value)}><option value="">Choisir un responsable actif</option>{detail.active_contributors.filter((entry) => entry.id !== detail.contents.find((item) => item.publication_id === Number(transferPublication))?.responsible_id).map((entry) => <option key={entry.id} value={entry.id}>{entry.nom_affiche}</option>)}</select><input required value={transferReason} onChange={(event) => setTransferReason(event.target.value)} placeholder="Motif du transfert" /><button className="contributors-button is-primary" disabled={busy}>Transférer</button></form></> : <p>Aucun contenu attribué.</p>}</section>
      <section className="contributors-detail-section"><h3>Historique des actions ({detail.actions.length})</h3>{detail.actions.length ? <ul className="contributors-history">{detail.actions.map((item) => <li key={item.id}><strong>{item.action.replaceAll('_', ' ')}</strong><span>{item.actor} · {new Date(item.created_at).toLocaleString('fr-FR')}</span>{item.old_status && <span>{item.old_status} → {item.new_status}</span>}{item.reason && <p>{item.reason}</p>}</li>)}</ul> : <p>Aucune action historisée.</p>}</section>
      <section className="contributors-detail-section"><h3>Transferts de responsabilité ({detail.transfers.length})</h3>{detail.transfers.length ? <ul className="contributors-history">{detail.transfers.map((item) => <li key={item.id}><strong>{item.previous} → {item.next}</strong><span>{item.actor} · {new Date(item.created_at).toLocaleString('fr-FR')}</span><p>{item.reason}</p></li>)}</ul> : <p>Aucun transfert enregistré.</p>}</section>
      <footer className="contributors-detail-footer"><span>La désactivation conserve l’identité, les attributions et les historiques Fanga.</span><button className="contributors-button is-secondary" type="button" onClick={onClose}>Fermer</button></footer>
    </>}
  </section></div>
}
