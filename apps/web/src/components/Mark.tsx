/** Two strokes reaching for each other: lavender for the client, sage for the freelancer. */
export function Mark({ size = 30, title }: { size?: number; title?: string }) {
  return (
    <svg viewBox="2 4 28 24" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <g fill="none" strokeWidth="2.4" strokeLinecap="round">
        <path d="M5 18.8C4.4 9.4 15.4 6.6 22.6 14.6" stroke="#B9A6F2" />
        <path d="M9 15.8C10.6 25 23.4 26.2 27 12.2" stroke="#8FD1AE" />
      </g>
    </svg>
  )
}
