'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Heart, Sparkles } from 'lucide-react'
import { Header } from '../../components/Header'
import { ProductCard } from '../../components/ProductCard'
import { ProductGridSkeleton } from '../../components/Skeleton'
import { RequireAuth } from '../../lib/guards'
import { api, ApiError } from '../../lib/api'
import { useCart } from '../../lib/cart-context'
import { useWishlist } from '../../lib/wishlist-context'
import type { Product } from '../../lib/types'

/**
 * Everything the customer saved for later, most recent first. Un-hearting a product here takes it
 * off the page straight away; products the studio archived are left out until they return.
 */
function SavedProducts() {
  const { addItem } = useCart()
  const { isSaved, ready } = useWishlist()
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api.get<Product[]>('/wishlist')
      .then(setProducts)
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load your saved items.'))
  }, [])

  // Follow the hearts: a product un-saved on this page (or in another tab's header count) disappears.
  const shown = products && ready ? products.filter(product => isSaved(product.id)) : null

  function addToCart(product: Product) {
    addItem(product)
    setNotice(`${product.name} added to cart`)
    setTimeout(() => setNotice(''), 2400)
  }

  return (
    <main>
      <Header />
      <section className="shell page-intro compact" style={{ paddingBlock: '50px 30px' }}>
        <div className="eyebrow">Saved for later{shown ? ` · ${shown.length} item${shown.length === 1 ? '' : 's'}` : ''}</div>
        <h1 className="page-title">
          Your<br />
          <span style={{ color: 'var(--accent-primary)' }}>saved objects.</span>
        </h1>
      </section>

      <section className="shell" style={{ paddingBottom: 100 }}>
        {error && <div className="alert alert-error">{error}</div>}
        {!shown && !error && <ProductGridSkeleton count={4} label="Loading your saved items…" />}
        {shown && shown.length === 0 && (
          <div className="empty" style={{ padding: '60px 40px' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: 'var(--bg-subtle)', display: 'grid', placeItems: 'center', margin: '0 auto 16px', color: 'var(--text-muted)' }}>
              <Heart size={28} />
            </div>
            <h2>Nothing saved yet.</h2>
            <p style={{ marginTop: 8 }}>Tap the heart on any product to keep it here for later.</p>
            <Link className="btn btn-primary" href="/products" style={{ marginTop: 24 }}>Explore Catalog</Link>
          </div>
        )}
        {shown && shown.length > 0 && (
          <div className="product-grid">
            {shown.map(product => <ProductCard key={product.id} product={product} onAdd={addToCart} />)}
          </div>
        )}
      </section>

      {notice && (
        <div className="toast">
          <Sparkles size={18} color="var(--accent-primary)" />
          <span>{notice}</span>
        </div>
      )}
    </main>
  )
}

export default function WishlistPage() {
  return (
    <RequireAuth>
      <SavedProducts />
    </RequireAuth>
  )
}
