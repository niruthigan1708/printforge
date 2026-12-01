import { ORDER_STEPS, type OrderStatus } from '../lib/types'
import { AlertTriangle, Check, XCircle, Clock, CheckCircle2, Cog, Package, Truck, Home } from 'lucide-react'
import type { CSSProperties } from 'react'

const STEP_ICONS: Record<OrderStatus, typeof Clock> = {
  PENDING: Clock,
  CONFIRMED: CheckCircle2,
  PRINTING: Cog,
  READY: Package,
  SHIPPED: Truck,
  DELIVERED: Home,
  CANCELLED: XCircle,
}

/** Customer-facing names for each status. */
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Placed',
  CONFIRMED: 'Confirmed',
  PRINTING: 'Printing',
  READY: 'Quality QC',
  SHIPPED: 'Dispatched',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

/**
 * The order's progress. With `problem` (the customer reported a delivered order as not received)
 * the last step becomes a warning instead of a plain "Delivered", so the tracker never claims the
 * order arrived while that is in question.
 */
export function OrderTracker({ status, problem = false }: { status: OrderStatus; problem?: boolean }) {
  if (status === 'CANCELLED') {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px 20px',
          background: 'var(--accent-red-subtle)',
          border: '1px solid rgba(239, 68, 68, 0.2)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--accent-red-text)',
          fontWeight: 600,
          margin: '24px 0',
        }}
      >
        <XCircle size={20} color="var(--accent-red)" />
        <span>This order has been cancelled and is no longer active.</span>
      </div>
    )
  }

  const currentIndex = ORDER_STEPS.indexOf(status)

  return (
    <div style={{ overflowX: 'auto', padding: '10px 0' }}>
      <ol className="tracker">
        {ORDER_STEPS.map((step, index) => {
          const isDone = index < currentIndex
          const isCurrent = index === currentIndex
          const isProblem = problem && isCurrent && step === 'DELIVERED'
          const Icon = isProblem ? AlertTriangle : STEP_ICONS[step] || Clock

          return (
            <li
              key={step}
              className={`tracker-step ${isDone ? 'done' : ''} ${isCurrent ? 'active done' : ''} ${isProblem ? 'problem' : ''}`}
              // Position in the sequence: the CSS fills the line and lights each dot in turn.
              style={{ '--i': index } as CSSProperties}
            >
              <span className="tracker-dot">
                {isDone && !isProblem ? (
                  <Check size={14} />
                ) : (
                  <Icon size={14} />
                )}
              </span>
              <span className="tracker-label">{isProblem ? 'Not received' : ORDER_STATUS_LABELS[step]}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
