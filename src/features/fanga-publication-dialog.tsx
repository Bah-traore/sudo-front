import { useEffect, useState } from 'react'
import { getFangaInfo, publishFanga, transferFanga } from '../api/fanga.api'
import type { Attribution, FangaInfo, FangaType } from '../api/fanga.api'
import './fanga-publication-dialog.css'

type Row = { id: string; part: string }
const blank = (): Row => ({ id: '', part: '' })
const rowsFrom = (values: Attribution[]): Row[] => {
  const rows = values.filter((item) => item.role === 'AUTEUR')
    .map((item) => ({ id: String(item.contributeur), part: String(item.part / 100) }))
  return rows.length ? rows : [blank()]
}

function allocations(rows: Row[], original: Attribution[]): Attribution[] {
  const result = rows.filter((row) => row.id || row.part).map((row) => {
    const value = Number(row.part)
    if (!row.id || !Number.isFinite(value) || value <= 0 || value > 100 || Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) {
      throw new Error('Chaque auteur doit avoir une part valide avec au plus deux décimales.')
    }
    return { contributeur: Number(row.id), role: 'AUTEUR', part: Math.round(value * 100) }
  })
  if (result.reduce((sum, item) => sum + item.part, 0) !== 10000) throw new Error('Les parts doivent totaliser 100 %.')
  if (new Set(result.map((item) => item.contributeur)).size !== result.length) throw new Error('Un auteur figure plusieurs fois.')
  return [...result, ...original.filter((item) => item.role !== 'AUTEUR')]
}

