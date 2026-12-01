'use client'

import { useEffect, useRef, useState } from 'react'

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A number that rolls smoothly to `target`: from 0 the first time, then from wherever it was
 * whenever the target changes (e.g. a product's average after a new review). With reduced motion
 * it is simply the target.
 */
export function useCountUp(target: number, duration = 800): number {
  const [shown, setShown] = useState(0)
  const current = useRef(0)

  useEffect(() => {
    if (reducedMotion()) return
    const from = current.current
    if (from === target) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / duration)
      const value = from + (target - from) * (1 - (1 - t) ** 3) // ease-out cubic
      current.current = value
      setShown(value)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return reducedMotion() ? target : shown
}
