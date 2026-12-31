import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FangaSource } from './fanga-source'

describe('Fanga source label', () => {
  it('shows author, role, part and contributor state', () => {
    const markup = renderToStaticMarkup(<FangaSource source={{
      publication_id: 3,
      version: 2,
      responsible_id: 7,
      authors: [{
        id: 7, name: 'Awa Diallo', role: 'Auteur', role_code: 'AUTEUR',
        part: 7500, status: 'SUSPENDU', status_label: 'Suspendu',
      }],
    }} />)

    expect(markup).toContain('Awa Diallo')
    expect(markup).toContain('Auteur')
    expect(markup).toContain('75%')
    expect(markup).toContain('Suspendu')
  })

  it('makes missing source explicit', () => {
    expect(renderToStaticMarkup(<FangaSource source={null} />)).toContain('Sans source')
  })
})
