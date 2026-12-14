/** Two arcs, each the other turned half a circle: lavender for the client, sage for the freelancer. */
export function Mark({ size = 30, title }: { size?: number; title?: string }) {
  return (
    <svg viewBox="2 4 28 24" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <g fill="none" strokeWidth="2" strokeLinecap="round">
        <path d="M4.75 19.75C4.5 12 9 8 13.5 8.2C17 8.3 20.5 11.6 23.5 14.1" stroke="var(--lavender)" />
        <path d="M27.25 12.25C27.5 20 23 24 18.5 23.8C15 23.7 11.5 20.4 8.5 17.9" stroke="var(--sage)" />
      </g>
    </svg>
  )
}
