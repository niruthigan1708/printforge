'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Eye } from 'lucide-react'
import { StatusBadge } from '../../../components/StatusBadge'
import { Stars } from '../../../components/Stars'
import { api, ApiError } from '../../../lib/api'
import { money, type Order, type OrderStatus, type Page } from '../../../lib/types'
import { Pagination } from '../../../components/Pagination'
import { TableSkeleton } from '../../../components/Skeleton'
import { flashRow } from '../../../lib/flash-row'
import { InlineConfirm } from '../../../components/InlineConfirm'

type Filter = '' | 'PROBLEMS' | OrderStatus

const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All orders' },
  { value: 'PROBLEMS', label: 'Delivery problems' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PRINTING', label: 'Printing' },
  { value: 'READY', label: 'Ready' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

/** What a delivered order's customer has said (or not) about receiving it. */
const RECEIPT_LABELS = {
  AWAITING: 'Awaiting customer',
  CONFIRMED: 'Received',
  AUTO: 'Received (auto)',
} as const


export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  const [pageNumber, setPageNumber] = useState(0)
  const [pageInfo, setPageInfo] = useState<Page<Order> | null>(null)
  const [filter, setFilter] = useState<Filter>('')

  // Loading is derived from which query last finished, so the effect never sets it synchronously.
  const query = `filter=${filter}&page=${pageNumber}&size=20`
  const [finishedQuery, setFinishedQuery] = useState<string | null>(null)
  const loading = finishedQuery !== query

  useEffect(() => {
    let stale = false
    api.get<Page<Order>>(`/admin/orders?${query}`)
      .then(result => { if (!stale) { setPageInfo(result); setOrders(result.content) } })
      .catch(err => { if (!stale) setError(err instanceof ApiError ? err.message : 'Could not load orders.') })
      .finally(() => { if (!stale) setFinishedQuery(query) })
    return () => { stale = true }
  }, [query])

  function changeFilter(next: Filter) {
    setFilter(next)
    setPageNumber(0)
  }

  // A status picked in a row waits here until it is confirmed in that row (orders only move
  // forward, so a mistaken change cannot be undone). Shipping also needs a tracking number.
  const [pending, setPending] = useState<{ orderId: number; status: OrderStatus; tracking: string } | null>(null)

  async function updateStatus(order: Order, status: OrderStatus, tracking?: string) {
    const trackingNumber = status === 'SHIPPED' ? tracking?.trim() : undefined
    if (status === 'SHIPPED' && !trackingNumber) { setError('A tracking number is required to mark an order as shipped.'); return }
    setUpdatingId(order.id)
    setError('')
    try {
      const updated = await api.put<Order>(`/admin/orders/${order.id}/status`, { status, trackingNumber })
      setOrders(current => current.map(item => (item.id === order.id ? updated : item)))
      // Light the row up in its new status's colour once React has painted the change.
      requestAnimationFrame(() => flashRow(document.querySelector(`tr[data-order-id="${order.id}"]`), updated.status))
      setPending(null)
      setNotice(`Order ${order.orderNumber} updated to ${status}`)
      setTimeout(() => setNotice(''), 3000)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update this order status.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <>
      <div style={{ marginBottom: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Studio Production Line</div>
          <h1 className="admin-title" style={{ margin: 0 }}>Orders Management</h1>
        </div>
        <label className="order-filter">
          Show
          <select className="status-select" value={filter} onChange={e => changeFilter(e.target.value as Filter)} aria-label="Filter orders">
            {FILTERS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <TableSkeleton cols={7} label="Loading studio orders…" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order Ref</th>
                <th>Customer Details</th>
                <th>Ordered Date</th>
                <th>Total Value</th>
                <th>Current Status</th>
                <th>Update Pipeline</th>
              </tr>
            </thead>
            {/* Rows come in one after another whenever the filter or page changes (the table is re-mounted). */}
            <tbody className="stagger-rows">
              {orders.map((order, index) => (
                <tr key={order.id} data-order-id={order.id} style={{ '--i': index } as React.CSSProperties}>
                  <td>
                    <Link href={`/admin/orders/${order.id}`} style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-primary)' }}>
                      {order.orderNumber}
                    </Link>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {order.items.length} item{order.items.length > 1 ? 's' : ''}
                    </div>
                  </td>
                  <td>
                    <b>{order.customerName}</b>
                    <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{order.customerEmail}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{order.shippingPhone}</div>
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>
                    {new Date(order.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                    {money(order.totalAmount)}
                  </td>
                  <td>
                    <StatusBadge status={order.status} />
                    {order.issue?.open ? (
                      <div><span className="issue-flag"><AlertTriangle size={11} /> Not received</span></div>
                    ) : order.receipt && (
                      <div className="receipt-state">{RECEIPT_LABELS[order.receipt]}</div>
                    )}
                    {order.feedback && (
                      <div className="receipt-state" title={`Customer rated this order ${order.feedback.rating} of 5`}>
                        <Stars value={order.feedback.rating} size={10} />
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select
                      className="status-select"
                      aria-label={`Status of order ${order.orderNumber}`}
                      value={pending?.orderId === order.id ? pending.status : order.status}
                      disabled={updatingId === order.id || order.nextStatuses.length === 0}
                      onChange={e => {
                        const status = e.target.value as OrderStatus
                        setError('')
                        setPending(status === order.status ? null : { orderId: order.id, status, tracking: '' })
                      }}
                      style={{ minWidth: 140, padding: '8px 12px' }}
                    >
                      {/* Only the current status plus the moves the server allows. */}
                      {[order.status, ...order.nextStatuses].map(status => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    <Link href={`/admin/orders/${order.id}`} className="btn secondary btn-sm" aria-label={`View order ${order.orderNumber}`}>
                      <Eye size={14} /> View
                    </Link>
                    </div>
                    {pending?.orderId === order.id && (
                      <InlineConfirm
                        compact
                        danger={pending.status === 'CANCELLED'}
                        busy={updatingId === order.id}
                        disabled={pending.status === 'SHIPPED' && !pending.tracking.trim()}
                        message={pending.status === 'CANCELLED'
                          ? <>Cancel order {order.orderNumber}? Its items go back to stock. This cannot be undone.</>
                          : <>Move {order.orderNumber} to <b>{pending.status}</b>? Orders cannot move back to an earlier status.</>}
                        confirmLabel={pending.status === 'CANCELLED' ? 'Cancel order' : `Move to ${pending.status}`}
                        cancelLabel={pending.status === 'CANCELLED' ? 'Keep order' : 'Cancel'}
                        onConfirm={() => updateStatus(order, pending.status, pending.tracking)}
                        onCancel={() => setPending(null)}
                      >
                        {pending.status === 'SHIPPED' && (
                          <label>
                            Tracking number
                            <input
                              value={pending.tracking}
                              maxLength={100}
                              placeholder="e.g. LK123456789"
                              onChange={e => setPending({ ...pending, tracking: e.target.value })}
                              onKeyDown={e => { if (e.key === 'Enter' && pending.tracking.trim()) updateStatus(order, pending.status, pending.tracking) }}
                            />
                          </label>
                        )}
                      </InlineConfirm>
                    )}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '36px' }}>
                    {filter ? 'No orders match this filter.' : 'No orders in database.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={pageInfo} onChange={setPageNumber} />
    </>
  )
}
