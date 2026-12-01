/** The colour each order status flashes in, matching its badge. */
const STATUS_COLOURS: Record<string, string> = {
  PENDING: '--text-muted',
  CONFIRMED: '--accent-blue',
  PRINTING: '--accent-primary',
  READY: '--accent-emerald',
  SHIPPED: '--accent-blue',
  DELIVERED: '--accent-emerald',
  CANCELLED: '--accent-red',
}

/**
 * Briefly lights up a table row (a tint that fades, plus a bar on the left edge) to show which row
 * just changed. `colour` is an order status, which flashes in its badge's colour, or a colour token
 * such as "--accent-amber". Decorative: does nothing with reduced motion.
 */
export function flashRow(row: Element | null | undefined, colour: string) {
  if (!row || typeof row.animate !== 'function') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const token = STATUS_COLOURS[colour] ?? (colour.startsWith('--') ? colour : '--accent-primary')
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  if (!value) return
  const timing = { duration: 1600, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }
  row.querySelectorAll('td').forEach((cell, index) => {
    const tint = `color-mix(in srgb, ${value} 16%, transparent)`
    const frames: Keyframe[] = index === 0
      ? [{ backgroundColor: tint, boxShadow: `inset 3px 0 0 ${value}` }, { backgroundColor: tint, boxShadow: `inset 3px 0 0 ${value}`, offset: 0.35 }, { backgroundColor: 'transparent', boxShadow: 'inset 3px 0 0 transparent' }]
      : [{ backgroundColor: tint }, { backgroundColor: tint, offset: 0.35 }, { backgroundColor: 'transparent' }]
    cell.animate(frames, timing)
  })
}
