import { useEffect, useId, useState } from 'react'
import katex from 'katex'
import type { AnimationInteractive } from './schema'

const layerColors = { sable: '#e5cb92', argile: '#b98b6c', gres: '#b87452', calcaire: '#d9b66f' }

export function AnimationPreview({ model }: { model: AnimationInteractive }) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [cursor, setCursor] = useState(model.template === 'fonction_curseur' ? model.curseur_initial : 0)
  const [angle, setAngle] = useState(model.template === 'cercle_trigo' ? model.angle_initial : 0)
  const [selectedZone, setSelectedZone] = useState(model.template === 'schema_legende' ? model.zone_initiale_id : '')
  const [selectedPoint, setSelectedPoint] = useState(model.template === 'plan_complexe' ? model.point_initial_id : '')
  const [depth, setDepth] = useState(model.template === 'coupe_strates' ? model.profondeur_initiale_m : 0)
  const [reduceMotion, setReduceMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (model.template === 'fonction_curseur') setCursor(model.curseur_initial)
    if (model.template === 'cercle_trigo') setAngle(model.angle_initial)
    if (model.template === 'schema_legende') setSelectedZone(model.zone_initiale_id)
    if (model.template === 'plan_complexe') setSelectedPoint(model.point_initial_id)
    if (model.template === 'coupe_strates') setDepth(model.profondeur_initiale_m)
  }, [model.template])

  const reset = () => {
    if (model.template === 'fonction_curseur') setCursor(model.curseur_initial)
    if (model.template === 'cercle_trigo') setAngle(model.angle_initial)
    if (model.template === 'schema_legende') setSelectedZone(model.zone_initiale_id)
    if (model.template === 'plan_complexe') setSelectedPoint(model.point_initial_id)
    if (model.template === 'coupe_strates') setDepth(model.profondeur_initiale_m)
  }
  const formulaHtml = model.observation.formule_tex
    ? katex.renderToString(model.observation.formule_tex, { throwOnError: false, strict: 'ignore', trust: false })
    : ''

  return (
    <article className={`animation-preview${reduceMotion ? ' animation-preview-reduced' : ''}`} aria-label={model.texte_alternatif}>
      <header className="animation-preview-heading">
        <div><span className="animation-preview-kicker">APERÇU · SCHÉMA V{model.schema_version}</span><h3>{model.titre}</h3></div>
        <button className="animation-reset" type="button" onClick={reset}>Réinitialiser</button>
      </header>
      {model.template === 'fonction_curseur' && <FunctionPreview model={model} cursor={cursor} setCursor={setCursor} idPrefix={idPrefix} />}
      {model.template === 'cercle_trigo' && <CirclePreview model={model} angle={angle} setAngle={setAngle} idPrefix={idPrefix} />}
      {model.template === 'plan_complexe' && <ComplexPreview model={model} selected={selectedPoint} setSelected={setSelectedPoint} />}
      {model.template === 'schema_legende' && <CellPreview model={model} selected={selectedZone} setSelected={setSelectedZone} />}
      {model.template === 'coupe_strates' && <StrataPreview model={model} depth={depth} setDepth={setDepth} idPrefix={idPrefix} />}
      <section className="animation-observation" aria-live="polite">
        <strong>Observation</strong><p>{model.observation.texte}</p>
        {formulaHtml && <div className="animation-formula" aria-label={model.observation.lecture_formule || 'Formule'} dangerouslySetInnerHTML={{ __html: formulaHtml }} />}
        {model.observation.lecture_formule && <span className="animation-sr-only">{model.observation.lecture_formule}</span>}
      </section>
      <section className="animation-fallback"><strong>Sans interaction</strong><p>{model.repli_statique.description}</p></section>
      <label className="animation-reduce"><input type="checkbox" checked={reduceMotion} onChange={(event) => setReduceMotion(event.target.checked)} /> Réduire les animations</label>
    </article>
  )
}

