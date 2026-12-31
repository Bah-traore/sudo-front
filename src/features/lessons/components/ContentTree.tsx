import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { addContent, attachSubject, changeContentStatus, getAvailableSubjects, getContentChildren, getContentPath, reorderContent, searchContent, updateContent } from '../../../api/lessons.api'
import { ApiError } from '../../../api/client'
import { useAppToast } from '../../../app/providers'
import { FangaPublicationDialog } from '../../fanga-publication-dialog'
import { FangaSource as FangaSourceBadge } from '../../fanga-source'
import { getFangaSources } from '../../../api/fanga.api'
import type { FangaResourceRef, FangaSource } from '../../../api/fanga.api'
import { StatusBadge } from '../../../components/ui/StatusBadge'
import type { ContentNode, ContentSearchHit, Curriculum, SubjectChoice } from '../types/learning'

interface ContentTreeProps {
  curriculum: Curriculum
  routeSubjectId?: string
  routeChapterId?: string
  onOpenSubject?: (subjectId: string) => void
  onOpenChapter?: (chapterId: string) => void
}

function nodeKey(node: ContentNode) {
  return node.type + ':' + node.id
}

function flattenContentNodes(nodes: ContentNode[]): ContentNode[] {
  return nodes.flatMap((node) => [node, ...(node.children ? flattenContentNodes(node.children) : [])])
}

const shortAddLabels: Record<string, string> = {
  domaine: 'Domaine',
  chapitre: 'Chapitre',
  competence: 'Savoir-faire',
  objectif: 'Objectif',
}

function updateNode(
  nodes: ContentNode[],
  key: string,
  update: (node: ContentNode) => ContentNode,
): ContentNode[] {
  return nodes.map((node) => {
    if (nodeKey(node) === key) return update(node)
    if (!node.children) return node
    return { ...node, children: updateNode(node.children, key, update) }
  })
}

function findNode(nodes: ContentNode[], key: string): ContentNode | undefined {
  for (const node of nodes) {
    if (nodeKey(node) === key) return node
    const child = node.children ? findNode(node.children, key) : undefined
    if (child) return child
  }
  return undefined
}

function describeActionError(reason: unknown, fallback: string) {
  if (!(reason instanceof Error)) return fallback
  if (reason instanceof ApiError && Array.isArray(reason.details?.blockers)) {
    const blockers = reason.details.blockers.filter((item): item is string => typeof item === 'string')
    if (blockers.length) return `${reason.message} ${blockers.join(' · ')}`
  }
  return reason.message || fallback
}

