import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PagedList } from './PagedList'

describe('PagedList', () => {
  it('shows only the first page and a pagination bar when the list is longer', () => {
    const items = Array.from({ length: 12 }, (_, index) => `Élément ${index + 1}`)
    const markup = renderToStaticMarkup(
      <PagedList items={items} pageSize={5} renderItem={(item) => <span key={item}>{item}</span>} />,
    )
    expect(markup).toContain('Élément 1')
    expect(markup).toContain('Élément 5')
    expect(markup).not.toContain('Élément 6')
    expect(markup).toContain('1–5 sur 12')
    expect(markup).toContain('Page 1 / 3')
    expect(markup).toContain('Suivant')
  })

  it('hides the pagination bar when everything fits on one page', () => {
    const markup = renderToStaticMarkup(
      <PagedList items={['A', 'B']} pageSize={5} renderItem={(item) => <span key={item}>{item}</span>} />,
    )
    expect(markup).toContain('A')
    expect(markup).toContain('B')
    expect(markup).not.toContain('Page 1')
  })

  it('renders nothing for an empty list', () => {
    expect(renderToStaticMarkup(
      <PagedList items={[]} pageSize={5} renderItem={(item) => <span key={String(item)}>{String(item)}</span>} />,
    )).toBe('')
  })
})
