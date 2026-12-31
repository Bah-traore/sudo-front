import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  archiveFangaContract, getFangaContract, getFangaContracts,
  publishFangaContract, saveFangaContract,
} from '../api/fanga-contracts.api'
import type { FangaContract, FangaContractDetail } from '../api/fanga-contracts.api'
import './fanga-contracts-page.css'

export function FangaContractsPage() {
  const [contracts, setContracts] = useState<FangaContract[]>([])
  const [applicableId, setApplicableId] = useState<number | null>(null)
  const [detail, setDetail] = useState<FangaContractDetail | null>(null)
  const [editing, setEditing] = useState<FangaContract | null | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getFangaContracts().then((result) => {
      if (!active) return
      setContracts(result.results)
      setApplicableId(result.applicable_id)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Impossible de charger les contrats Fanga.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  async function openDetail(id: number) {
    setError('')
    try { setDetail(await getFangaContract(id)) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Impossible de charger cette version.') }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const file = data.get('document')
    setLoading(true)
    setError('')
    try {
      await saveFangaContract({
        id: editing?.id,
        version: String(data.get('version') || '').trim(),
        titre: String(data.get('titre') || '').trim(),
        contenu: String(data.get('contenu') || ''),
        renouvellement_obligatoire: data.get('renouvellement_obligatoire') === 'on',
        document: file instanceof File && file.size ? file : null,
      })
      setEditing(undefined)
      setRefresh((value) => value + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le brouillon n’a pas été enregistré.')
    } finally { setLoading(false) }
  }

  async function publish(contract: FangaContract) {
    if (!window.confirm(`Publier la version ${contract.version} ? Elle deviendra applicable et les versions publiées resteront immuables.`)) return
    setLoading(true)
    setError('')
    try {
      await publishFangaContract(contract.id)
      setDetail(null)
      setEditing(undefined)
      setRefresh((value) => value + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La publication a échoué.')
    } finally { setLoading(false) }
  }

  async function archive(contract: FangaContract) {
    if (!window.confirm(`Archiver la version ${contract.version} ?`)) return
    setLoading(true)
    setError('')
    try {
      await archiveFangaContract(contract.id)
      setDetail(null)
      setRefresh((value) => value + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'L’archivage a échoué.')
    } finally { setLoading(false) }
  }

  return <main className="fanga-contracts-page">
    <header className="fanga-contracts-hero"><div><span>FANGA · ADMINISTRATION</span><h1>Gestion des contrats Fanga</h1><p>Créez les brouillons, publiez les versions applicables et suivez les acceptations.</p></div><button type="button" onClick={() => { setDetail(null); setEditing(null) }}>＋ Nouveau contrat</button></header>
    <nav className="fanga-contracts-nav" aria-label="Administration Fanga"><a href="#/apprentissage/ressources/contributeurs">Contributeurs pédagogiques</a><a className="is-active" href="#/apprentissage/ressources/contrats-fanga">Gestion des contrats Fanga</a></nav>
    {error && <p className="fanga-contracts-error" role="alert">{error}<button type="button" onClick={() => setError('')}>Fermer</button></p>}
    {applicableId === null && !loading && <aside className="fanga-contracts-notice">Aucun contrat n’est publié. L’activation des nouveaux contributeurs reste indisponible jusqu’à publication d’une version.</aside>}
    {editing !== undefined && <ContractEditor contract={editing || undefined} busy={loading} onCancel={() => setEditing(undefined)} onSubmit={(event) => void saveDraft(event)} />}
    <section className="fanga-contracts-panel"><header className="fanga-contracts-panel-head"><div><h2>Versions</h2><p>{contracts.length} contrat(s) · {contracts.filter((item) => item.applicable).length} applicable(s)</p></div></header>
      {loading && <p className="fanga-contracts-muted">Chargement…</p>}
      {!loading && contracts.length === 0 && <p className="fanga-contracts-muted">Aucun contrat enregistré. Aucun document officiel n’a été créé automatiquement.</p>}
      <div className="fanga-contracts-list">{contracts.map((contract) => <article className={`fanga-contract-row${contract.applicable ? ' is-current' : ''}`} key={contract.id}>
        <div className="fanga-contract-row-main"><span className={`fanga-contract-state state-${contract.statut.toLowerCase()}`}>{contract.statut_label}{contract.applicable ? ' · Applicable' : ''}</span><h3>{contract.titre}</h3><p>Version {contract.version} · créé le {new Date(contract.cree_le).toLocaleDateString('fr-FR')}</p><small>{contract.acceptations} acceptation(s){contract.sans_acceptation !== null ? ` · ${contract.sans_acceptation} sans acceptation` : ''}</small></div>
        <div className="fanga-contract-row-actions"><button type="button" onClick={() => void openDetail(contract.id)}>Détails et acceptations</button>{contract.statut === 'BROUILLON' && <><button type="button" onClick={() => { setDetail(null); setEditing(contract) }}>Modifier</button><button type="button" className="is-primary" disabled={loading} onClick={() => void publish(contract)}>Publier</button></>}{contract.statut === 'PUBLIE' && <button type="button" className="is-danger" disabled={loading} onClick={() => void archive(contract)}>Archiver</button>}</div>
      </article>)}</div>
    </section>
    {detail && <ContractDetail contract={detail} onClose={() => setDetail(null)} />}
  </main>
}

function ContractEditor({ contract, busy, onCancel, onSubmit }: {
  contract?: FangaContract; busy: boolean; onCancel: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return <section className="fanga-contracts-panel fanga-contract-editor"><header><div><span>{contract ? 'BROUILLON' : 'NOUVELLE VERSION'}</span><h2>{contract ? 'Modifier le brouillon' : 'Créer un contrat'}</h2></div></header>
    <form onSubmit={onSubmit}><div className="fanga-contracts-form-grid"><label>Version<input required maxLength={40} name="version" defaultValue={contract?.version || ''} placeholder="ex. 2026-01" /></label><label>Titre<input required maxLength={200} name="titre" defaultValue={contract?.titre || ''} placeholder="Contrat de contribution Fanga" /></label></div>
      <label>Contenu du contrat<textarea name="contenu" rows={12} defaultValue={contract?.contenu || ''} placeholder="Collez le texte officiel du contrat, ou importez son PDF ci-dessous." /></label>
      {contract?.document_url && <p className="fanga-contract-document">Document actuel : <a href={contract.document_url} target="_blank" rel="noreferrer">Consulter le PDF</a></p>}
      <label>Document officiel (PDF, maximum 10 Mo)<input type="file" name="document" accept="application/pdf,.pdf" /></label>
      <label className="fanga-contract-renewal"><input type="checkbox" name="renouvellement_obligatoire" defaultChecked={contract?.renouvellement_obligatoire ?? true} />Exiger une nouvelle acceptation de cette version aux contributeurs existants</label>
      <footer><button type="button" onClick={onCancel} disabled={busy}>Annuler</button><button className="is-primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer le brouillon'}</button></footer>
    </form>
  </section>
}

function ContractDetail({ contract, onClose }: { contract: FangaContractDetail; onClose: () => void }) {
  return <div className="fanga-contracts-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="fanga-contracts-detail" role="dialog" aria-modal="true" aria-labelledby="fanga-contract-detail-title">
    <header><div><span>VERSION {contract.version} · {contract.statut_label}</span><h2 id="fanga-contract-detail-title">{contract.titre}</h2></div><button type="button" onClick={onClose} aria-label="Fermer">×</button></header>
    <div className="fanga-contract-detail-meta"><span>{contract.acceptations} acceptation(s)</span><span>{contract.sans_acceptation ?? 0} sans acceptation</span><span>Renouvellement : {contract.renouvellement_obligatoire ? 'obligatoire' : 'non obligatoire'}</span></div>
    {contract.document_url && <p><a href={contract.document_url} target="_blank" rel="noreferrer">Ouvrir le document officiel (PDF)</a></p>}
    {contract.contenu && <pre className="fanga-contract-preview">{contract.contenu}</pre>}
    {!contract.contenu && !contract.document_url && <p className="fanga-contracts-muted">Aucun contenu de document enregistré.</p>}
    <h3>Acceptation des contributeurs</h3>
    <div className="fanga-contract-acceptance-table-wrap"><table><thead><tr><th>Contributeur</th><th>Statut</th><th>Acceptation</th><th>Preuve</th></tr></thead><tbody>{contract.contributors.map((person) => <tr key={person.id}><td><strong>{person.name}</strong><small>{person.email || 'Sans e-mail'}</small></td><td>{person.status}</td><td>{person.accepted ? (person.accepted_at ? new Date(person.accepted_at).toLocaleString('fr-FR') : 'Oui') : 'À accepter'}</td><td>{person.proof_id || '—'}</td></tr>)}</tbody></table>{contract.contributors.length === 0 && <p className="fanga-contracts-muted">Aucun compte contributeur avec e-mail.</p>}</div>
    <footer><button type="button" onClick={onClose}>Fermer</button></footer>
  </section></div>
}