export function ContentTree({ curriculum, routeSubjectId, routeChapterId, onOpenSubject, onOpenChapter }: ContentTreeProps) {
  const showToast = useAppToast()
  const [nodes, setNodes] = useState<ContentNode[]>([])
  const [fangaSources, setFangaSources] = useState<Record<string, FangaSource | null>>({})
  const [rootLoading, setRootLoading] = useState(true)
  const [rootError, setRootError] = useState('')
  const [rootPage, setRootPage] = useState(1)
  const [rootHasMore, setRootHasMore] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set())
  const [selectedKey, setSelectedKey] = useState('')
  const [loadingKeys, setLoadingKeys] = useState<Set<string>>(() => new Set())
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set())
  const [dialogNode, setDialogNode] = useState<ContentNode | null>(null)
  const [editDialogNode, setEditDialogNode] = useState<ContentNode | null>(null)
  const [fangaNode, setFangaNode] = useState<ContentNode | null>(null)
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false)
  const [subjectChoices, setSubjectChoices] = useState<SubjectChoice[]>([])
  const [subjectLoading, setSubjectLoading] = useState(false)
  const [subjectLoadError, setSubjectLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [searchHits, setSearchHits] = useState<ContentSearchHit[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const currentCurriculum = useRef(curriculum.id)
  const lastRouteFocus = useRef('')

  useEffect(() => {
    let active = true
    const resources: FangaResourceRef[] = flattenContentNodes(nodes).flatMap((node): FangaResourceRef[] => {
      if (node.type === 'lecon') return [{ type: 'lecon', id: Number(node.id) }]
      if (node.type === 'exercice') return [
        { type: 'exercice', id: Number(node.id) },
        { type: 'correction_exercice', id: Number(node.id) },
      ]
      return []
    })
    if (!resources.length) { setFangaSources({}); return () => { active = false } }
    getFangaSources(resources).then((response) => {
      if (active) setFangaSources(response.sources)
    }).catch(() => { if (active) setFangaSources({}) })
    return () => { active = false }
  }, [nodes])

  useEffect(() => {
    let current = true
    currentCurriculum.current = curriculum.id
    setNodes([])
    setRootPage(1)
    setRootHasMore(false)
    setExpandedKeys(new Set())
    setRootError('')
    setRootLoading(true)
    getContentChildren(curriculum.id)
      .then((payload) => {
        if (!current) return
        setNodes(payload.results)
        setRootPage(payload.page)
        setRootHasMore(payload.has_more)
      })
      .catch((reason: unknown) => {
        if (!current) return
        setRootError(reason instanceof Error ? reason.message : 'Impossible de charger les matières.')
      })
      .finally(() => {
        if (current) setRootLoading(false)
      })
    return () => {
      current = false
    }
  }, [curriculum.id])

  useEffect(() => {
    const focusKey = routeChapterId ? `chapitre:${routeChapterId}` : routeSubjectId ? `subject:${routeSubjectId}` : ''
    if (!focusKey || rootLoading || rootError || nodes.length === 0 || lastRouteFocus.current === focusKey) return
    lastRouteFocus.current = focusKey
    let active = true

    async function revealRoute() {
      try {
        const focusType = routeChapterId ? 'chapitre' : 'subject'
        const focusId = routeChapterId || routeSubjectId!
        const response = await getContentPath(curriculum.id, focusType, focusId)
        const path = response.path
        let visibleNodes = nodes
        if (!visibleNodes.some((node) => nodeKey(node) === nodeKey(response.nodes[0]))) {
          visibleNodes = [...visibleNodes, response.nodes[0]]
        }
        const expanded = new Set<string>()
        const parentCount = routeChapterId ? path.length - 1 : path.length

        for (let index = 0; index < parentCount; index += 1) {
          const parent = response.nodes[index]
          const key = nodeKey(parent)
          expanded.add(key)
          let children = await getContentChildren(curriculum.id, parent.type, parent.id)
          const expectedChild = response.nodes[index + 1]
          let page = children.page
          while (expectedChild && children.has_more && !children.results.some((child) => nodeKey(child) === nodeKey(expectedChild))) {
            const nextPage = await getContentChildren(curriculum.id, parent.type, parent.id, page + 1)
            children = { ...nextPage, results: [...children.results, ...nextPage.results] }
            page = nextPage.page
          }
          visibleNodes = updateNode(visibleNodes, key, (node) => ({
            ...node,
            children: children.results,
            children_page: children.page,
            children_has_more: children.has_more,
          }))
        }

        if (!active) return
        setNodes(visibleNodes)
        setSelectedKey(nodeKey(response.nodes[response.nodes.length - 1]))
        setExpandedKeys((current) => new Set([...current, ...expanded]))
      } catch (reason) {
        if (active) showToast(reason instanceof Error ? reason.message : 'Impossible d’ouvrir cette position dans le catalogue.', 'error')
      }
    }

    void revealRoute()
    return () => { active = false }
  }, [curriculum.id, nodes, rootError, rootLoading, routeChapterId, routeSubjectId, showToast])

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) {
      setSearchHits([])
      setSearchError('')
      setSearchLoading(false)
      return
    }

    let current = true
    const timer = window.setTimeout(() => {
      setSearchLoading(true)
      searchContent(curriculum.id, term)
        .then((payload) => {
          if (current) {
            setSearchHits(payload.results)
            setSearchError('')
          }
        })
        .catch((reason: unknown) => {
          if (current) {
            setSearchError(reason instanceof Error ? reason.message : 'La recherche n’a pas abouti.')
          }
        })
        .finally(() => {
          if (current) setSearchLoading(false)
        })
    }, 240)

    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [curriculum.id, query])

  async function loadChildren(parent: ContentNode | null, page = 1) {
    const key = parent ? nodeKey(parent) : 'root'
    setLoadingKeys((keys) => new Set(keys).add(key))
    try {
      const payload = await getContentChildren(
        curriculum.id,
        parent?.type || 'root',
        parent?.id || '',
        page,
      )
      if (currentCurriculum.current !== curriculum.id) return
      if (!parent) {
        setNodes((items) => page === 1 ? payload.results : [...items, ...payload.results])
        setRootPage(payload.page)
        setRootHasMore(payload.has_more)
      } else {
        setNodes((items) => updateNode(items, key, (node) => ({
          ...node,
          children: page === 1
            ? payload.results
            : [...(node.children || []), ...payload.results],
          children_page: payload.page,
          children_has_more: payload.has_more,
        })))
      }
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Impossible de charger les contenus.', 'error')
    } finally {
      setLoadingKeys((keys) => {
        const next = new Set(keys)
        next.delete(key)
        return next
      })
    }
  }

  function toggleExpanded(node: ContentNode) {
    const key = nodeKey(node)
    const isOpen = expandedKeys.has(key)
    setExpandedKeys((keys) => {
      const next = new Set(keys)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    if (node.type === 'subject') onOpenSubject?.(node.id)
    if (node.type === 'chapitre') onOpenChapter?.(node.id)
    if (!isOpen && node.children === undefined) void loadChildren(node)
  }

  async function moveNode(node: ContentNode, direction: 'up' | 'down', parent: ContentNode | null) {
    const key = nodeKey(node)
    setBusyKeys((keys) => new Set(keys).add(key))
    try {
      await reorderContent(curriculum.id, node, direction)
      await loadChildren(parent, 1)
      showToast('Ordre pédagogique mis à jour.')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'L’ordre pédagogique n’a pas pu être modifié.', 'error')
    } finally {
      setBusyKeys((keys) => {
        const next = new Set(keys)
        next.delete(key)
        return next
      })
    }
  }

  async function toggleStatus(node: ContentNode) {
    if (!node.status.value && (node.type === 'lecon' || node.type === 'exercice')) {
      setFangaNode(node)
      return
    }
    const key = nodeKey(node)
    setBusyKeys((keys) => new Set(keys).add(key))
    try {
      await changeContentStatus(curriculum.id, node, !node.status.value)
      const nextValue = !node.status.value
      const nextLabel = node.status.kind === 'actif'
        ? (nextValue ? 'Matière active' : 'Matière désactivée')
        : (nextValue ? 'Publié' : 'Brouillon')
      setNodes((items) => updateNode(items, key, (current) => ({
        ...current,
        status: { ...current.status, value: nextValue, label: nextLabel },
      })))
      showToast(nextLabel)
    } catch (reason) {
      showToast(describeActionError(reason, 'Le statut n’a pas pu être modifié.'), 'error')
    } finally {
      setBusyKeys((keys) => {
        const next = new Set(keys)
        next.delete(key)
        return next
      })
    }
  }

  function startAdd(node: ContentNode) {
    const action = node.add_action
    if (!action) return
    if (action.kind === 'studio') {
      showToast('Cette création doit être lancée depuis un objectif pédagogique.', 'error')
      return
    }
    setDialogNode(node)
  }

  function openSearchHit(hit: ContentSearchHit) {
    if (hit.type === 'exercice') {
      window.location.hash = `#/apprentissage/exercices/${encodeURIComponent(hit.id)}/edit?curriculum=${curriculum.id}`
      return
    }
    if (hit.type === 'lecon') {
      window.location.hash = `#/apprentissage/lecons/${encodeURIComponent(hit.id)}/edit?curriculum=${curriculum.id}`
      return
    }
    if (hit.type === 'subject') {
      onOpenSubject?.(hit.id)
      return
    }

    setSelectedKey(nodeKey(hit))
    setEditDialogNode(hit)
  }

  async function confirmAdd(name: string) {
    const action = dialogNode?.add_action
    if (!dialogNode || !action) return
    const parent = dialogNode
    const key = nodeKey(parent)
    const createType = action.kind
    try {
      const payload = await addContent(curriculum.id, parent, name)
      if (!payload.success) throw new Error(payload.error || 'Le contenu n’a pas pu être créé.')
      setNodes((items) => {
        if (createType === 'content') {
          return updateNode(items, key, (current) => ({
            ...current,
            ...payload.created,
            children: current.children,
          }))
        }
        return updateNode(items, key, (current) => ({
          ...current,
          has_children: true,
          children_count: current.children_count + 1,
          children: [...(current.children || []), payload.created],
        }))
      })
      if (createType !== 'content') {
        setExpandedKeys((keys) => new Set(keys).add(key))
      }
      setDialogNode(null)
      showToast('Contenu créé en brouillon.')
      if (createType === 'exercice') {
        window.location.hash = `#/apprentissage/exercices/${encodeURIComponent(payload.created.id)}/edit?curriculum=${curriculum.id}`
      } else if (createType === 'lecon') {
        window.location.hash = `#/apprentissage/lecons/${encodeURIComponent(payload.created.id)}/edit?curriculum=${curriculum.id}`
      }
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Le contenu n’a pas pu être créé.', 'error')
      throw reason
    }
  }

  async function confirmEdit(name: string, description: string) {
    if (!editDialogNode) return
    const target = editDialogNode
    try {
      const payload = await updateContent(curriculum.id, target, name, description)
      if (!payload.success) throw new Error(payload.error || 'Le contenu n’a pas pu être modifié.')
      const key = nodeKey(target)
      const update = (node: ContentNode): ContentNode => ({
        ...node,
        label: payload.label,
        description: payload.description,
      })
      setNodes((items) => updateNode(items, key, update))
      setSearchHits((items) => items.map((item) => nodeKey(item) === key ? { ...item, ...update(item) } : item))
      setEditDialogNode(null)
      showToast('Modifications enregistrées.')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'Le contenu n’a pas pu être modifié.', 'error')
      throw reason
    }
  }

  async function openSubjectDialog() {
    setSubjectDialogOpen(true)
    setSubjectLoading(true)
    setSubjectLoadError('')
    try {
      const payload = await getAvailableSubjects(curriculum.id)
      setSubjectChoices(payload.results)
    } catch (reason) {
      setSubjectLoadError(reason instanceof Error ? reason.message : 'Impossible de charger les matières disponibles.')
    } finally {
      setSubjectLoading(false)
    }
  }

  async function confirmAttachSubject(subjectId: number) {
    try {
      const payload = await attachSubject(curriculum.id, subjectId)
      if (!payload.success) throw new Error(payload.error || 'La matière n’a pas pu être associée.')
      const key = nodeKey(payload.created)
      setNodes((items) => items.some((item) => nodeKey(item) === key)
        ? updateNode(items, key, () => payload.created)
        : [...items, payload.created])
      setSubjectChoices((items) => items.filter((subject) => subject.id !== subjectId))
      setSubjectDialogOpen(false)
      showToast(payload.already_attached ? 'Cette matière était déjà associée.' : 'Matière associée au programme.')
    } catch (reason) {
      showToast(reason instanceof Error ? reason.message : 'La matière n’a pas pu être associée.', 'error')
      throw reason
    }
  }

  const searchVisible = query.trim().length >= 2
  const selectedNode = findNode(nodes, selectedKey)

  return (
    <section className="content-panel" aria-labelledby="content-tree-heading">
      <div className="content-panel-heading">
        <div>
          <div className="eyebrow">STRUCTURE DU PROGRAMME</div>
          <h2 id="content-tree-heading">{curriculum.label}</h2>
          <p>{curriculum.programme} <span>·</span> Code {curriculum.code}</p>
        </div>
        <span className="curriculum-pill">{curriculum.status}</span>
      </div>

      <div className="tree-toolbar">
        <div className="tree-toolbar-title">
          <span className="tree-toolbar-icon" aria-hidden="true">⌘</span>
          <span>Contenus</span>
        </div>
        <button className="button button-secondary button-add-subject" type="button" onClick={() => void openSubjectDialog()}>
          <span aria-hidden="true">＋</span> Ajouter une matière
        </button>
        <div className="content-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.3 4.3" /></svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher dans ce programme…"
            aria-label="Rechercher dans ce programme"
          />
          {query && <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery('')}>×</button>}
        </div>
      </div>

      <div className="content-workspace">
      <div className="content-tree-side">
      {searchVisible ? (
        <div className="search-results" aria-live="polite">
          {searchLoading ? (
            <div className="tree-message">Recherche en cours…</div>
          ) : searchError ? (
            <div className="tree-message tree-message-error">{searchError}</div>
          ) : searchHits.length === 0 ? (
            <div className="tree-message">Aucun contenu trouvé pour « {query.trim()} ».</div>
          ) : (
            <>
              <div className="search-results-label">{searchHits.length} résultat(s)</div>
              {searchHits.map((hit) => (
                <button
                  className="search-hit"
                  key={nodeKey(hit)}
                  type="button"
                  onClick={() => openSearchHit(hit)}
                >
                  <span className="search-hit-icon" aria-hidden="true">⌕</span>
                  <span className="search-hit-copy">
                    <strong>{hit.label}</strong>
                    <small>{hit.path.map((part) => part.label).join(' / ')}</small>
                  </span>
                  <span className="search-hit-type">{hit.type_label}</span>
                  <span className="search-hit-open" aria-hidden="true">↗</span>
                </button>
              ))}
            </>
          )}
        </div>
      ) : rootLoading ? (
        <div className="tree-loading"><span className="loading-indicator" />Chargement des matières…</div>
      ) : rootError ? (
        <div className="tree-message tree-message-error" role="alert">{rootError}</div>
      ) : nodes.length === 0 ? (
        <div className="tree-empty">
          <span className="tree-empty-icon" aria-hidden="true">＋</span>
          <strong>Aucune matière associée à ce programme</strong>
          <span>Vérifie son référentiel depuis l’interface actuelle.</span>
        </div>
      ) : (
        <div className="tree-list">
          {nodes.map((node, index) => (
            <TreeRow
              key={nodeKey(node)}
              node={node}
              sources={fangaSources}
              depth={0}
              expandedKeys={expandedKeys}
              loadingKeys={loadingKeys}
              busyKeys={busyKeys}
              onExpand={toggleExpanded}
              onSelect={(item) => {
                setSelectedKey(nodeKey(item))
                if (item.type === 'subject') onOpenSubject?.(item.id)
                if (item.type === 'chapitre') onOpenChapter?.(item.id)
              }}
              selectedKey={selectedKey}
              onAdd={(item) => {
                setSelectedKey(nodeKey(item))
                startAdd(item)
              }}
              onLoadMore={(parent) => loadChildren(parent, (parent.children_page || 1) + 1)}
              currentSubjectId={routeSubjectId}
              currentChapterId={routeChapterId}
              parentNode={null}
              siblingIndex={index}
              siblingCount={nodes.length}
              onMove={moveNode}
            />
          ))}
          {rootHasMore && (
            <button className="tree-more" type="button" disabled={loadingKeys.has('root')} onClick={() => loadChildren(null, rootPage + 1)}>
              {loadingKeys.has('root') ? 'Chargement…' : 'Afficher les matières suivantes'}
            </button>
          )}
        </div>
      )}
      </div>
      <aside className="content-detail-panel" aria-label="Détail de l’élément sélectionné">
        {selectedNode ? <>
          <div className="eyebrow">DÉTAIL DU CONTENU</div>
          <span className={'node-type node-type-' + selectedNode.type}>{selectedNode.type_label}</span>
          <h3>{selectedNode.label}</h3>
          <p className="content-detail-context">{selectedNode.context}</p>
          {selectedNode.description && <p className="content-detail-description">{selectedNode.description}</p>}
          {(selectedNode.type === 'lecon' || selectedNode.type === 'exercice') && <div className="content-detail-fanga-source"><span>Source du contenu</span><FangaSourceBadge source={fangaSources[`${selectedNode.type}:${selectedNode.id}`]} /></div>}
          {selectedNode.type === 'exercice' && <div className="content-detail-fanga-source"><span>Source de la correction</span><FangaSourceBadge source={fangaSources[`correction_exercice:${selectedNode.id}`]} /></div>}
          <div className="content-detail-status"><StatusBadge active={selectedNode.status.value} label={selectedNode.status.label} /></div>
          <div className="content-detail-meta"><span>Éléments associés</span><strong>{selectedNode.children_count}</strong></div>
          <div className="content-detail-actions">
            {selectedNode.add_action && <button className="button button-primary" type="button" onClick={() => startAdd(selectedNode)}>＋ {selectedNode.add_action.label}</button>}
            {selectedNode.type === 'subject' && <p className="content-detail-hint">Pour créer une leçon, ouvrez un objectif de cette matière et choisissez « Créer la leçon ».</p>}
            {selectedNode.type === 'exercice' && <a className="button button-secondary" href={`#/apprentissage/exercices/${encodeURIComponent(selectedNode.id)}/edit?curriculum=${curriculum.id}`}>Ouvrir l’exercice →</a>}
            {selectedNode.type === 'lecon' && <><button className="button button-secondary" type="button" onClick={() => setEditDialogNode(selectedNode)}>Modifier les informations</button><a className="button button-secondary" href={`#/apprentissage/lecons/${encodeURIComponent(selectedNode.id)}/edit?curriculum=${curriculum.id}`}>Ouvrir l’éditeur →</a></>}
            {['domaine', 'chapitre', 'competence', 'objectif'].includes(selectedNode.type) && <button className="button button-secondary" type="button" onClick={() => setEditDialogNode(selectedNode)}>Modifier</button>}
            <button className="button button-secondary" type="button" disabled={busyKeys.has(nodeKey(selectedNode))} onClick={() => void toggleStatus(selectedNode)}>{busyKeys.has(nodeKey(selectedNode)) ? 'En cours…' : selectedNode.status.value ? (selectedNode.status.kind === 'actif' ? 'Désactiver' : 'Mettre en brouillon') : (selectedNode.status.kind === 'actif' ? 'Activer' : 'Publier')}</button>
          </div>
        </> : <div className="content-detail-empty"><span className="detail-empty-icon" aria-hidden="true">⌕</span><strong>Sélectionne un élément</strong><p>Son contexte, son statut et ses actions apparaîtront ici.</p></div>}
      </aside>
      </div>

      <AddContentDialog
        node={dialogNode}
        onCancel={() => setDialogNode(null)}
        onConfirm={confirmAdd}
      />
      <EditContentDialog
        node={editDialogNode}
        onCancel={() => setEditDialogNode(null)}
        onConfirm={confirmEdit}
      />
      <SubjectDialog
        open={subjectDialogOpen}
        subjects={subjectChoices}
        loading={subjectLoading}
        loadError={subjectLoadError}
        onCancel={() => setSubjectDialogOpen(false)}
        onConfirm={confirmAttachSubject}
      />
      {fangaNode && <FangaPublicationDialog
        type={fangaNode.type as 'lecon' | 'exercice'}
        id={Number(fangaNode.id)}
        title={fangaNode.label}
        onClose={() => setFangaNode(null)}
        onPublished={(message) => {
          const key = nodeKey(fangaNode)
          setNodes((items) => updateNode(items, key, (current) => ({
            ...current,
            status: { ...current.status, value: true, label: 'Publié' },
          })))
          setFangaNode(null)
          showToast(message)
        }}
      />}
    </section>
  )
}

