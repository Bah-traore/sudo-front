import { getJSON, postForm, postMultipart } from './client'

export type AdminFormValue = string | boolean | string[] | File | null
export type AdminFormFieldType = 'text' | 'textarea' | 'number' | 'date' | 'datetime-local' | 'email' | 'url' | 'checkbox' | 'file' | 'select' | 'multiselect'

export interface AdminFormField {
  name: string
  label: string
  type: AdminFormFieldType
  required: boolean
  disabled: boolean
  read_only: boolean
  help: string
  placeholder: string
  max_length: number | null
  min_value: string | number | null
  max_value: string | number | null
  value: AdminFormValue | { name: string }
  choices: Array<{ value: string | number; label: string }>
}

export interface AdminFormSchema {
  success: boolean
  kind: string
  id: number | null
  title: string
  fields: AdminFormField[]
}

export interface AdminFormSaveResult {
  success: boolean
  id: number
  title: string
  message: string
}

function withFormat(url: string) {
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}format=json`
}

export function getAdminFormSchema(url: string) {
  return getJSON<AdminFormSchema>(withFormat(url))
}

export function saveAdminForm(url: string, fields: AdminFormField[], values: Record<string, AdminFormValue>) {
  const payload = new FormData()
  fields.forEach((field) => {
    if (field.disabled) return
    const value = values[field.name]
    if (field.type === 'checkbox') {
      if (value === true) payload.append(field.name, 'on')
      return
    }
    if (value === null || value === undefined) return
    if (Array.isArray(value)) {
      value.forEach((item) => payload.append(field.name, item))
      return
    }
    if (value instanceof File) {
      payload.append(field.name, value)
      return
    }
    payload.append(field.name, String(value))
  })
  payload.append('code_auto', '0')
  return postMultipart<AdminFormSaveResult>(url, payload, { 'X-Requested-With': 'XMLHttpRequest' })
}

export function deleteAdminItem(url: string) {
  return postForm<{ success: boolean; id: number; message: string }>(
    url,
    {},
    { 'X-Requested-With': 'XMLHttpRequest' },
  )
}
