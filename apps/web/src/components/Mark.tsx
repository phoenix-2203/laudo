/** Two hooks, clasped: lavender for the client, sage for the freelancer. */
export function Mark({ size = 30, title }: { size?: number; title?: string }) {
  return (
    <svg viewBox="4 6 24 20" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 19.5H17a5 5 0 0 0 0-10h-2.5" stroke="#B9A6F2" strokeWidth="3.2" />
        <path d="M27.5 12.5H15a5 5 0 0 0 0 10h2.5" stroke="var(--mark-gap, #18121F)" strokeWidth="6" />
        <path d="M27.5 12.5H15a5 5 0 0 0 0 10h2.5" stroke="#8FD1AE" strokeWidth="3.2" />
        <path d="M4.5 19.5H13" stroke="var(--mark-gap, #18121F)" strokeWidth="6" strokeLinecap="butt" />
        <path d="M4.5 19.5H13.5" stroke="#B9A6F2" strokeWidth="3.2" />
      </g>
    </svg>
  )
}