function CirclePreview({ model, angle, setAngle, idPrefix }: {
  model: Extract<AnimationInteractive, { template: 'cercle_trigo' }>
  angle: number
  setAngle: (value: number) => void
  idPrefix: string
}) {
  const sliderId = `${idPrefix}-circle-angle`
  const radians = model.angle.unite === 'degre' ? angle * Math.PI / 180 : angle
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  const cx = 250 + cosine * 150
  const cy = 138 - sine * 150
  return (
    <>
      <div className="animation-visual">
        <svg viewBox="0 0 500 275" role="img" aria-label={model.texte_alternatif}>
          <line x1="72" y1="138" x2="428" y2="138" className="animation-axis" />
          <line x1="250" y1="238" x2="250" y2="38" className="animation-axis" />
          <circle cx="250" cy="138" r="150" fill="none" className="animation-curve" />
          <line x1="250" y1="138" x2={cx} y2={cy} className="animation-cursor-line" />
          <line x1={cx} y1="138" x2={cx} y2={cy} className="animation-marker-projection" />
          <line x1="250" y1="138" x2={cx} y2="138" className="animation-marker-projection" />
          <circle cx={cx} cy={cy} r="8" className="animation-marker" />
          <text x="405" y="128" className="animation-svg-label">cos θ = {cosine.toFixed(2)}</text>
          <text x="264" y="52" className="animation-svg-label">sin θ = {sine.toFixed(2)}</text>
        </svg>
      </div>
      <label className="animation-range-label" htmlFor={sliderId}><span>Angle · {angle.toFixed(2)} {model.angle.unite === 'degre' ? '°' : 'rad'}</span><output>cos θ = {cosine.toFixed(2)} · sin θ = {sine.toFixed(2)}</output></label>
      <input id={sliderId} className="animation-range" type="range" min={model.angle.min} max={model.angle.max} step={model.angle.pas} value={angle} onChange={(event) => setAngle(Number(event.target.value))} />
    </>
  )
}

function ComplexPreview({ model, selected, setSelected }: {
  model: Extract<AnimationInteractive, { template: 'plan_complexe' }>
  selected: string
  setSelected: (id: string) => void
}) {
  const left = 54, right = 450, top = 28, bottom = 230
  const xAt = (value: number) => left + ((value - model.axe_x.min) / (model.axe_x.max - model.axe_x.min)) * (right - left)
  const yAt = (value: number) => bottom - ((value - model.axe_y.min) / (model.axe_y.max - model.axe_y.min)) * (bottom - top)
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
  const activePoint = model.points.find((point) => point.id === selected) || model.points[0]
  return (
    <>
      <div className="animation-visual">
        <svg viewBox="0 0 500 275" role="img" aria-label={model.texte_alternatif}>
          {[0, 1, 2, 3, 4].map((line) => <line key={line} x1={left + line * (right - left) / 4} x2={left + line * (right - left) / 4} y1={top} y2={bottom} className="animation-gridline" />)}
          {[0, 1, 2, 3, 4].map((line) => <line key={line} x1={left} x2={right} y1={top + line * (bottom - top) / 4} y2={top + line * (bottom - top) / 4} className="animation-gridline" />)}
          <line x1={left} x2={right} y1={clamp(yAt(0), top, bottom)} y2={clamp(yAt(0), top, bottom)} className="animation-axis" />
          <line x1={clamp(xAt(0), left, right)} x2={clamp(xAt(0), left, right)} y1={top} y2={bottom} className="animation-axis" />
          {model.points.map((point) => <g key={point.id}>
            <line x1={clamp(xAt(point.partie_reelle), left, right)} x2={xAt(point.partie_reelle)} y1={clamp(yAt(point.partie_imaginaire), top, bottom)} y2={yAt(point.partie_imaginaire)} className="animation-cursor-line" />
            <circle cx={xAt(point.partie_reelle)} cy={yAt(point.partie_imaginaire)} r={point.id === selected ? 9 : 6} className="animation-marker" />
            <text x={xAt(point.partie_reelle) + 10} y={yAt(point.partie_imaginaire) - 8} className="animation-svg-label">{point.libelle}</text>
          </g>)}
          <text x="420" y="258" className="animation-svg-label">{model.axe_x.unite}</text>
          <text x="62" y="20" className="animation-svg-label">{model.axe_y.unite}</text>
        </svg>
      </div>
      <div className="animation-zone-list" role="group" aria-label="Points du plan complexe">
        {model.points.map((point) => <button key={point.id} type="button" className="animation-zone-button" aria-pressed={point.id === selected} onClick={() => setSelected(point.id)}>{point.libelle}</button>)}
      </div>
      <div className="animation-selected-note"><strong>{activePoint.libelle} · {activePoint.partie_reelle} {activePoint.partie_imaginaire < 0 ? '−' : '+'} {Math.abs(activePoint.partie_imaginaire)}i</strong><p>{activePoint.explication}</p></div>
    </>
  )
}

