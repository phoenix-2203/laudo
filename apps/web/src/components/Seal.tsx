/** The award seal. Ring marks show the panel; filled marks are the votes that formed the quorum. */
export function Seal({ panel, votes, quorum, kind, stamp = true }: {
  panel: number
  votes: number
  quorum: number
  kind: 'panel' | 'default'
  stamp?: boolean
}) {
  const marks = Array.from({ length: panel }, (_, i) => {
    const a = (i / panel) * Math.PI * 2 - Math.PI / 2
    return { x: 66 + Math.cos(a) * 47, y: 66 + Math.sin(a) * 47, on: i < votes }
  })
  const label = kind === 'panel' ? `Panel award, ${votes} of ${panel}` : 'Default outcome applied'
  return (
    <svg className={`seal-mark${stamp ? ' stamp' : ''}`} viewBox="0 0 132 132" role="img" aria-label={label} style={{ transform: 'rotate(-6deg)' }}>
      <circle cx="66" cy="66" r="62" fill="var(--seal)" />
      <circle cx="66" cy="66" r="56" fill="none" stroke="var(--seal-ink)" strokeOpacity="0.55" strokeWidth="1" />
      {marks.map((m, i) => (
        <circle key={i} cx={m.x} cy={m.y} r="5.5" fill={m.on ? 'var(--seal-ink)' : 'none'} stroke="var(--seal-ink)" strokeWidth="1.5" />
      ))}
      {kind === 'panel' ? (
        <>
          <path d="M48 64l12 12 24-26" fill="none" stroke="var(--seal-ink)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <text x="66" y="98" textAnchor="middle" fill="var(--seal-ink)" fontFamily="var(--serif)" fontSize="11">{votes} of {panel}, quorum {quorum}</text>
        </>
      ) : (
        <>
          <text x="66" y="66" textAnchor="middle" fill="var(--seal-ink)" fontFamily="var(--serif)" fontSize="15" fontWeight="600">Default</text>
          <text x="66" y="84" textAnchor="middle" fill="var(--seal-ink)" fontFamily="var(--serif)" fontSize="11">panel was silent</text>
        </>
      )}
    </svg>
  )
}
