'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Clock, MapPin, PackageCheck, Star, Truck, XCircle } from 'lucide-react'
import { OrderFeedback } from '../../../components/OrderFeedback'
import { Header } from '../../../components/Header'
import { StatusBadge } from '../../../components/StatusBadge'
import { OrderTracker } from '../../../components/OrderTracker'
import { DeliveryPanel } from '../../../components/DeliveryPanel'
import { OrderHistory } from '../../../components/OrderHistory'
import { RequireAuth } from '../../../lib/guards'
import { api, ApiError } from '../../../lib/api'
import { money, type Order } from '../../../lib/types'
import { CardListSkeleton } from '../../../components/Skeleton'
import { InlineConfirm } from '../../../components/InlineConfirm'

function OrderDetail() {
  const params = useParams<{ id: string }>()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const [confirmingCancel, setConfirmingCancel] = useState(false)

  async function cancel() {
    if (!order) return
    setConfirmingCancel(false)
    setCancelling(true)
    setCancelError('')
    try {
      setOrder(await api.put<Order>(`/orders/${order.id}/cancel`))
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Could not cancel this order.')
    } finally {
      setCancelling(false)
    }
  }

  useEffect(() => {
    api.get<Order>(`/orders/${params.id}`)
      .then(setOrder)
      .catch(err => setError(err instanceof ApiError ? err.message : 'Order not found.'))
  }, [params.id])

  if (error) {
    return (
      <main>
        <Header />
        <section className="shell" style={{ paddingBlock: '80px' }}>
          <div className="empty">
            <div className="eyebrow" style={{ justifyContent: 'center' }}>Error</div>
            <h2>{error}</h2>
            <Link className="btn btn-primary" style={{ marginTop: 20 }} href="/orders">
              <ArrowLeft size={16} /> Back to Orders
            </Link>
          </div>
        </section>
      </main>
    )
  }

  if (!order) {
    return (
      <main>
        <Header />
        <CardListSkeleton label="Loading order status…" className="shell section" />
      </main>
    )
  }

  const received = order.receipt === 'CONFIRMED' || order.receipt === 'AUTO'

  return (
    <main>
      <Header />

      <section className="shell page-intro compact" style={{ paddingBlock: '50px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Link href="/orders" className="link-btn">
            <ArrowLeft size={14} /> Back to Orders
          </Link>
        </div>
        <div className="eyebrow">Order Reference · {order.orderNumber}</div>
        <h1 className="page-title">
          Live Production<br />
          <span style={{ color: 'var(--accent-primary)' }}>& Delivery Status.</span>
        </h1>
      </section>

      <section className="shell" style={{ paddingBottom: 100 }}>
        {/* Tracker Card */}
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '28px 32px',
            boxShadow: 'var(--shadow-sm)',
            marginBottom: 36,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
            <div>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Ordered on </span>
              <strong style={{ fontSize: 14 }}>
                {new Date(order.createdAt).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </strong>
            </div>
            <StatusBadge status={order.status} />
          </div>

          <OrderTracker status={order.status} problem={order.issue?.open ?? false} />

          {/* The server decides whether the order can still be cancelled (only while PENDING). */}
          {order.canCancel && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
              {confirmingCancel ? (
                <InlineConfirm
                  danger
                  busy={cancelling}
                  message={<>Cancel order {order.orderNumber}? This cannot be undone.</>}
                  confirmLabel="Yes, cancel order"
                  cancelLabel="Keep order"
                  onConfirm={cancel}
                  onCancel={() => setConfirmingCancel(false)}
                />
              ) : (
                <>
                  <button className="btn secondary" disabled={cancelling} onClick={() => { setCancelError(''); setConfirmingCancel(true) }}>
                    <XCircle size={16} /> Cancel Order
                  </button>
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>You can cancel until the studio confirms your order.</span>
                </>
              )}
            </div>
          )}
          {cancelError && <div className="alert alert-error" style={{ marginTop: 16 }}>{cancelError}</div>}

          <DeliveryPanel order={order} onChange={setOrder} />
          <OrderFeedback order={order} onChange={setOrder} />
        </div>

        {/* Order Details Grid */}
        <div className="checkout-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 40 }}>
          <div>
            <h3 style={{ fontSize: 18, marginBottom: 16 }}>Items in Production ({order.items.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item Description</th>
                    <th>Qty</th>
                    <th>Unit Price</th>
                    <th style={{ textAlign: 'right' }}>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, index) => (
                    <tr key={index}>
                      <td>
                        <Link href={`/products/${item.productId}`} className="item-link"><b>{item.name}</b></Link>
                        {/* Once the order has arrived, invite a review of each product. */}
                        {received && (
                          <div>
                            <Link href={`/products/${item.productId}#reviews`} className="link-btn review-link">
                              <Star size={12} /> Review this product
                            </Link>
                          </div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{item.quantity}</td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{money(item.unitPrice)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, textAlign: 'right' }}>
                        {money(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shipping & Payment Card */}
          <aside className="summary">
            <div className="eyebrow">Delivery & Payment</div>
            <h3 style={{ fontSize: 18, margin: '8px 0 16px', display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPin size={18} color="var(--accent-primary)" />
              {order.shippingName}
            </h3>

            <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)', marginBottom: 20 }}>
              {order.shippingAddress}<br />
              {order.shippingCity}, {order.shippingPostalCode}<br />
              Phone: <b>{order.shippingPhone}</b>
            </p>

            <div className="summary-line">
              <span>Items Subtotal</span>
              <b>{money(order.subtotal)}</b>
            </div>
            {order.discountCode && (
              <div className="summary-line discount-line">
                <span>Discount <span className="discount-code-tag">{order.discountCode}</span></span>
                <b>−{money(order.discountAmount)}</b>
              </div>
            )}
            <div className="summary-line">
              <span>Delivery Fee</span>
              <b>{order.deliveryFee === 0 ? <span style={{ color: 'var(--accent-emerald)' }}>FREE</span> : money(order.deliveryFee)}</b>
            </div>
            <div className="summary-total">
              <span>Total Amount</span>
              <span style={{ color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)' }}>{money(order.totalAmount)}</span>
            </div>

            <div style={{ background: 'var(--bg-subtle)', padding: '12px 16px', borderRadius: 'var(--radius-sm)', fontSize: 12, color: 'var(--text-muted)' }}>
              Payment Mode: <b>Cash on Delivery / Bank Transfer</b>
            </div>
          </aside>
        </div>

        {/* Everything that happened to this order, and who did it. */}
        <div className="history-card" style={{ marginTop: 40 }} data-reveal>
          <h3 style={{ fontSize: 18, marginBottom: 18 }}>Order History</h3>
          <OrderHistory events={order.history} />
        </div>
      </section>
    </main>
  )
}

export default function OrderDetailPage() {
  return (
    <RequireAuth>
      <OrderDetail />
    </RequireAuth>
  )
}