function FunctionPreview({ model, cursor, setCursor, idPrefix }: {
  model: Extract<AnimationInteractive, { template: 'fonction_curseur' }>
  cursor: number
  setCursor: (value: number) => void
  idPrefix: string
}) {
  const { axe_x: x, axe_y: y, expression } = model
  const sliderId = `${idPrefix}-function-cursor`
  const xAt = (value: number) => 68 + ((value - x.min) / (x.max - x.min)) * 400
  const yAt = (value: number) => 210 - ((value - y.min) / (y.max - y.min)) * 166
  const xTicks = Array.from({ length: 5 }, (_, index) => x.min + ((x.max - x.min) * index) / 4)
  const yTicks = Array.from({ length: 5 }, (_, index) => y.min + ((y.max - y.min) * index) / 4)
  const valueAt = (value: number) => expression.ordonnee_origine + expression.pente * value
  const points = Array.from({ length: 41 }, (_, index) => {
    const value = x.min + ((x.max - x.min) * index) / 40
    return `${xAt(value)},${yAt(valueAt(value))}`
  }).join(' ')
  const currentValue = valueAt(cursor)
  return (
    <>
      <div className="animation-visual">
        <svg viewBox="0 0 500 285" role="img" aria-label={model.texte_alternatif}>
          {yTicks.map((value, index) => <g key={`y-${index}`}>
            <line x1="68" x2="468" y1={yAt(value)} y2={yAt(value)} className="animation-gridline" />
            <line x1="64" x2="68" y1={yAt(value)} y2={yAt(value)} className="animation-axis" />
            <text x="59" y={yAt(value) + 4} textAnchor="end" className="animation-svg-tick">{formatAxisTick(value)}</text>
          </g>)}
          {xTicks.map((value, index) => <g key={`x-${index}`}>
            <line x1={xAt(value)} x2={xAt(value)} y1="210" y2="214" className="animation-axis" />
            <text x={xAt(value)} y="228" textAnchor="middle" className="animation-svg-tick">{formatAxisTick(value)}</text>
          </g>)}
          <line x1="68" y1="210" x2="468" y2="210" className="animation-axis" /><line x1="68" y1="210" x2="68" y2="44" className="animation-axis" />
          <polyline points={points} className="animation-curve" />
          <line x1={xAt(cursor)} y1="210" x2={xAt(cursor)} y2={yAt(currentValue)} className="animation-cursor-line" />
          <circle cx={xAt(cursor)} cy={yAt(currentValue)} r="8" className="animation-marker" />
          <text x="268" y="269" textAnchor="middle" className="animation-svg-label">Temps ({x.unite})</text>
          <text x="14" y="130" textAnchor="middle" transform="rotate(-90 14 130)" className="animation-svg-label">Grandeur ({y.unite})</text>
        </svg>
      </div>
      <label className="animation-range-label" htmlFor={sliderId}><span>Curseur · {cursor} {x.unite}</span><output>{currentValue.toFixed(1)} {y.unite}</output></label>
      <input id={sliderId} className="animation-range" type="range" min={x.min} max={x.max} step={x.pas} value={cursor} onChange={(event) => setCursor(Number(event.target.value))} />
    </>
  )
}

