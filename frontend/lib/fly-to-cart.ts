/**
 * Sends a copy of a product photo flying along a curve into the header's cart icon, which then
 * bumps. Purely decorative: the item is already in the cart, so if anything is missing (no photo,
 * no cart icon, reduced motion, no Web Animations API) it simply does nothing.
 */
export function flyToCart(image: HTMLImageElement | null | undefined) {
  if (!image || typeof Element.prototype.animate !== 'function') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cart = document.querySelector<HTMLElement>('[aria-label="Open Cart"]')
  if (!cart) return

  const from = image.getBoundingClientRect()
  const to = cart.getBoundingClientRect()
  if (!from.width || !to.width) return

  // A round thumbnail of the photo, starting over the original and shrinking into the icon.
  const size = Math.min(from.width, from.height, 160)
  const startX = from.left + from.width / 2 - size / 2
  const startY = from.top + from.height / 2 - size / 2
  const dx = to.left + to.width / 2 - (startX + size / 2)
  const dy = to.top + to.height / 2 - (startY + size / 2)

  const flyer = image.cloneNode() as HTMLImageElement
  flyer.removeAttribute('loading')
  flyer.alt = ''
  flyer.setAttribute('aria-hidden', 'true')
  Object.assign(flyer.style, {
    position: 'fixed',
    left: `${startX}px`,
    top: `${startY}px`,
    width: `${size}px`,
    height: `${size}px`,
    objectFit: 'cover',
    borderRadius: '50%',
    boxShadow: '0 12px 30px -8px rgba(0, 0, 0, 0.35)',
    pointerEvents: 'none',
    zIndex: '1000',
  })
  document.body.appendChild(flyer)

  // The middle keyframe lifts the photo above the straight line, so it travels in an arc.
  const lift = Math.min(160, Math.abs(dy) * 0.6 + 60)
  const flight = flyer.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(0.55)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.12)`, opacity: 0.4 },
    ],
    { duration: 450, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
  )
  flight.finished
    .then(() => cart.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1)' }],
      { duration: 320, easing: 'ease-out' },
    ))
    .catch(() => { /* cancelled */ })
    .finally(() => flyer.remove())
}
