'use client'

import type { PointerEvent } from 'react'
import Link from 'next/link'
import { Plus, Check, Layers } from 'lucide-react'
import { money, type Product } from '../lib/types'
import { placeholderImage } from '../lib/placeholder'
import { productImageUrl } from '../lib/api'
import { flyToCart } from '../lib/fly-to-cart'
import { RatingSummary } from './Stars'
import { WishlistButton } from './WishlistButton'

/** Strongest lean, in degrees, when the pointer is at the card's edge. */
const MAX_TILT = 12

/**
 * Leans the card towards the pointer. Only for a real mouse or trackpad (touch has no hover) and
 * never with reduced motion. Writes CSS variables straight to the element instead of React state,
 * so moving the mouse does not re-render anything; the CSS turns them into the rotation and glare.
 */
function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const card = event.currentTarget
  const box = card.getBoundingClientRect()
  const px = (event.clientX - box.left) / box.width   // 0 at the left edge, 1 at the right
  const py = (event.clientY - box.top) / box.height   // 0 at the top, 1 at the bottom
  card.style.setProperty('--tilt-x', `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`)
  card.style.setProperty('--tilt-y', `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`)
  card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`)
  card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`)
}

function untilt(event: PointerEvent<HTMLElement>) {
  const card = event.currentTarget
  for (const name of ['--tilt-x', '--tilt-y', '--glare-x', '--glare-y']) card.style.removeProperty(name)
}

export function ProductCard({ product, onAdd }: { product: Product; onAdd: (product: Product) => void }) {
  const outOfStock = product.stockQuantity <= 0
  const isLowStock = !outOfStock && product.stockQuantity <= 5

  return (
    <article className="product-card" onPointerMove={tilt} onPointerLeave={untilt}>
      <Link href={`/products/${product.id}`} className="product-image" aria-label={product.name}>
        <img
          src={productImageUrl(product.id, product.imageVersion)}
          alt={product.name}
          loading="lazy"
          onError={e => {
            e.currentTarget.onerror = null
            e.currentTarget.src = placeholderImage(product.name, product.id)
          }}
        />
        {outOfStock && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(15, 17, 23, 0.65)',
              backdropFilter: 'blur(4px)',
              display: 'grid',
              placeItems: 'center',
              color: '#FFFFFF',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Out of Stock
          </div>
        )}
      </Link>

      <WishlistButton productId={product.id} productName={product.name} />

      <div className="product-meta">
        <div className="product-category-row">
          <span className="product-category">{product.category}</span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Layers size={11} /> {product.material}
          </span>
        </div>

        <Link href={`/products/${product.id}`} className="product-name" title={product.name}>
          {product.name}
        </Link>

        <RatingSummary average={product.averageRating} count={product.reviewCount} size={12} />

        <div style={{ margin: '6px 0 12px' }}>
          {outOfStock ? (
            <span className="badge badge-red">
              <span className="badge-dot" /> Out of stock
            </span>
          ) : isLowStock ? (
            <span className="badge badge-orange">
              <span className="badge-dot" /> Only {product.stockQuantity} left
            </span>
          ) : (
            <span className="badge badge-green">
              <span className="badge-dot" /> In stock
            </span>
          )}
        </div>

        <div className="product-bottom">
          <span className="price">{money(product.price)}</span>
          <button
            className="add-btn"
            aria-label={`Add ${product.name} to cart`}
            disabled={outOfStock}
            onClick={e => {
              e.preventDefault()
              onAdd(product)
              flyToCart(e.currentTarget.closest('.product-card')?.querySelector<HTMLImageElement>('.product-image img'))
            }}
            title={outOfStock ? 'Out of stock' : 'Add to cart'}
          >
            <Plus size={18} />
          </button>
        </div>
      </div>
    </article>
  )
}
