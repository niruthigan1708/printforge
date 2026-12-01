'use client'

import { useState } from 'react'
import { Star } from 'lucide-react'

const FIVE = [1, 2, 3, 4, 5]

/**
 * A read-only 1-5 star rating. Fractions are shown by clipping a row of filled stars over a row of
 * empty ones, so 4.5 shows four and a half stars.
 */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const percent = Math.max(0, Math.min(5, value)) / 5 * 100
  return (
    <span className="stars" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} style={{ height: size }}>
      <span className="stars-row stars-empty">{FIVE.map(n => <Star key={n} size={size} />)}</span>
      <span className="stars-row stars-filled" style={{ width: `${percent}%` }}>{FIVE.map(n => <Star key={n} size={size} />)}</span>
    </span>
  )
}

/** A product's average and review count, e.g. "★★★★☆ 4.5 (12)". Renders nothing without reviews. */
export function RatingSummary({ average, count, size = 13 }: { average: number | null; count: number; size?: number }) {
  if (average == null || count === 0) return null
  return (
    <span className="rating-summary">
      <Stars value={average} size={size} />
      <b>{average.toFixed(1)}</b>
      <span className="rating-count">({count})</span>
    </span>
  )
}

/** Picks a 1-5 rating. Works with the keyboard as a group of radio buttons. */
export function StarInput({ value, onChange, label = 'Rating', size = 26 }: { value: number; onChange: (value: number) => void; label?: string; size?: number }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <div className="star-input" role="radiogroup" aria-label={label} onMouseLeave={() => setHover(0)}>
      {FIVE.map(n => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={n <= shown ? 'on' : ''}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(n)}
        >
          <Star size={size} />
        </button>
      ))}
    </div>
  )
}
