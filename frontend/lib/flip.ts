'use client'

import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Smooth layout changes inside `container` ("FLIP"): call `snapshot()` just before a state change
 * that moves things around. After the next render that changes `deps`, every element marked with
 * `data-flip="<stable id>"` glides from where it was to where it is now, and elements that were
 * not there before drop in from above. Without a snapshot nothing animates.
 */
export function useFlip(container: RefObject<HTMLElement | null>, deps: unknown[]) {
  const before = useRef<Map<string, number> | null>(null)

  // Created once, so callers can list it as a dependency without re-running anything.
  const [snapshot] = useState(() => () => {
    const root = container.current
    if (!root || typeof root.animate !== 'function' || reducedMotion()) return
    const tops = new Map<string, number>()
    root.querySelectorAll<HTMLElement>('[data-flip]').forEach(el => tops.set(el.dataset.flip!, el.getBoundingClientRect().top))
    before.current = tops
  })

  useLayoutEffect(() => {
    const tops = before.current
    const root = container.current
    if (!tops || !root) return
    before.current = null
    let entering = 0
    root.querySelectorAll<HTMLElement>('[data-flip]').forEach(el => {
      const old = tops.get(el.dataset.flip!)
      if (old === undefined) {
        el.animate(
          [{ opacity: 0, transform: 'translateY(-18px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
          { duration: 450, delay: entering++ * 60, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
        )
        return
      }
      const dy = old - el.getBoundingClientRect().top
      if (Math.abs(dy) < 1) return
      el.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
        { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return snapshot
}
