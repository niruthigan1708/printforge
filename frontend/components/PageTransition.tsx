'use client'

import { useLayoutEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * The page's own content (everything in <main> except the header and menu drawer); for admin
 * pages, the content beside the sidebar. The header and sidebar stay still, so only what changed
 * moves.
 */
const CONTENT = 'main:not(.admin-main) > :not(.header-wrapper):not(.mobile-drawer), .admin-main > *'

/**
 * Fades and lifts the new page's content in on every client-side navigation.
 *
 * Runs in a layout effect, i.e. after React has put the new page in the DOM but before the browser
 * paints it, so the content never flashes in at full opacity first. Uses the Web Animations API,
 * which changes no attributes React manages. The first page load is skipped (the hero has its own
 * entrance), and so is everyone who asks for reduced motion.
 */
export function PageTransition() {
  const pathname = usePathname()
  const firstRender = useRef(true)

  useLayoutEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (typeof Element.prototype.animate !== 'function') return
    document.querySelectorAll(CONTENT).forEach((el, index) => {
      el.animate(
        [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        // A slight stagger between blocks, capped so long pages do not lag.
        { duration: 420, delay: Math.min(index, 4) * 40, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
      )
    })
  }, [pathname])

  return null
}
