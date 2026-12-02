'use client'

import Link from 'next/link'
import { ArrowLeft, Minus, Plus, Trash2, ShoppingBag, ShieldCheck, ArrowRight, Truck, Heart } from 'lucide-react'
import { Header } from '../../components/Header'
import { money } from '../../lib/types'
import { useEffect, useState, type MouseEvent } from 'react'
import { describeCartChanges, useCart } from '../../lib/cart-context'
import { useAuth } from '../../lib/auth-context'
import { useWishlist } from '../../lib/wishlist-context'
import { placeholderImage } from '../../lib/placeholder'
import { productImageUrl } from '../../lib/api'

export default function CartPage() {
  const { items, updateQuantity, removeItem, refresh, subtotal, deliveryFee, total, freeDeliveryThreshold, hasUnavailable } = useCart()
  const [notice, setNotice] = useState('')
  // Which way each item's quantity last moved, so its number rolls up or down like an odometer.
  const [direction, setDirection] = useState<Record<number, 'up' | 'down'>>({})

  function changeQuantity(productId: number, quantity: number, dir: 'up' | 'down') {
    setDirection(current => ({ ...current, [productId]: dir }))
    updateQuantity(productId, quantity)
  }

  const { user } = useAuth()
  const { setSaved } = useWishlist()

  function removeRow(event: MouseEvent<HTMLButtonElement>, productId: number) {
    collapseRow(event.currentTarget.closest<HTMLElement>('.cart-row'), productId)
  }

  /** "Save for later": the product goes to the saved list, then leaves the cart the same way. */
  async function saveForLater(event: MouseEvent<HTMLButtonElement>, item: { productId: number; name: string }) {
    const row = event.currentTarget.closest<HTMLElement>('.cart-row')
    try {
      await setSaved(item.productId, true)
      collapseRow(row, item.productId)
      setNotice(`${item.name} saved for later.`)
    } catch {
      setNotice(`Could not save ${item.name} for later. It is still in your cart.`)
    }
  }

  /** The row folds shut and slides away, the rows below close the gap, and only then is it removed. */
  function collapseRow(row: HTMLElement | null, productId: number) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!row || reduced || typeof row.animate !== 'function') { removeItem(productId); return }
    if (row.dataset.removing) return
    row.dataset.removing = 'true'
    const style = getComputedStyle(row)
    row.style.overflow = 'hidden'
    row.style.pointerEvents = 'none'
    row.animate([
      { height: `${row.offsetHeight}px`, paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateX(32px)', offset: 0.45 },
      { height: '0px', paddingTop: '0px', paddingBottom: '0px', borderBottomWidth: '0px', opacity: 0, transform: 'translateX(32px)' },
    ], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
      .finished.then(() => removeItem(productId), () => removeItem(productId))
  }

  // Prices and stock saved in the cart can be days old: re-read them whenever the cart is opened.
  useEffect(() => {
    refresh().then(result => setNotice(describeCartChanges(result) ?? '')).catch(() => {})
  }, [refresh])

  // The threshold comes from the server (it applies it when pricing the order); no bar if it's off.
  const freeShippingProgress = freeDeliveryThreshold ? Math.min(100, Math.round((subtotal / freeDeliveryThreshold) * 100)) : 0
  const remainingForFreeShipping = freeDeliveryThreshold ? Math.max(0, freeDeliveryThreshold - subtotal) : 0

  return (
    <main>
      <Header />

      <section className="shell page-intro compact" style={{ paddingBlock: '50px 30px' }}>
        <div className="eyebrow">Shopping Cart · {items.length} Unique Items</div>
        <h1 className="page-title">
          Review your<br />
          <span style={{ color: 'var(--accent-primary)' }}>selection.</span>
        </h1>
      </section>

      <section className="shell" style={{ paddingBottom: 100 }}>
        <div className="checkout-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 50 }}>
          {/* Cart Items List */}
          <div>
            {notice && <div className="alert alert-success" style={{ marginBottom: 16 }}>{notice}</div>}
            {items.length === 0 ? (
              <div className="empty" style={{ padding: '60px 40px' }}>
                <div
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: '50%',
                    background: 'var(--bg-subtle)',
                    display: 'grid',
                    placeItems: 'center',
                    margin: '0 auto 16px',
                    color: 'var(--text-muted)',
                  }}
                >
                  <ShoppingBag size={28} />
                </div>
                <h2>Your cart is currently empty.</h2>
                <p style={{ marginTop: 8 }}>Discover our collection of precision 3D printed desk & living objects.</p>
                <Link className="btn btn-primary" href="/products" style={{ marginTop: 24 }}>
                  <ArrowLeft size={16} /> Explore Catalog
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {/* Free Delivery Bar */}
                {freeDeliveryThreshold && <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '20px 24px',
                    marginBottom: 24,
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, fontWeight: 600 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Truck size={16} color="var(--accent-primary)" />
                      {remainingForFreeShipping > 0
                        ? `Add ${money(remainingForFreeShipping)} more to qualify for Free Delivery`
                        : '🎉 You have unlocked Free Delivery!'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{freeShippingProgress}%</span>
                  </div>
                  <div className="shipping-bar-wrap">
                    <div className="shipping-bar-fill" style={{ width: `${freeShippingProgress}%` }} />
                  </div>
                </div>}

                {/* Items */}
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '0 24px',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  {items.map(item => (
                    <div className="cart-row" key={item.productId} style={item.unavailable ? { opacity: 0.55 } : undefined}>
                      <div className="cart-thumb">
                        <img
                          src={productImageUrl(item.productId, item.imageVersion)}
                          alt={item.name}
                          onError={e => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = placeholderImage(item.name, item.productId)
                          }}
                        />
                      </div>

                      <div className="cart-info">
                        <Link href={`/products/${item.productId}`} style={{ fontWeight: 700, fontSize: 16 }}>
                          {item.name}
                        </Link>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          {item.category} · {item.material}
                        </span>
                        {item.unavailable ? (
                          <strong style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>No longer available — please remove it</strong>
                        ) : (
                          <strong style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: 'var(--accent-primary)', marginTop: 4 }}>
                            {money(item.price)}
                          </strong>
                        )}
                      </div>

                      {!item.unavailable && <div className="quantity">
                        <button
                          aria-label="Decrease quantity"
                          onClick={() => changeQuantity(item.productId, item.quantity - 1, 'down')}
                        >
                          <Minus size={14} />
                        </button>
                        <span className="odometer" aria-live="polite">
                          <span key={item.quantity} className={direction[item.productId] ? `odometer-${direction[item.productId]}` : undefined}>{item.quantity}</span>
                        </span>
                        <button
                          aria-label="Increase quantity"
                          disabled={item.quantity >= item.stockQuantity}
                          onClick={() => changeQuantity(item.productId, item.quantity + 1, 'up')}
                        >
                          <Plus size={14} />
                        </button>
                      </div>}

                      {user && !item.unavailable && (
                        <button
                          className="icon-btn"
                          aria-label={`Save ${item.name} for later`}
                          onClick={event => saveForLater(event, item)}
                          title="Save for later"
                        >
                          <Heart size={16} />
                        </button>
                      )}
                      <button
                        className="icon-btn"
                        aria-label={`Remove ${item.name}`}
                        onClick={event => removeRow(event, item.productId)}
                        title="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sticky Summary Card */}
          {items.length > 0 && (
            <aside className="summary">
              <div className="eyebrow">Order Summary</div>
              <h2 style={{ fontSize: 24, marginBottom: 20 }}>Ready to fabricate.</h2>

              <div className="summary-line">
                <span style={{ color: 'var(--text-secondary)' }}>Items Subtotal</span>
                <b key={subtotal} className="value-tick">{money(subtotal)}</b>
              </div>
              <div className="summary-line">
                <span style={{ color: 'var(--text-secondary)' }}>Standard Courier Delivery</span>
                <b>{deliveryFee === null ? '—' : deliveryFee === 0 ? <span style={{ color: 'var(--accent-emerald)' }}>FREE</span> : money(deliveryFee)}</b>
              </div>
              <div className="summary-total">
                <span>Total Amount</span>
                <span key={total ?? 'none'} className="value-tick" style={{ color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)' }}>{total === null ? '—' : money(total)}</span>
              </div>

              {hasUnavailable ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center' }}>
                  Remove the items that are no longer available to continue.
                </p>
              ) : (
                <Link
                  className="btn btn-primary"
                  href="/checkout"
                  style={{ width: '100%', padding: '15px 24px', fontSize: 16 }}
                >
                  Proceed to Checkout <ArrowRight size={18} />
                </Link>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, color: 'var(--text-muted)', fontSize: 12, justifyContent: 'center' }}>
                <ShieldCheck size={16} color="var(--accent-emerald)" />
                <span>Cash on Delivery / Bank Transfer available</span>
              </div>
            </aside>
          )}
        </div>
      </section>
    </main>
  )
}
