import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Trash2, Upload } from 'lucide-react'
import katex from 'katex'
import type { PedagogicalBlockDefinition, PedagogicalFieldDefinition } from '../blockTypes'
import { initialPedagogicalBlockValues, validatePedagogicalBlockForm, type PedagogicalBlockFormValues } from '../blockForm'
import { inlineContent } from '../lib/editorDocument'

export interface PedagogicalResourceOption {
  id: string
  label: string
  src?: string
}

interface PedagogicalBlockFormProps {
  definition: PedagogicalBlockDefinition
  initialValues?: PedagogicalBlockFormValues
  resources?: PedagogicalResourceOption[]
  imageUpload?: (file: File, alt: string, onProgress: (percent: number) => void) => Promise<{ id: number; src: string; alt: string; title: string }>
  onSubmit: (values: PedagogicalBlockFormValues) => void
  onCancel: () => void
}

type TableValue = { headers: string[]; rows: string[][] }
type ListItem = { type: 'text' | 'formula'; value: string }
type Annotation = { label: string; description: string }
type ReferenceValue = { type: 'lesson' | 'block'; id: string; label?: string }

function asTable(value: unknown): TableValue {
  if (typeof value !== 'object' || value === null) return { headers: ['', ''], rows: [['', '']] }
  const candidate = value as Partial<TableValue>
  const headers = Array.isArray(candidate.headers) ? candidate.headers.map(String) : ['', '']
  const rows = Array.isArray(candidate.rows) ? candidate.rows.map((row) => Array.isArray(row) ? row.map(String) : []) : [['', '']]
  const width = Math.max(headers.length, 1)
  return { headers: headers.length ? headers : [''], rows: (rows.length ? rows : [Array(width).fill('')]).map((row) => Array.from({ length: width }, (_, index) => row[index] || '')) }
}

function asItems(value: unknown): ListItem[] {
  if (!Array.isArray(value)) return [{ type: 'text', value: '' }]
  return value.map((item) => typeof item === 'object' && item !== null
    ? { type: (item as ListItem).type === 'formula' ? 'formula' : 'text', value: String((item as ListItem).value || '') }
    : { type: 'text', value: String(item ?? '') })
}

function asAnnotations(value: unknown): Annotation[] {
  if (!Array.isArray(value)) return [{ label: '', description: '' }]
  return value.map((item) => typeof item === 'object' && item !== null
    ? { label: String((item as Annotation).label || ''), description: String((item as Annotation).description || '') }
    : { label: '', description: '' })
}

function asReference(value: unknown): ReferenceValue {
  if (typeof value !== 'object' || value === null) return { type: 'lesson', id: '', label: '' }
  const reference = value as Partial<ReferenceValue>
  return { type: reference.type === 'block' ? 'block' : 'lesson', id: String(reference.id || ''), label: String(reference.label || '') }
}

function optionalLabel(field: PedagogicalFieldDefinition) {
  const label = field.label.replace(/\s*\(facultatif\)\s*$/i, '')
  return field.optional ? `${label} (facultatif)` : `${label} *`
}

