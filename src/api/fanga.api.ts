import { postForm } from './client'

export type FangaType = 'lecon' | 'exercice' | 'correction' | 'sujet' | 'video' | 'video_legacy'
export type FangaResourceType = FangaType | 'correction_exercice'
export type Attribution = { contributeur: number; role: string; part: number }
export type FangaSource = {
  publication_id: number
  version: number
  responsible_id: number | null
  authors: Array<{
    id: number
    name: string
    role: string
    role_code: string
    part: number
    status: string
    status_label: string
  }>
}
export type FangaResourceRef = { type: FangaResourceType; id: number }
export type FangaInfo = {
  contributeurs: { id: number; nom_affiche: string; statut?: string }[]
  attributions: Attribution[]
  correction: Attribution[] | null
  publication_id: number | null
  responsable_actuel: number | null
  correction_publication_id: number | null
  correction_responsable_actuel: number | null
}
const endpoint = '/superadmin/apprentissage/api/contenus/mutate/'
const sourcesEndpoint = '/superadmin/apprentissage/api/fanga/sources/'

export function getFangaInfo(type: FangaType, id: number) {
  return postForm<FangaInfo>(endpoint, { action: 'fanga_info', node_type: type, node_id: String(id) })
}

export function publishFanga(type: FangaType, id: number, attributions: Attribution[], correction?: Attribution[]) {
  return postForm<{ success: boolean; message: string }>(endpoint, {
    action: 'fanga_publish', node_type: type, node_id: String(id),
    attributions: JSON.stringify(attributions),
    ...(correction ? { correction_attributions: JSON.stringify(correction) } : {}),
  })
}

export function transferFanga(publicationId: number, precedent: number, suivant: number, motif: string) {
  return postForm<{ success: boolean; transfer_id: number }>(endpoint, {
    action: 'fanga_transfer',
    publication_id: String(publicationId),
    precedent: String(precedent),
    suivant: String(suivant),
    motif,
  })
}

export function getFangaSources(resources: FangaResourceRef[]): Promise<{ sources: Record<string, FangaSource | null> }> {
  const chunks: FangaResourceRef[][] = []
  for (let index = 0; index < resources.length; index += 200) {
    chunks.push(resources.slice(index, index + 200))
  }
  if (!chunks.length) return Promise.resolve({ sources: {} })
  return (async () => {
    const sources: Record<string, FangaSource | null> = {}
    for (const chunk of chunks) {
      const response = await postForm<{ sources: Record<string, FangaSource | null> }>(sourcesEndpoint, {
        resources: JSON.stringify(chunk),
      })
      Object.assign(sources, response.sources)
    }
    return { sources }
  })()
}