function formatAxisTick(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(value)
}

function CellPreview({ model, selected, setSelected }: {
  model: Extract<AnimationInteractive, { template: 'schema_legende' }>
  selected: string
  setSelected: (id: string) => void
}) {
  const activeZone = model.zones.find((zone) => zone.id === selected) || model.zones[0]
  return (
    <>
      <div className="animation-visual">
        <svg viewBox="0 0 500 275" role="img" aria-label={model.texte_alternatif}>
          <ellipse cx="250" cy="138" rx="190" ry="106" fill="#e9f5ef" stroke="#4a9b82" strokeWidth="5" />
          <ellipse cx="250" cy="138" rx="142" ry="78" fill="#c6e4d6" />
          <path d="M239 105 C208 113 213 161 246 169 C279 177 298 148 279 122 C268 107 253 102 239 105Z" fill="#e8a66d" stroke="#fff" strokeWidth="4" />
          {model.zones.map((zone) => <polygon key={zone.id} points={zone.sommets.map((point) => `${point.x * 5},${point.y * 2.75}`).join(' ')} fill="transparent" stroke={zone.id === selected ? '#d28a30' : 'transparent'} strokeWidth="4" />)}
          <text x="58" y="61" className="animation-svg-label">Membrane</text><text x="80" y="252" className="animation-svg-label">Cytoplasme</text><text x="370" y="76" className="animation-svg-label">Noyau</text>
        </svg>
      </div>
      <div className="animation-zone-list" role="group" aria-label="Repères de la cellule">
        {model.zones.map((zone) => <button key={zone.id} type="button" className="animation-zone-button" aria-pressed={zone.id === selected} onClick={() => setSelected(zone.id)}>{zone.libelle}</button>)}
      </div>
      <div className="animation-selected-note"><strong>{activeZone.libelle}</strong><p>{activeZone.explication}</p></div>
    </>
  )
}

function StrataPreview({ model, depth, setDepth, idPrefix }: {
  model: Extract<AnimationInteractive, { template: 'coupe_strates' }>
  depth: number
  setDepth: (value: number) => void
  idPrefix: string
}) {
  const sliderId = `${idPrefix}-strata-depth`
  const total = model.couches.reduce((sum, layer) => sum + layer.epaisseur_m, 0)
  let traversed = 0
  const currentLayer = model.couches.find((layer) => {
    traversed += layer.epaisseur_m
    return depth <= traversed
  }) || model.couches[model.couches.length - 1]
  const markerY = 24 + (depth / total) * 204
  let top = 24
  return (
    <>
      <div className="animation-visual">
        <svg viewBox="0 0 500 275" role="img" aria-label={model.texte_alternatif}>
          {model.couches.map((layer) => {
            const height = (layer.epaisseur_m / total) * 204
            const y = top
            top += height
            return <g key={layer.id}><rect x="100" y={y} width="300" height={height} fill={layerColors[layer.couleur]} stroke="#fff" strokeWidth="3" /><text x="250" y={y + height / 2 + 5} textAnchor="middle" className="animation-svg-label">{layer.libelle}</text></g>
          })}
          <line x1="78" x2="410" y1={markerY} y2={markerY} className="animation-cursor-line" /><circle cx="80" cy={markerY} r="7" className="animation-marker" />
        </svg>
      </div>
      <label className="animation-range-label" htmlFor={sliderId}><span>Profondeur</span><output>{depth} m · {currentLayer.libelle}</output></label>
      <input id={sliderId} className="animation-range" type="range" min="0" max={total} step="10" value={Math.min(depth, total)} onChange={(event) => setDepth(Number(event.target.value))} />
      <div className="animation-zone-list" aria-label="Couches de la coupe">{model.couches.map((layer) => <span key={layer.id} className="animation-zone-chip">{layer.libelle} · {layer.epaisseur_m} m</span>)}</div>
    </>
  )
}
