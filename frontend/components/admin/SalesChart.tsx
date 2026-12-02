'use client'

import { useState } from 'react'
import Link from 'next/link'
import { money, type DailySales, type TopProduct } from '../../lib/types'

const dayLabel = (date: string, style: 'short' | 'long' = 'short') =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, style === 'short' ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' })

/** A round axis maximum above the largest value, so gridlines land on readable amounts. */
function niceMax(value: number) {
  if (value <= 0) return 1000
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(s => s * magnitude >= value)!
  return step * magnitude
}

const compact = (value: number) =>
  value >= 1000 ? `${(value / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })}k` : value.toLocaleString()

/**
 * Orders value per day for the last 30 days: one bar per day, a single series in the brand colour
 * (so no legend; the heading names it). Hovering or focusing a bar shows that day's orders value and
 * order count. Screen readers get the same figures as a table.
 */
export function SalesChart({ days }: { days: DailySales[] }) {
  const [active, setActive] = useState<number | null>(null)
  const max = niceMax(Math.max(0, ...days.map(day => day.revenue)))
  const total = days.reduce((sum, day) => sum + day.revenue, 0)
  const orders = days.reduce((sum, day) => sum + day.orders, 0)
  const shown = active === null ? null : days[active]

  return (
    <div className="sales-chart">
      <div className="sales-chart-head">
        <div>
          <h3>Orders value, last 30 days</h3>
          <p className="sales-chart-sub">{money(total)} from {orders} order{orders === 1 ? '' : 's'} · cancelled orders excluded</p>
        </div>
      </div>

      <div className="sales-plot" onMouseLeave={() => setActive(null)}>
        {/* Recessive gridlines at 0, half and the top of the scale. */}
        <div className="sales-grid" aria-hidden="true">
          {[1, 0.5, 0].map(fraction => (
            <div key={fraction} className="sales-gridline" style={{ bottom: `${fraction * 100}%` }}>
              <span>{fraction === 0 ? '0' : compact(max * fraction)}</span>
            </div>
          ))}
        </div>
        <div className="sales-bars" aria-hidden="true">
          {days.map((day, index) => (
            <div
              key={day.date}
              className={`sales-bar-slot${active === index ? ' active' : ''}`}
              onMouseEnter={() => setActive(index)}
            >
              <div
                className="sales-bar"
                style={{ height: day.revenue > 0 ? `max(2px, ${(day.revenue / max) * 100}%)` : 0, '--i': index } as React.CSSProperties}
              />
            </div>
          ))}
        </div>
        {shown && (
          <div
            className="sales-tooltip"
            style={{ left: `${((active! + 0.5) / days.length) * 100}%` }}
            data-edge={active! < 4 ? 'start' : active! > days.length - 5 ? 'end' : undefined}
          >
            <b>{dayLabel(shown.date, 'long')}</b>
            <span>{money(shown.revenue)}</span>
            <span className="sales-tooltip-muted">{shown.orders} order{shown.orders === 1 ? '' : 's'}</span>
          </div>
        )}
      </div>
      <div className="sales-axis" aria-hidden="true">
        <span>{dayLabel(days[0].date)}</span>
        <span>{dayLabel(days[Math.floor(days.length / 2)].date)}</span>
        <span>{dayLabel(days[days.length - 1].date)}</span>
      </div>

      {/* A table ignores the 1px width of .sr-only, so the hiding goes on a wrapper. */}
      <div className="sr-only">
        <table>
          <caption>Orders value and orders per day, last 30 days</caption>
          <thead><tr><th>Day</th><th>Orders</th><th>Orders value</th></tr></thead>
          <tbody>
            {days.map(day => <tr key={day.date}><td>{dayLabel(day.date, 'long')}</td><td>{day.orders}</td><td>{money(day.revenue)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** The best sellers over the same 30 days, as a ranked list with bars proportional to units sold. */
export function BestSellers({ products }: { products: TopProduct[] }) {
  const most = Math.max(1, ...products.map(product => product.unitsSold))
  return (
    <div className="best-sellers">
      <h3>Best sellers</h3>
      <p className="sales-chart-sub">Units sold, last 30 days</p>
      {products.length === 0 ? (
        <p className="best-sellers-empty">No sales in the last 30 days yet.</p>
      ) : (
        <ol>
          {products.map(product => (
            <li key={product.productId}>
              <div className="best-seller-row">
                <Link href={`/products/${product.productId}`} className="best-seller-name" title={product.name}>{product.name}</Link>
                <span className="best-seller-units">{product.unitsSold}</span>
              </div>
              <div className="best-seller-track" aria-hidden="true">
                <div className="best-seller-bar" style={{ width: `${(product.unitsSold / most) * 100}%` }} />
              </div>
              <div className="best-seller-revenue">{money(product.revenue)}</div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
