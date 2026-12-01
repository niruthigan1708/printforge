'use client'

import Link from 'next/link'
import { ArrowLeft, ShieldCheck, Truck, ArrowRight, Box } from 'lucide-react'
import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Header } from '../../components/Header'
import { money, type Order } from '../../lib/types'
import { describeCartChanges, useCart } from '../../lib/cart-context'
import { useAuth } from '../../lib/auth-context'
import { api, ApiError } from '../../lib/api'

export default function CheckoutPage() {
  const { items, subtotal, deliveryFee, total, clear, refresh, hasUnavailable } = useCart()
  const [notice, setNotice] = useState('')

  // Never let the customer confirm a total built from stale cart prices.
  useEffect(() => {
    refresh().then(result => setNotice(describeCartChanges(result) ?? '')).catch(() => {})
  }, [refresh])
  const { user, loading } = useAuth()
  const router = useRouter()
  const [order, setOrder] = useState<Order | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    shippingPhone: '',
    shippingAddress: '',
    shippingCity: '',
    shippingPostalCode: '',
  })
  // Null until the customer edits it; until then the recipient defaults to the signed-in user's
  // name. Derived at render, so no effect has to copy the name into state.
  const [editedName, setEditedName] = useState<string | null>(null)
  const shippingName = editedName ?? user?.name ?? ''

  useEffect(() => {
    if (!loading && !user) router.replace('/login?redirect=/checkout')
  }, [loading, user, router])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (total === null || hasUnavailable) return
    setSubmitting(true)
    try {
      const created = await api.post<Order>('/orders', {
        items: items.map(item => ({ productId: item.productId, quantity: item.quantity })),
        ...form,
        shippingName,
        // The server refuses the order if its total differs from the one shown here.
        expectedTotal: total,
      })
      clear()
      setOrder(created)
    } catch (err) {
      // A 409 means prices or stock moved: reload them so the summary shows what would be charged.
      if (err instanceof ApiError && err.status === 409) refresh().then(result => setNotice(describeCartChanges(result) ?? '')).catch(() => {})
      setError(err instanceof ApiError ? err.message : 'Could not place your order. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (order) {
    return (
      <main>
        <Header />
        <section className="shell" style={{ padding: '70px 0 100px' }}>
          <div
            className="form-card"
            style={{
              maxWidth: 680,
              margin: '0 auto',
              padding: '48px 40px',
              textAlign: 'center',
            }}
          >
            {/* A tick that draws itself: the ring, then the check, then the text fades up below. */}
            <svg className="confirm-check" viewBox="0 0 72 72" width="72" height="72" aria-hidden="true">
              <circle className="confirm-check-bg" cx="36" cy="36" r="34" />
              <circle className="confirm-check-ring" cx="36" cy="36" r="32" pathLength={1} />
              <path className="confirm-check-tick" d="M22 37.5 L31.5 47 L50 27" pathLength={1} />
            </svg>

            <div className="eyebrow confirm-rise" style={{ justifyContent: 'center', '--d': 0 } as React.CSSProperties}>
              Order Confirmed · {order.orderNumber}
            </div>
            <h2 className="confirm-rise" style={{ '--d': 1 } as React.CSSProperties}>Your order is in the studio queue!</h2>
            <p className="confirm-rise" style={{ marginTop: 12, color: 'var(--text-secondary)', '--d': 2 } as React.CSSProperties}>
              Thank you for ordering with PrintForge. We have received your order and scheduled the 3D printing pipeline. You will be notified as each stage finishes.
            </p>

            <div
              className="confirm-rise"
              style={{
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '20px',
                margin: '28px 0',
                textAlign: 'left',
                '--d': 3,
              } as React.CSSProperties}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
                <span style={{ color: 'var(--text-muted)' }}>DELIVERY TO:</span>
                <b>{order.shippingName} ({order.shippingPhone})</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
                <span style={{ color: 'var(--text-muted)' }}>ADDRESS:</span>
                <b>{order.shippingAddress}, {order.shippingCity}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <span>Total Payment on Delivery:</span>
                <b style={{ color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)' }}>{money(order.totalAmount)}</b>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 14, justifyContent: 'center' }}>
              <Link className="btn btn-primary" href={`/orders/${order.id}`}>
                Track Live Order Pipeline <ArrowRight size={16} />
              </Link>
              <Link className="btn secondary" href="/products">
                Continue Shopping
              </Link>
            </div>
          </div>
        </section>
      </main>
    )
  }

  if (!loading && items.length === 0) {
    return (
      <main>
        <Header />
        <section className="shell" style={{ padding: '80px 0' }}>
          <div className="empty">
            <h2>Your cart is empty.</h2>
            <p style={{ marginTop: 8 }}>Add objects to your cart before proceeding to checkout.</p>
            <Link className="btn btn-primary" style={{ marginTop: 20 }} href="/products">
              Browse Catalog
            </Link>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main>
      <Header />

      <section className="shell page-intro compact" style={{ padding: '50px 0 30px' }}>
        <div className="eyebrow">Checkout · Delivery & Payment</div>
        <h1 className="page-title">
          Finalize your<br />
          <span style={{ color: 'var(--accent-primary)' }}>delivery details.</span>
        </h1>
      </section>

      <section className="shell" style={{ paddingBottom: 100 }}>
        <div className="checkout-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 50 }}>
          {/* Shipping Form */}
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {error && <div className="alert alert-error">{error}</div>}

            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '28px',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: 18,
              }}
            >
              <h3 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Truck size={18} color="var(--accent-primary)" />
                Shipping & Contact Information
              </h3>

              <div className="form-two">
                <label>
                  Full Name
                  <input
                    required
                    placeholder="Recipient's name"
                    maxLength={100}
                    value={shippingName}
                    onChange={e => setEditedName(e.target.value)}
                  />
                </label>
                <label>
                  Phone Number
                  <input
                    required
                    placeholder="07X XXX XXXX"
                    maxLength={30}
                    value={form.shippingPhone}
                    onChange={e => setForm({ ...form, shippingPhone: e.target.value })}
                  />
                </label>
              </div>

              <label>
                Street Address
                <input
                  required
                  placeholder="Apartment, suite, unit, building, street"
                  maxLength={255}
                  value={form.shippingAddress}
                  onChange={e => setForm({ ...form, shippingAddress: e.target.value })}
                />
              </label>

              <div className="form-two">
                <label>
                  City
                  <input
                    required
                    placeholder="e.g. Colombo, Kandy, Galle"
                    maxLength={100}
                    value={form.shippingCity}
                    onChange={e => setForm({ ...form, shippingCity: e.target.value })}
                  />
                </label>
                <label>
                  Postal Code
                  <input
                    required
                    placeholder="e.g. 00100"
                    maxLength={20}
                    value={form.shippingPostalCode}
                    onChange={e => setForm({ ...form, shippingPostalCode: e.target.value })}
                  />
                </label>
              </div>
            </div>

            {/* Payment Method Option */}
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px 28px',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <h3 style={{ fontSize: 18, marginBottom: 12 }}>Payment Method</h3>
              <div
                style={{
                  border: '1px solid var(--accent-primary)',
                  background: 'var(--accent-primary-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <input type="radio" checked readOnly style={{ width: 'auto' }} />
                <div>
                  <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>Cash on Delivery (COD) / Bank Transfer</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Pay in cash upon physical package delivery or via bank transfer after dispatch confirmation.
                  </div>
                </div>
              </div>
            </div>

            {hasUnavailable && (
              <div className="alert alert-error">
                Some items are no longer available. <Link href="/cart">Remove them from your cart</Link> to place the order.
              </div>
            )}
            <button
              className="btn btn-primary"
              type="submit"
              disabled={submitting || total === null || hasUnavailable}
              style={{ padding: '16px 28px', fontSize: 16 }}
            >
              {submitting ? 'Confirming Order…' : 'Place Order & Start 3D Print'} <ArrowRight size={18} />
            </button>
          </form>

          {/* Sticky Order Summary */}
          <aside className="summary">
            <div className="eyebrow">Order Items · {items.length}</div>
            <h2 style={{ fontSize: 22, marginBottom: 16 }}>Summary</h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
              {items.map(item => (
                <div
                  key={item.productId}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}
                >
                  <div>
                    <b>{item.name}</b>
                    <div style={{ color: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}>
                      Qty: {item.quantity} × {money(item.price)}
                    </div>
                  </div>
                  <strong style={{ fontFamily: 'var(--font-mono)' }}>{money(item.price * item.quantity)}</strong>
                </div>
              ))}
            </div>

            <div className="summary-line">
              <span>Subtotal</span>
              <b>{money(subtotal)}</b>
            </div>
            <div className="summary-line">
              <span>Delivery</span>
              <b>{deliveryFee === null ? '—' : deliveryFee === 0 ? <span style={{ color: 'var(--accent-emerald)' }}>FREE</span> : money(deliveryFee)}</b>
            </div>
            <div className="summary-total">
              <span>Total</span>
              <span style={{ color: 'var(--accent-primary)' }}>{total === null ? '—' : money(total)}</span>
            </div>
            {notice && <div className="alert alert-success" style={{ marginTop: 12 }}>{notice}</div>}

            <Link href="/cart" className="section-note" style={{ justifyContent: 'center', display: 'flex' }}>
              <ArrowLeft size={14} /> Back to Edit Cart
            </Link>
          </aside>
        </div>
      </section>
    </main>
  )
}