function SubjectDialog({
  open,
  subjects,
  loading,
  loadError,
  onCancel,
  onConfirm,
}: {
  open: boolean
  subjects: SubjectChoice[]
  loading: boolean
  loadError: string
  onCancel: () => void
  onConfirm: (subjectId: number) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [subjectId, setSubjectId] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!open && dialog.current?.open) dialog.current.close()
    setSubjectId('')
  }, [open])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !subjectId) return
    setBusy(true)
    try {
      await onConfirm(Number(subjectId))
    } catch {
      // The caller displays the server error and leaves this dialog open.
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="content-dialog"
      aria-labelledby="attach-subject-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      {open && (
        <form onSubmit={submit}>
          <div className="dialog-top">
            <span className="dialog-icon" aria-hidden="true">＋</span>
            <button className="dialog-close" type="button" aria-label="Fermer" onClick={onCancel}>×</button>
          </div>
          <div className="eyebrow">MATIÈRE DU PROGRAMME</div>
          <h2 id="attach-subject-title">Associer une matière</h2>
          <p className="dialog-description">Choisis une matière du référentiel disponible pour ce programme.</p>
          {loading ? (
            <div className="tree-child-loading"><span className="mini-spinner" /> Chargement des matières…</div>
          ) : loadError ? (
            <div className="tree-message tree-message-error" role="alert">{loadError}</div>
          ) : subjects.length ? (
            <label className="dialog-field">
              <span>Matière</span>
              <select required value={subjectId} onChange={(event) => setSubjectId(event.target.value)}>
                <option value="">Sélectionner une matière</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.nom} · {subject.code}</option>
                ))}
              </select>
            </label>
          ) : (
            <div className="dialog-note">Aucune matière active n’est disponible pour ce programme.</div>
          )}
          <div className="dialog-actions">
            <button className="button button-secondary" type="button" disabled={busy} onClick={onCancel}>Annuler</button>
            <button className="button button-primary" type="submit" disabled={busy || loading || !subjectId}>
              {busy ? 'Association…' : 'Associer'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}

