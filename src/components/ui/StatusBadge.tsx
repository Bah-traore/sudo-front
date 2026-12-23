export function StatusBadge({ active, label }: { active: boolean; label: string }) {
  return (
    <span className={'status-badge ' + (active ? 'status-badge-active' : 'status-badge-draft')}>
      <span className="status-dot" />
      {label}
    </span>
  )
}
