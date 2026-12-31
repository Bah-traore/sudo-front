import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import type { FangaSource } from '../api/fanga.api'
import { FangaSource as FangaSourceBadge } from './fanga-source'
import {
  getAdminFormSchema,
  saveAdminForm,
  deleteAdminItem,
  type AdminFormField,
  type AdminFormValue,
} from '../api/admin-form.api'

interface AdminModelFormDialogProps {
  url: string
  deleteUrl?: string
  onClose: () => void
  onSaved: (message: string) => void
  fangaSource?: FangaSource | null
}

function initialValue(field: AdminFormField): AdminFormValue {
  if (field.type === 'checkbox') return Boolean(field.value)
  if (field.type === 'multiselect') {
    return Array.isArray(field.value) ? field.value.map(String) : []
  }
  if (field.type === 'file') return null
  return field.value === null || field.value === undefined ? '' : String(field.value)
}

function currentFileName(field: AdminFormField) {
  if (!field.value || typeof field.value !== 'object' || Array.isArray(field.value)) return ''
  return 'name' in field.value && typeof field.value.name === 'string' ? field.value.name : ''
}

function fieldErrors(reason: unknown) {
  if (!(reason instanceof ApiError)) return {}
  const raw = reason.details?.errors
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [
    key,
    Array.isArray(value) ? value.map(String).join(' ') : String(value),
  ])) as Record<string, string>
}

export function AdminModelFormDialog({ url, deleteUrl, onClose, onSaved, fangaSource }: AdminModelFormDialogProps) {
  const [schema, setSchema] = useState<Awaited<ReturnType<typeof getAdminFormSchema>> | null>(null)
  const [values, setValues] = useState<Record<string, AdminFormValue>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [requestError, setRequestError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    getAdminFormSchema(url).then((result) => {
      if (!active) return
      setSchema(result)
      setValues(Object.fromEntries(result.fields.map((field) => [field.name, initialValue(field)])))
    }).catch((reason: unknown) => {
      if (active) setRequestError(reason instanceof Error ? reason.message : 'Le formulaire ne peut pas être chargé.')
    })
    return () => { active = false }
  }, [url])

  function update(name: string, value: AdminFormValue) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => {
      if (!(name in current)) return current
      const next = { ...current }
      delete next[name]
      return next
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!schema || saving) return
    setSaving(true)
    setRequestError('')
    setErrors({})
    try {
      const result = await saveAdminForm(url, schema.fields, values)
      onSaved(result.message || 'Modifications enregistrées.')
    } catch (reason) {
      setErrors(fieldErrors(reason))
      setRequestError(reason instanceof Error ? reason.message : 'Le formulaire n’a pas pu être enregistré.')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!schema?.id || !deleteUrl || saving) return
    if (!window.confirm(`Supprimer « ${schema.title} » ? Cette suppression peut aussi retirer ses éléments dépendants.`)) return
    setSaving(true)
    setRequestError('')
    try {
      const result = await deleteAdminItem(deleteUrl)
      onSaved(result.message || 'Élément supprimé.')
    } catch (reason) {
      setRequestError(reason instanceof Error ? reason.message : 'L’élément n’a pas pu être supprimé.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="admin-list-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="admin-list-dialog admin-model-form-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-model-form-title">
      <button className="admin-list-dialog-close" type="button" onClick={onClose} disabled={saving} aria-label="Fermer">×</button>
      <span className="admin-list-eyebrow">ADMINISTRATION REACT</span>
      <h2 id="admin-model-form-title">{schema?.title || 'Chargement du formulaire…'}</h2>
      {fangaSource !== undefined && <div className="admin-model-fanga-source"><span>Source Fanga</span><FangaSourceBadge source={fangaSource} /></div>}
      {requestError && <div className="admin-model-form-error" role="alert">{requestError}</div>}
      {!schema ? (!requestError && <div role="status">Chargement…</div>) : <form onSubmit={submit}>
        <div className="admin-model-form-fields">
          {schema.fields.map((field) => {
            const value = values[field.name]
            const error = errors[field.name]
            const id = `admin-model-field-${field.name}`
            if (field.type === 'checkbox') return <label className="admin-model-form-checkbox" key={field.name}>
              <input id={id} type="checkbox" checked={value === true} disabled={field.disabled || saving} onChange={(event) => update(field.name, event.target.checked)} />
              <span>{field.label}</span>
              {error && <small className="admin-model-form-field-error">{error}</small>}
            </label>
            const common = {
              id,
              required: field.required,
              disabled: field.disabled || saving,
              readOnly: field.read_only,
              placeholder: field.placeholder || undefined,
              maxLength: field.max_length || undefined,
              'aria-invalid': Boolean(error),
              'aria-describedby': error ? `${id}-error` : undefined,
            }
            return <label className="admin-model-form-field" key={field.name} htmlFor={id}>
              <span>{field.label}{field.required ? ' *' : ''}</span>
              {field.type === 'textarea' ? <textarea {...common} rows={4} value={String(value ?? '')} onChange={(event) => update(field.name, event.target.value)} />
                : field.type === 'select' || field.type === 'multiselect' ? <select {...common} multiple={field.type === 'multiselect'} value={field.type === 'multiselect' ? (Array.isArray(value) ? value.map(String) : []) : String(value ?? '')} onChange={(event) => update(field.name, field.type === 'multiselect' ? Array.from(event.target.selectedOptions, (option) => option.value) : event.target.value)}>
                  {field.type === 'select' && <option value="">Sélectionner…</option>}
                  {field.choices.map((choice) => <option key={String(choice.value)} value={String(choice.value)}>{choice.label}</option>)}
                </select>
                : field.type === 'file' ? <>
                  {currentFileName(field) && <small>Fichier actuel : {currentFileName(field)}</small>}
                  <input {...common} type="file" onChange={(event) => update(field.name, event.target.files?.[0] || null)} />
                </>
                : <input {...common} type={field.type} min={field.min_value === null ? undefined : String(field.min_value)} max={field.max_value === null ? undefined : String(field.max_value)} value={String(value ?? '')} onChange={(event) => update(field.name, event.target.value)} />}
              {field.help && <small>{field.help}</small>}
              {error && <small id={`${id}-error`} className="admin-model-form-field-error">{error}</small>}
            </label>
          })}
        </div>
        <footer className="admin-model-form-actions">
          {schema.id && deleteUrl && <button type="button" className="admin-list-button is-danger" onClick={() => void remove()} disabled={saving}>Supprimer</button>}
          <button type="button" className="admin-list-button is-secondary" onClick={onClose} disabled={saving}>Annuler</button>
          <button type="submit" className="admin-list-button is-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </footer>
      </form>}
    </section>
  </div>
}
