'use client'

import { ChangeEvent, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from 'lucide-react'
import { api, ApiError, productImageUrl, productPhotoUrl } from '../../lib/api'
import type { Product, ProductPhoto } from '../../lib/types'
import { InlineConfirm } from '../InlineConfirm'

const MAX_PHOTOS = 8

/**
 * The extra photos shown after a product's main photo. Upload several at once (each up to 5MB),
 * move them left or right, or remove them. Every change is saved straight away.
 */
export function ProductPhotosEditor({ product }: { product: Product }) {
  const [photos, setPhotos] = useState<ProductPhoto[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // The admin list also works for archived products.
    api.get<ProductPhoto[]>(`/products/${product.id}/photos/all`)
      .then(setPhotos)
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load the photos.'))
  }, [product.id])

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? [])
    event.target.value = '' // so choosing the same file again still triggers a change
    if (chosen.length === 0) return
    setBusy(true)
    setError('')
    setNotice('')
    let added = 0
    // One at a time, in the order chosen, so the gallery keeps that order and stops cleanly at the limit.
    for (const file of chosen) {
      const form = new FormData()
      form.append('file', file)
      try {
        setPhotos(await api.postForm<ProductPhoto[]>(`/products/${product.id}/photos`, form))
        added++
      } catch (err) {
        setError(`${file.name}: ${err instanceof ApiError ? err.message : 'could not be uploaded.'}`)
        break
      }
    }
    if (added > 0) setNotice(`${added} photo${added === 1 ? '' : 's'} added.`)
    setBusy(false)
  }

  // The photo whose remove button was pressed, waiting for its on-page confirmation.
  const [confirmingId, setConfirmingId] = useState<number | null>(null)

  async function remove(photo: ProductPhoto) {
    setConfirmingId(null)
    setBusy(true)
    setError('')
    try {
      setPhotos(await api.del<ProductPhoto[]>(`/products/${product.id}/photos/${photo.id}`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove the photo.')
    } finally {
      setBusy(false)
    }
  }

  async function move(index: number, step: number) {
    if (!photos) return
    const ids = photos.map(photo => photo.id)
    const [moved] = ids.splice(index, 1)
    ids.splice(index + step, 0, moved)
    setBusy(true)
    setError('')
    try {
      setPhotos(await api.put<ProductPhoto[]>(`/products/${product.id}/photos/order`, { ids }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reorder the photos.')
    } finally {
      setBusy(false)
    }
  }

  const full = photos !== null && photos.length >= MAX_PHOTOS

  return (
    <section className="form-card photo-editor" style={{ maxWidth: 'none' }} aria-labelledby="photo-editor-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 id="photo-editor-title" style={{ fontSize: 18, margin: 0 }}>Gallery photos</h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
            Shown after the main photo on the product page. {photos ? `${photos.length} of ${MAX_PHOTOS}` : ''}
          </p>
        </div>
        <button type="button" className="btn secondary" disabled={busy || full || photos === null} onClick={() => input.current?.click()}>
          <ImagePlus size={16} /> {busy ? 'Saving…' : 'Add photos'}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={upload}
          aria-label="Add gallery photos" />
      </div>

      {error && <div className="alert alert-error" style={{ marginTop: 14 }}>{error}</div>}
      {notice && !error && <div className="alert alert-success" style={{ marginTop: 14 }}>{notice}</div>}

      <div className="photo-editor-grid">
        {/* The main photo, for reference: it is changed in the form above. */}
        <figure className="photo-editor-item" style={{ margin: 0 }}>
          <img src={productImageUrl(product.id, product.imageVersion)} alt={`${product.name}, main photo`} />
          <figcaption className="photo-editor-main">Main photo</figcaption>
        </figure>
        {photos?.map((photo, index) => (
          <figure key={photo.id} className="photo-editor-item" style={{ margin: 0 }}>
            <img src={productPhotoUrl(product.id, photo.id)} alt={`Gallery photo ${index + 1}`} />
            <div className="photo-editor-actions">
              <button type="button" className="icon-btn" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Move photo ${index + 1} earlier`}>
                <ArrowLeft size={14} />
              </button>
              <button type="button" className="icon-btn" disabled={busy} onClick={() => setConfirmingId(photo.id)} aria-label={`Remove photo ${index + 1}`}>
                <Trash2 size={14} />
              </button>
              <button type="button" className="icon-btn" disabled={busy || index === photos.length - 1} onClick={() => move(index, 1)} aria-label={`Move photo ${index + 1} later`}>
                <ArrowRight size={14} />
              </button>
            </div>
            {confirmingId === photo.id && (
              <div style={{ padding: '0 6px 6px' }}>
                <InlineConfirm
                  compact
                  danger
                  busy={busy}
                  message="Remove this photo?"
                  confirmLabel="Remove"
                  onConfirm={() => remove(photo)}
                  onCancel={() => setConfirmingId(null)}
                />
              </div>
            )}
          </figure>
        ))}
      </div>
    </section>
  )
}