interface TreeRowProps {
  node: ContentNode
  sources: Record<string, FangaSource | null>
  depth: number
  expandedKeys: Set<string>
  loadingKeys: Set<string>
  busyKeys: Set<string>
  onExpand: (node: ContentNode) => void
  onSelect: (node: ContentNode) => void
  onAdd: (node: ContentNode) => void
  selectedKey: string
  onLoadMore: (node: ContentNode) => void
  currentSubjectId?: string
  currentChapterId?: string
  parentNode: ContentNode | null
  siblingIndex: number
  siblingCount: number
  onMove: (node: ContentNode, direction: 'up' | 'down', parent: ContentNode | null) => void
}

function TreeRow({
  node,
  sources,
  depth,
  expandedKeys,
  loadingKeys,
  busyKeys,
  onExpand,
  onSelect,
  onAdd,
  selectedKey,
  onLoadMore,
  currentSubjectId,
  currentChapterId,
  parentNode,
  siblingIndex,
  siblingCount,
  onMove,
}: TreeRowProps) {
  const key = nodeKey(node)
  const expanded = expandedKeys.has(key)
  const loading = loadingKeys.has(key)
  const canExpand = node.has_children || Boolean(node.children?.length)
  const current = selectedKey === key

  return (
    <div className="tree-node">
      <div className={'tree-row' + (current || (node.type === 'subject' && node.id === currentSubjectId) || (node.type === 'chapitre' && node.id === currentChapterId) ? ' tree-row-current' : '')} style={{ paddingLeft: depth * 22 + 12 }}>
        <button
          className={'tree-disclosure' + (expanded ? ' tree-disclosure-open' : '')}
          type="button"
          disabled={!canExpand || loading}
          aria-label={(expanded ? 'Réduire ' : 'Développer ') + node.label}
          aria-expanded={canExpand ? expanded : undefined}
          onClick={() => onExpand(node)}
        >
          {loading ? <span className="mini-spinner" /> : <span aria-hidden="true">›</span>}
        </button>
        <span className={'node-type node-type-' + node.type}>{node.type_label}</span>
        <button className="tree-row-select" type="button" aria-pressed={current} onClick={() => onSelect(node)}>
          <span className="tree-row-copy"><strong>{node.label}</strong><small>{node.context}{node.children_count > 0 ? ' · ' + node.children_count + ' élément(s)' : ''}</small></span>
        </button>
        {node.add_action && ['domaine', 'chapitre', 'competence', 'objectif'].includes(node.add_action.kind) && <button
          className="tree-add-action"
          type="button"
          title={node.add_action.label}
          aria-label={`${node.add_action.label} dans ${node.label}`}
          onClick={() => onAdd(node)}
        >＋ <span>{shortAddLabels[node.add_action.kind]}</span></button>}
        <span className="tree-order-controls" aria-label={`Ordre de ${node.label}`}>
          <button type="button" disabled={siblingIndex === 0 || busyKeys.has(key)} title="Monter" aria-label={`Monter ${node.label}`} onClick={() => onMove(node, 'up', parentNode)}>↑</button>
          <button type="button" disabled={siblingIndex >= siblingCount - 1 || busyKeys.has(key)} title="Descendre" aria-label={`Descendre ${node.label}`} onClick={() => onMove(node, 'down', parentNode)}>↓</button>
        </span>
        <StatusBadge active={node.status.value} label={node.status.label} />
        {(node.type === 'lecon' || node.type === 'exercice') && <FangaSourceBadge compact source={sources[`${node.type}:${node.id}`]} />}
        {node.type === 'exercice' && <span className="tree-correction-source" title="Source de la correction"><FangaSourceBadge compact source={sources[`correction_exercice:${node.id}`]} /></span>}
      </div>
      {expanded && (
        <div className="tree-children">
          {loading && !node.children ? (
            <div className="tree-child-loading"><span className="mini-spinner" /> Chargement…</div>
          ) : node.children?.length ? (
            <>
              {node.children.map((child, index) => (
                <TreeRow
                  key={nodeKey(child)}
                  node={child}
                  sources={sources}
                  depth={depth + 1}
                  expandedKeys={expandedKeys}
                  loadingKeys={loadingKeys}
                  busyKeys={busyKeys}
                  onExpand={onExpand}
                  onSelect={onSelect}
                  onAdd={onAdd}
                  selectedKey={selectedKey}
                  onLoadMore={onLoadMore}
                  currentSubjectId={currentSubjectId}
                  currentChapterId={currentChapterId}
                  parentNode={node}
                  siblingIndex={index}
                  siblingCount={node.children?.length || 0}
                  onMove={onMove}
                />
              ))}
              {node.children_has_more && (
                <button className="tree-more tree-more-nested" type="button" disabled={loading} onClick={() => onLoadMore(node)}>
                  {loading ? 'Chargement…' : 'Afficher 50 autres'}
                </button>
              )}
            </>
          ) : (
            <div className="tree-child-empty">Aucun élément à ce niveau pour le moment.</div>
          )}
        </div>
      )}
    </div>
  )
}

