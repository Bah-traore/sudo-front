import { getJSON, postForm } from './client'

export interface AdminListRow {
  id: number
  title: string
  context: string
  detail: string
  state: string
  state_value: string
  published?: boolean
  status_action_label?: string
  status_target?: string
  status_url?: string
  editor_api_url?: string
  delete_api_url?: string
  publish_url?: string
  status_api_url?: string
  link_label?: string
  curriculum_id?: number | null
  description?: string
  code?: string
  linked_count?: number
}

export interface ContentListPayload {
  content_kind: string
  title: string
  description: string
  create_label: string
  create_api_url?: string
  rows: AdminListRow[]
  total_count: number
  page: number
  page_count: number
  has_previous: boolean
  has_next: boolean
  query: string
  status: string
  nav_items: Array<{ key: string; title: string; count: number }>
}

export interface ResourceListPayload {
  resource_kind: string
  title: string
  description: string
  count_label: string
  rows: AdminListRow[]
  total_count: number
  page: number
  page_count: number
  has_previous: boolean
  has_next: boolean
  query: string
  status: string
  subject_id: string
  subjects: Array<{ id: number; nom: string }>
  nav_items: Array<{ key: string; title: string; count: number }>
}

export interface AssetListPayload {
  tool: { key: string; title: string; description: string; count: number }
  sections: Array<{
    kind: string
    title: string
    count: number
    read_only: boolean
    create_api_url?: string
    items: Array<{
      id: number
      title: string
      detail: string
      state: string
      state_value: string
      editor_api_url?: string
      delete_api_url?: string
    }>
  }>
}

function listUrl(path: string, values: Record<string, string>) {
  const params = new URLSearchParams({ ...values, format: 'json' })
  return `${path}?${params.toString()}`
}

export function getAdminContentList(kind: string, values: Record<string, string | boolean>) {
  return getJSON<ContentListPayload>(listUrl(
    `/superadmin/apprentissage/contenus/${encodeURIComponent(kind)}/`,
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])),
  ))
}

export function getAdminResourceList(kind: string, values: Record<string, string>) {
  return getJSON<ResourceListPayload>(listUrl(
    `/superadmin/apprentissage/structure/${encodeURIComponent(kind)}/`, values,
  ))
}

export function getAdminAssetList(tool: string) {
  return getJSON<AssetListPayload>(listUrl('/superadmin/apprentissage/', {
    workspace: 'assets',
    outil: tool,
  }))
}

function withJsonResponse(url: string) {
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}format=json`
}

export function updateAdminContentStatus(row: AdminListRow, kind: string, target: string) {
  if (kind === 'lecons' && target === 'draft' && row.status_url) {
    return postForm<{ success: boolean; status: string; message: string }>(
      withJsonResponse(row.status_url), { next: window.location.pathname },
    )
  }
  if (kind === 'lecons' && target === 'published' && row.publish_url) {
    return postForm<{ success: boolean; status?: string; message: string; blockers?: string[] }>(
      row.publish_url,
      { next: window.location.pathname },
      { 'X-Requested-With': 'XMLHttpRequest' },
    )
  }
  if (kind === 'communaute' && row.status_url) {
    return postForm<{ success: boolean; status: string; message: string }>(
      withJsonResponse(row.status_url), { status_target: row.status_target || target },
    )
  }
  if (['exercices', 'quiz', 'sujets'].includes(kind) && row.status_api_url) {
    return postForm<{ success: boolean; status: string; message: string }>(
      row.status_api_url, { status: target },
    )
  }
  if (row.status_api_url) {
    return postForm<{ success: boolean; status: string; message: string }>(
      row.status_api_url, { status: target },
    )
  }
  throw new Error('Cette action n’est pas disponible pour cet élément.')
}

export function updateAdminResourceStatus(row: AdminListRow) {
  if (!row.status_url) throw new Error('Cette action n’est pas disponible pour cet élément.')
  return postForm<{ success: boolean; status: string; message: string }>(
    withJsonResponse(row.status_url), {},
  )
}
