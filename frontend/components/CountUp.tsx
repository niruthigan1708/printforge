'use client'

import { useCountUp } from '../lib/count-up'

/**
 * A figure that rolls up from 0 to its value when it appears. Screen readers get the final value
 * straight away rather than every step on the way.
 */
export function CountUp({ value, format = n => String(Math.round(n)), duration = 900 }: {
  value: number
  format?: (n: number) => string
  duration?: number
}) {
  const shown = useCountUp(value, duration)
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}