function EditContentDialog({
  node,
  onCancel,
  onConfirm,
}: {
  node: ContentNode | null
  onCancel: () => void
  onConfirm: (name: string, description: string) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (node && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!node && dialog.current?.open) dialog.current.close()
    setName(node?.label || '')
    setDescription(node?.description || '')
  }, [node])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await onConfirm(name.trim(), description.trim())
    } catch {
      // The caller displays the server error and leaves this dialog open.
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="content-dialog"
      aria-labelledby="edit-content-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      {node && (
        <form onSubmit={submit}>
          <div className="dialog-top">
            <span className="dialog-icon" aria-hidden="true">✎</span>
            <button className="dialog-close" type="button" aria-label="Fermer" onClick={onCancel}>×</button>
          </div>
          <div className="eyebrow">MODIFIER LE CONTENU</div>
          <h2 id="edit-content-title">{node.type_label}</h2>
          <p className="dialog-description">Dans <strong>{node.context}</strong></p>
          <label className="dialog-field">
            <span>Nom</span>
            <input
              autoFocus
              required
              maxLength={180}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="dialog-field">
            <span>Description</span>
            <textarea
              maxLength={20000}
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ajouter une description…"
            />
          </label>
          <div className="dialog-actions">
            <button className="button button-secondary" type="button" disabled={busy} onClick={onCancel}>Annuler</button>
            <button className="button button-primary" type="submit" disabled={busy || !name.trim()}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}