export function PedagogicalBlockForm({ definition, initialValues, resources = [], imageUpload, onSubmit, onCancel }: PedagogicalBlockFormProps) {
  const [values, setValues] = useState(() => initialPedagogicalBlockValues(definition, initialValues))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadError, setUploadError] = useState('')
  const Icon = definition.icon

  function setField(name: string, value: unknown) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: '' }))
  }

  async function uploadResource(file: File, fieldName: string) {
    if (!imageUpload) return
    setUploadError('')
    setUploadStatus('Import de l’image dans les ressources GEST…')
    try {
      const uploaded = await imageUpload(file, file.name.replace(/\.[^.]+$/, ''), (percent) => setUploadStatus(`Import en cours : ${percent} %`))
      setField(fieldName, uploaded.id)
      setUploadStatus(`Image importée : ${uploaded.title || file.name}`)
    } catch (reason) {
      setUploadStatus('')
      setUploadError(reason instanceof Error ? reason.message : 'L’import de l’image a échoué.')
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validatePedagogicalBlockForm(definition, values)
    setErrors(result.errors)
    if (result.success && result.data) onSubmit(result.data)
  }

  return (
    <div className="gest-editor-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <section className="gest-editor-formula-dialog gest-editor-block-form" role="dialog" aria-modal="true" aria-labelledby="gest-block-form-title">
        <div className="gest-editor-dialog-heading">
          <div><span className="gest-editor-eyebrow">BLOC PÉDAGOGIQUE</span><h2 id="gest-block-form-title"><Icon size={22} aria-hidden="true" /> {definition.label}</h2></div>
          <button className="gest-editor-close" type="button" onClick={onCancel} aria-label="Fermer">×</button>
        </div>
        <form onSubmit={submit} noValidate>
          <p className="gest-block-form-help">Renseigne les informations du bloc. Les champs marqués d’une étoile sont obligatoires.</p>
          {definition.fields.map((field) => {
            const value = values[field.name]
            const id = `pedagogical-field-${field.name}`
            const describedBy = [errors[field.name] ? `${id}-error` : '', field.input === 'richText' ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined
            return (
              <div className="gest-editor-block-field" key={field.name}>
                <label htmlFor={id}>{optionalLabel(field)}</label>
                {field.input === 'resource' ? (
                  <div className="gest-block-resource-control">
                    <select id={id} value={value === undefined || value === null ? '' : String(value)} aria-invalid={Boolean(errors[field.name])} aria-describedby={describedBy} onChange={(event) => setField(field.name, event.target.value)}>
                      <option value="">Choisir une image ou une ressource…</option>
                      {value !== undefined && value !== null && !resources.some((resource) => resource.id === String(value)) && <option value={String(value)}>Ressource déjà liée ({String(value)})</option>}
                      {resources.map((resource) => <option key={resource.id} value={resource.id}>{resource.label}</option>)}
                    </select>
                    {imageUpload && <label className="gest-block-upload-button"><Upload size={15} aria-hidden="true" /> Importer une image<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadResource(file, field.name); event.currentTarget.value = '' }} /></label>}
                    {!imageUpload && <small className="gest-block-field-hint">Pour ajouter une nouvelle image, ouvre ce bloc depuis une leçon et importe-la dans les ressources GEST.</small>}
                    {uploadStatus && <small className="gest-block-field-status" role="status">{uploadStatus}</small>}
                    {uploadError && <small className="gest-block-field-error" role="alert">{uploadError}</small>}
                  </div>
                ) : field.input === 'table' ? (
                  <TableField id={id} value={value} invalid={Boolean(errors[field.name])} onChange={(next) => setField(field.name, next)} />
                ) : field.input === 'items' ? (
                  <ItemsField id={id} value={value} onChange={(next) => setField(field.name, next)} />
                ) : field.input === 'annotations' ? (
                  <AnnotationsField id={id} value={value} onChange={(next) => setField(field.name, next)} />
                ) : field.input === 'reference' ? (
                  <ReferenceField id={id} value={value} onChange={(next) => setField(field.name, next)} />
                ) : field.input === 'richText' ? (
                  <RichTextField id={id} value={String(value ?? '')} invalid={Boolean(errors[field.name])} hintId={`${id}-hint`} onChange={(event) => setField(field.name, event.target.value)} />
                ) : (
                  <input id={id} type="text" value={String(value ?? '')} aria-invalid={Boolean(errors[field.name])} aria-describedby={describedBy} placeholder={`Saisir : ${field.label.replace(/\s*\(facultatif\)\s*$/i, '').toLowerCase()}`} onChange={(event) => setField(field.name, event.target.value)} />
                )}
                {errors[field.name] && <small id={`${id}-error`} className="gest-block-field-error" role="alert">{errors[field.name]}</small>}
              </div>
            )
          })}
          {errors._form && <p className="gest-editor-formula-error" role="alert">{errors._form}</p>}
          <div className="gest-editor-dialog-actions">
            <button className="gest-editor-tool" type="button" onClick={onCancel}>Annuler</button>
            <button className="gest-editor-primary" type="submit">Enregistrer le bloc</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function TableField({ id, value, invalid, onChange }: { id: string; value: unknown; invalid: boolean; onChange: (value: TableValue) => void }) {
  const table = asTable(value)
  function updateHeader(index: number, text: string) {
    const headers = [...table.headers]; headers[index] = text
    onChange({ headers, rows: table.rows })
  }
  function updateCell(rowIndex: number, columnIndex: number, text: string) {
    const rows = table.rows.map((row) => [...row]); rows[rowIndex][columnIndex] = text
    onChange({ headers: table.headers, rows })
  }
  function addColumn() { onChange({ headers: [...table.headers, `Colonne ${table.headers.length + 1}`], rows: table.rows.map((row) => [...row, '']) }) }
  function removeColumn(index: number) {
    if (table.headers.length <= 1) return
    onChange({ headers: table.headers.filter((_, column) => column !== index), rows: table.rows.map((row) => row.filter((_, column) => column !== index)) })
  }
  return (
    <div className="gest-block-table-builder" aria-invalid={invalid}>
      <p className="gest-block-field-hint">Construis le tableau directement. Tu peux écrire une formule LaTeX entre $…$ dans une cellule.</p>
      <div className="gest-block-table-scroll"><table><thead><tr>{table.headers.map((header, column) => <th key={`${id}-h-${column}`}><label className="gest-block-sr-only" htmlFor={`${id}-header-${column}`}>Titre de la colonne {column + 1}</label><input id={`${id}-header-${column}`} value={header} placeholder={`Colonne ${column + 1}`} onChange={(event) => updateHeader(column, event.target.value)} /><button type="button" aria-label={`Supprimer la colonne ${column + 1}`} disabled={table.headers.length <= 1} onClick={() => removeColumn(column)}><Trash2 size={14} /></button></th>)}</tr></thead><tbody>{table.rows.map((row, rowIndex) => <tr key={`${id}-r-${rowIndex}`}>{table.headers.map((_, column) => <td key={`${id}-r-${rowIndex}-c-${column}`}><label className="gest-block-sr-only" htmlFor={`${id}-cell-${rowIndex}-${column}`}>Ligne {rowIndex + 1}, colonne {column + 1}</label><textarea id={`${id}-cell-${rowIndex}-${column}`} rows={2} value={row[column] || ''} placeholder="Saisir le contenu" onChange={(event) => updateCell(rowIndex, column, event.target.value)} /></td>)}</tr>)}</tbody></table></div>
      <div className="gest-block-builder-actions"><button type="button" onClick={addColumn}><Plus size={14} /> Ajouter une colonne</button><button type="button" onClick={() => onChange({ headers: table.headers, rows: [...table.rows, Array(table.headers.length).fill('')] })}><Plus size={14} /> Ajouter une ligne</button><button type="button" disabled={table.rows.length <= 1} onClick={() => onChange({ headers: table.headers, rows: table.rows.slice(0, -1) })}><Trash2 size={14} /> Retirer la dernière ligne</button></div>
    </div>
  )
}

function ItemsField({ id, value, onChange }: { id: string; value: unknown; onChange: (value: ListItem[]) => void }) {
  const items = asItems(value)
  return <div className="gest-block-list-builder">{items.map((item, index) => <div className="gest-block-list-item" key={`${id}-${index}`}><label className="gest-block-sr-only" htmlFor={`${id}-type-${index}`}>Type de l’élément {index + 1}</label><select id={`${id}-type-${index}`} value={item.type} onChange={(event) => onChange(items.map((current, itemIndex) => itemIndex === index ? { ...current, type: event.target.value === 'formula' ? 'formula' : 'text' } : current))}><option value="text">Texte</option><option value="formula">Formule LaTeX</option></select><label className="gest-block-sr-only" htmlFor={`${id}-value-${index}`}>{item.type === 'formula' ? 'Formule' : 'Texte'} de l’élément {index + 1}</label><textarea id={`${id}-value-${index}`} rows={2} placeholder={item.type === 'formula' ? String.raw`Ex. rac{a}{b}` : 'Écris un point à retenir…'} value={item.value} onChange={(event) => onChange(items.map((current, itemIndex) => itemIndex === index ? { ...current, value: event.target.value } : current))} /><button type="button" aria-label={`Supprimer l’élément ${index + 1}`} disabled={items.length <= 1} onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></button></div>)}<button className="gest-block-add-row" type="button" onClick={() => onChange([...items, { type: 'text', value: '' }])}><Plus size={15} /> Ajouter un élément</button></div>
}

function AnnotationsField({ id, value, onChange }: { id: string; value: unknown; onChange: (value: Annotation[]) => void }) {
  const annotations = asAnnotations(value)
  return <div className="gest-block-list-builder">{annotations.map((annotation, index) => <fieldset className="gest-block-annotation" key={`${id}-${index}`}><legend>Repère {index + 1}</legend><label htmlFor={`${id}-label-${index}`}>Nom du repère *</label><input id={`${id}-label-${index}`} value={annotation.label} placeholder="Ex. Noyau de la cellule" onChange={(event) => onChange(annotations.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} /><label htmlFor={`${id}-description-${index}`}>Explication (facultatif)</label><textarea id={`${id}-description-${index}`} rows={2} value={annotation.description} placeholder="Explique ce que montre ce repère" onChange={(event) => onChange(annotations.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} /><button type="button" disabled={annotations.length <= 1} onClick={() => onChange(annotations.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /> Supprimer ce repère</button></fieldset>)}<button className="gest-block-add-row" type="button" onClick={() => onChange([...annotations, { label: '', description: '' }])}><Plus size={15} /> Ajouter un repère</button></div>
}

function ReferenceField({ id, value, onChange }: { id: string; value: unknown; onChange: (value: ReferenceValue) => void }) {
  const reference = asReference(value)
  return <div className="gest-block-reference"><div className="gest-block-reference-row"><label htmlFor={`${id}-type`}>Ce rappel renvoie vers</label><select id={`${id}-type`} value={reference.type} onChange={(event) => onChange({ ...reference, type: event.target.value === 'block' ? 'block' : 'lesson' })}><option value="lesson">Une leçon</option><option value="block">Un bloc</option></select></div><label htmlFor={`${id}-id`}>Choisir la leçon ou le bloc</label><input id={`${id}-id`} value={reference.id} placeholder="Coller le lien ou l’identifiant" onChange={(event) => onChange({ ...reference, id: event.target.value })} /><label htmlFor={`${id}-label`}>Nom à afficher (facultatif)</label><input id={`${id}-label`} value={reference.label || ''} placeholder="Ex. Définition des nombres complexes" onChange={(event) => onChange({ ...reference, label: event.target.value })} /><small className="gest-block-field-hint">La recherche dans le catalogue sera raccordée quand une API de référence sera disponible.</small></div>
}

function RichTextField({ id, value, invalid, hintId, onChange }: { id: string; value: string; invalid: boolean; hintId: string; onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void }) {
  const previewHtml = useMemo(() => {
    if (!value.trim()) return ''
    try {
      const nodes = inlineContent(value)
      let html = ''
      for (const node of nodes) {
        if (node.type === 'text') {
          let textHtml = node.text || ''
          // Apply marks like bold
          if (node.marks) {
            for (const mark of node.marks) {
              if (mark.type === 'bold') {
                textHtml = `<strong>${textHtml}</strong>`
              }
            }
          }
          html += textHtml
        } else if (node.type === 'inlineMath' && node.attrs?.latex) {
          html += katex.renderToString(node.attrs.latex, {
            displayMode: false,
            throwOnError: false,
            strict: 'ignore',
            macros: {
              "\\boxed": "\\boxed",
            },
          })
        }
      }
      return html
    } catch {
      return ''
    }
  }, [value])

  return (
    <>
      <textarea id={id} rows={4} value={value} aria-invalid={invalid} aria-describedby={hintId} placeholder="Écris le contenu ici… Les formules LaTeX entre $…$ sont acceptées." onChange={onChange} />
      {previewHtml && (
        <div className="gest-block-rich-text-preview" aria-label="Aperçu du contenu">
          <span dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </div>
      )}
      <small id={hintId} className="gest-block-field-hint">Tu peux saisir du texte et des formules LaTeX entre $…$.</small>
    </>
  )
}
