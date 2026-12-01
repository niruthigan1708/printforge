'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react'
import { api, productImageUrl, productPhotoUrl } from '../lib/api'
import { placeholderImage } from '../lib/placeholder'
import type { Product, ProductPhoto } from '../lib/types'

/**
 * The product page's photos: the main photo, then the studio's extra photos as thumbnails.
 * Clicking the big photo opens it full screen, where the arrow keys (or buttons, or a swipe) move
 * between photos and Escape closes it. With no extra photos it looks exactly like a single photo.
 */
export function ProductGallery({ product, outOfStock }: { product: Product; outOfStock: boolean }) {
  const [photos, setPhotos] = useState<ProductPhoto[]>([])
  const [index, setIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)

  useEffect(() => {
    let stale = false
    api.get<ProductPhoto[]>(`/products/${product.id}/photos`)
      .then(result => { if (!stale) setPhotos(result) })
      .catch(() => {}) // the main photo alone is fine
    return () => { stale = true }
  }, [product.id])

  const sources = [
    productImageUrl(product.id, product.imageVersion),
    ...photos.map(photo => productPhotoUrl(product.id, photo.id)),
  ]
  // A photo removed while the page was open must not leave the index pointing past the end.
  const current = Math.min(index, sources.length - 1)
  const fallback = (event: React.SyntheticEvent<HTMLImageElement>) => {
    event.currentTarget.onerror = null
    event.currentTarget.src = placeholderImage(product.name, product.id)
  }

  return (
    <div data-reveal>
      <div className="detail-media">
        <button type="button" className="gallery-main" onClick={() => setZoomed(true)} aria-label={`Enlarge photo ${current + 1} of ${sources.length}`}>
          <img src={sources[current]} alt={product.name} onError={current === 0 ? fallback : undefined} />
          <span className="gallery-zoom-hint" aria-hidden="true"><ZoomIn size={16} /></span>
        </button>
        {outOfStock && <div className="gallery-out-of-stock">Out of Stock</div>}
      </div>

      {sources.length > 1 && (
        <div className="gallery-thumbs" role="group" aria-label="Product photos">
          {sources.map((src, i) => (
            <button
              key={src}
              type="button"
              className={`gallery-thumb${i === current ? ' active' : ''}`}
              aria-label={`Show photo ${i + 1} of ${sources.length}`}
              aria-current={i === current}
              onClick={() => setIndex(i)}
            >
              <img src={src} alt="" loading="lazy" onError={i === 0 ? fallback : undefined} />
            </button>
          ))}
        </div>
      )}

      {zoomed && (
        <Lightbox
          sources={sources}
          index={current}
          name={product.name}
          onIndex={setIndex}
          onClose={() => setZoomed(false)}
        />
      )}
    </div>
  )
}

/** A full-screen view of the photos. A dialog: focus moves into it, Escape and the backdrop close it. */
function Lightbox({ sources, index, name, onIndex, onClose }: {
  sources: string[]
  index: number
  name: string
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const touchStart = useRef<number | null>(null)
  const count = sources.length
  const go = useCallback((step: number) => onIndex((index + step + count) % count), [index, count, onIndex])

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    // Stop the page behind from scrolling while the photo is open.
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'ArrowRight' && count > 1) go(1)
      else if (event.key === 'ArrowLeft' && count > 1) go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose, count])

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${name}, photo ${index + 1} of ${count}`}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onTouchStart={event => { touchStart.current = event.touches[0].clientX }}
      onTouchEnd={event => {
        if (touchStart.current === null || count < 2) return
        const dx = event.changedTouches[0].clientX - touchStart.current
        touchStart.current = null
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
      }}
    >
      <button ref={closeRef} type="button" className="lightbox-btn lightbox-close" onClick={onClose} aria-label="Close photo">
        <X size={22} />
      </button>
      {count > 1 && (
        <button type="button" className="lightbox-btn lightbox-prev" onClick={() => go(-1)} aria-label="Previous photo">
          <ChevronLeft size={26} />
        </button>
      )}
      {/* Keyed so each photo fades in as it is shown. */}
      <img key={sources[index]} className="lightbox-img" src={sources[index]} alt={`${name}, photo ${index + 1} of ${count}`} />
      {count > 1 && (
        <button type="button" className="lightbox-btn lightbox-next" onClick={() => go(1)} aria-label="Next photo">
          <ChevronRight size={26} />
        </button>
      )}
      {count > 1 && <div className="lightbox-count" aria-hidden="true">{index + 1} / {count}</div>}
    </div>
  )
}