function AddContentDialog({
  node,
  onCancel,
  onConfirm,
}: {
  node: ContentNode | null
  onCancel: () => void
  onConfirm: (name: string) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const action = node?.add_action
  const needsName = Boolean(action && action.kind !== 'content' && action.kind !== 'studio')

  useEffect(() => {
    if (node && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!node && dialog.current?.open) dialog.current.close()
    setName('')
  }, [node])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await onConfirm(name.trim())
    } catch {
      // The caller displays the server error and keeps the dialog open.
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="content-dialog"
      aria-labelledby="add-content-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
    >
      {node && action && (
        <form onSubmit={submit}>
          <div className="dialog-top">
            <span className="dialog-icon" aria-hidden="true">＋</span>
            <button className="dialog-close" type="button" aria-label="Fermer" onClick={onCancel}>×</button>
          </div>
          <div className="eyebrow">NOUVEAU CONTENU</div>
          <h2 id="add-content-title">{action.label}</h2>
          <p className="dialog-description">Dans <strong>{node.label}</strong></p>
          {needsName ? (
            <label className="dialog-field">
              <span>Nom</span>
              <input
                autoFocus
                required
                maxLength={180}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={action.placeholder || 'Saisir un nom…'}
              />
            </label>
          ) : (
            <div className="dialog-note">
              La structure pédagogique sera créée. Tu pourras ensuite y ajouter des domaines.
            </div>
          )}
          <div className="dialog-actions">
            <button className="button button-secondary" type="button" disabled={busy} onClick={onCancel}>Annuler</button>
            <button className="button button-primary" type="submit" disabled={busy || (needsName && !name.trim())}>
              {busy ? 'Création…' : 'Créer en brouillon'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