function Authors({ title, rows, setRows, contributors }: {
  title: string; rows: Row[]; setRows: (rows: Row[]) => void; contributors: FangaInfo['contributeurs']
}) {
  function update(index: number, value: Partial<Row>) {
    setRows(rows.map((row, i) => i === index ? { ...row, ...value } : row))
  }
  return <fieldset className="fanga-authors"><legend>{title}</legend>
    {rows.map((row, index) => <div className="fanga-author-row" key={index}>
      <select aria-label="Auteur" value={row.id} onChange={(event) => update(index, { id: event.target.value })}>
        <option value="">Choisir un auteur</option>
        {row.id && !contributors.some((item) => String(item.id) === row.id) && <option value={row.id}>Contributeur historique #{row.id}</option>}
        {contributors.map((item) => <option key={item.id} value={item.id}>{item.nom_affiche}</option>)}
      </select>
      <input aria-label="Part en pourcentage" type="number" min="0.01" max="100" step="0.01" placeholder="%" value={row.part} onChange={(event) => update(index, { part: event.target.value })} />
      <button type="button" onClick={() => setRows(rows.length === 1 ? [blank()] : rows.filter((_, i) => i !== index))} aria-label="Retirer cet auteur">×</button>
    </div>)}
    <button type="button" onClick={() => setRows([...rows, blank()])}>Ajouter un auteur</button>
  </fieldset>
}

export function FangaPublicationDialog({ type, id, title, onClose, onPublished }: {
  type: FangaType; id: number; title: string; onClose: () => void; onPublished: (message: string) => void
}) {
  const [info, setInfo] = useState<FangaInfo | null>(null)
  const [rows, setRows] = useState<Row[]>([blank()])
  const [correction, setCorrection] = useState<Row[]>([blank()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const [transferTo, setTransferTo] = useState('')
  const [transferReason, setTransferReason] = useState('')
  const [correctionTransferTo, setCorrectionTransferTo] = useState('')
  const [correctionTransferReason, setCorrectionTransferReason] = useState('')
  useEffect(() => {
    let active = true
    getFangaInfo(type, id).then((data) => {
      if (!active) return
      setInfo(data)
      setRows(rowsFrom(data.attributions))
      if (data.correction) setCorrection(rowsFrom(data.correction))
      setTransferTo(data.responsable_actuel ? String(data.responsable_actuel) : '')
      setCorrectionTransferTo(data.correction_responsable_actuel ? String(data.correction_responsable_actuel) : '')
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Chargement impossible.') })
    return () => { active = false }
  }, [type, id])
  async function publish() {
    if (!info) return
    setError('')
    try {
      const authors = allocations(rows, info.attributions)
      const correctionAuthors = info.correction ? allocations(correction, info.correction) : undefined
      setBusy(true)
      const result = await publishFanga(type, id, authors, correctionAuthors)
      onPublished(result.message)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Publication impossible.')
    } finally { setBusy(false) }
  }
  async function transfer() {
    if (!info?.publication_id || !info.responsable_actuel || !transferTo || !transferReason.trim()) return
    setError('')
    setBusy(true)
    try {
      await transferFanga(info.publication_id, info.responsable_actuel, Number(transferTo), transferReason.trim())
      setSuccess('Transfert historisé.')
      setInfo({ ...info, responsable_actuel: Number(transferTo) })
      setTransferReason('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le transfert a échoué.')
    } finally { setBusy(false) }
  }
  async function transferCorrection() {
    if (!info?.correction_publication_id || !info.correction_responsable_actuel || !correctionTransferTo || !correctionTransferReason.trim()) return
    setError('')
    setBusy(true)
    try {
      await transferFanga(info.correction_publication_id, info.correction_responsable_actuel, Number(correctionTransferTo), correctionTransferReason.trim())
      setSuccess('Transfert de correction historisé.')
      setInfo({ ...info, correction_responsable_actuel: Number(correctionTransferTo) })
      setCorrectionTransferReason('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Le transfert a échoué.')
    } finally { setBusy(false) }
  }
  return <div className="fanga-overlay"><section className="fanga-dialog" role="dialog" aria-modal="true" aria-label="Publication Fanga">
    <button className="fanga-close" type="button" onClick={onClose} aria-label="Fermer">×</button>
    <h2>Publication · {title}</h2>
    <p>Les parts des auteurs doivent totaliser 100 %.</p>
    {!info && !error && <p>Chargement…</p>}
    {info && <><Authors title="Auteurs de la ressource" rows={rows} setRows={setRows} contributors={info.contributeurs} />
      {info.correction && <Authors title="Auteurs de la correction" rows={correction} setRows={setCorrection} contributors={info.contributeurs} />}</>}
    {info?.publication_id && info.responsable_actuel && <fieldset className="fanga-authors"><legend>Transfert de responsabilité</legend>
      <p>Les auteurs et leurs parts restent dans l’historique de la version.</p>
      <label>Responsable actuel
        <select value={String(info.responsable_actuel)} disabled>
          <option value={info.responsable_actuel}>{info.contributeurs.find((item) => item.id === info.responsable_actuel)?.nom_affiche || 'Contributeur historique'}</option>
        </select>
      </label>
      <label>Nouveau responsable
        <select value={transferTo} onChange={(event) => setTransferTo(event.target.value)}>
          <option value="">Choisir un contributeur actif</option>
          {info.contributeurs.filter((item) => item.id !== info.responsable_actuel).map((item) => <option value={item.id} key={item.id}>{item.nom_affiche}</option>)}
        </select>
      </label>
      <label>Motif
        <input value={transferReason} maxLength={1000} onChange={(event) => setTransferReason(event.target.value)} placeholder="Motif du transfert" />
      </label>
      <button type="button" disabled={!transferTo || Number(transferTo) === info.responsable_actuel || !transferReason.trim() || busy} onClick={() => void transfer()}>Enregistrer le transfert</button>
    </fieldset>}
    {info?.correction_publication_id && info.correction_responsable_actuel && <fieldset className="fanga-authors"><legend>Transfert du responsable de correction</legend>
      <label>Responsable actuel
        <select value={String(info.correction_responsable_actuel)} disabled>
          <option value={info.correction_responsable_actuel}>{info.contributeurs.find((item) => item.id === info.correction_responsable_actuel)?.nom_affiche || 'Contributeur historique'}</option>
        </select>
      </label>
      <label>Nouveau responsable
        <select value={correctionTransferTo} onChange={(event) => setCorrectionTransferTo(event.target.value)}>
          <option value="">Choisir un contributeur actif</option>
          {info.contributeurs.filter((item) => item.id !== info.correction_responsable_actuel).map((item) => <option value={item.id} key={item.id}>{item.nom_affiche}</option>)}
        </select>
      </label>
      <label>Motif
        <input value={correctionTransferReason} maxLength={1000} onChange={(event) => setCorrectionTransferReason(event.target.value)} placeholder="Motif du transfert" />
      </label>
      <button type="button" disabled={!correctionTransferTo || Number(correctionTransferTo) === info.correction_responsable_actuel || !correctionTransferReason.trim() || busy} onClick={() => void transferCorrection()}>Enregistrer le transfert</button>
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    {success && <p role="status">{success}</p>}
    <footer><button type="button" onClick={onClose}>Annuler</button><button type="button" disabled={!info || busy} onClick={() => void publish()}>{busy ? 'Publication…' : 'Publier'}</button></footer>
  </section></div>
}
