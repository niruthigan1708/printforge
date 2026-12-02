'use client'

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { EyeOff, MessageSquare, Pencil, Trash2 } from 'lucide-react'
import { StarInput, Stars } from './Stars'
import { useAuth } from '../lib/auth-context'
import { useCountUp } from '../lib/count-up'
import { useFlip } from '../lib/flip'
import { api, ApiError } from '../lib/api'
import type { MyReview, Page, Review } from '../lib/types'
import { InlineConfirm } from './InlineConfirm'

const PAGE_SIZE = 5
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })

/** The big average beside the heading. It rolls to the new value when a review changes it. */
function AverageRating({ average, count }: { average: number; count: number }) {
  const shown = useCountUp(average)
  return (
    <div className="reviews-average">
      <span className="reviews-average-value" aria-label={`${average.toFixed(1)} out of 5`}>{shown.toFixed(1)}</span>
      <div>
        <Stars value={average} size={18} />
        <div className="rating-count">{count} review{count === 1 ? '' : 's'}</div>
      </div>
    </div>
  )
}

/**
 * A product's reviews, plus the signed-in customer's own review form. Only customers who received
 * the product may write one (the server decides, via canReview); they can edit or delete it later.
 * Saving or deleting reports the product's new rating to the parent through onRatingChange.
 */
export function ProductReviews({ productId, average, count, onRatingChange }: {
  productId: number
  average: number | null
  count: number
  onRatingChange: () => void
}) {
  const { user, loading: authLoading } = useAuth()
  const [reviews, setReviews] = useState<Review[]>([])
  const [pageInfo, setPageInfo] = useState<Page<Review> | null>(null)
  const [loadedMine, setMine] = useState<MyReview | null>(null)
  // After logging out, forget the previous user's review without an extra render.
  const mine = user ? loadedMine : null
  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  // Posting, editing or deleting moves cards around: they glide to their new places, and new
  // ones (your review, or a page of older ones) drop in from above.
  const sectionRef = useRef<HTMLElement>(null)
  const snapshot = useFlip(sectionRef, [mine, editing, reviews])

  const loadPage = useCallback((page: number) => {
    api.get<Page<Review>>(`/products/${productId}/reviews?page=${page}&size=${PAGE_SIZE}`)
      .then(result => {
        snapshot()
        setPageInfo(result)
        setReviews(current => (page === 0 ? result.content : [...current, ...result.content]))
      })
      .catch(err => setLoadError(err instanceof ApiError ? err.message : 'Could not load reviews.'))
  }, [productId, snapshot])

  useEffect(() => { loadPage(0) }, [loadPage])

  useEffect(() => {
    if (authLoading || !user) return
    api.get<MyReview>(`/products/${productId}/reviews/mine`).then(setMine).catch(() => setMine(null))
  }, [productId, user, authLoading])

  function startEditing() {
    setRating(mine?.review?.rating ?? 0)
    setComment(mine?.review?.comment ?? '')
    setError('')
    snapshot()
    setEditing(true)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (rating < 1) { setError('Choose a star rating.'); return }
    setBusy(true)
    setError('')
    try {
      const saved = await api.put<Review>(`/products/${productId}/reviews/mine`, { rating, comment })
      snapshot()
      setMine({ canReview: true, review: saved })
      setEditing(false)
      loadPage(0)
      onRatingChange()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your review.')
    } finally {
      setBusy(false)
    }
  }

  const [confirmingDelete, setConfirmingDelete] = useState(false)

  async function remove() {
    setConfirmingDelete(false)
    setBusy(true)
    setError('')
    try {
      await api.del(`/products/${productId}/reviews/mine`)
      snapshot()
      setMine(current => (current ? { ...current, review: null } : current))
      setEditing(false)
      loadPage(0)
      onRatingChange()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete your review.')
    } finally {
      setBusy(false)
    }
  }

  const own = mine?.review ?? null
  const hasMore = pageInfo !== null && pageInfo.page + 1 < pageInfo.totalPages

  return (
    <section className="shell section reviews-section" id="reviews" ref={sectionRef}>
      <div className="section-head">
        <div>
          <div className="eyebrow">Verified Buyers</div>
          <h2>Customer reviews.</h2>
        </div>
        {count > 0 && average != null && <AverageRating average={average} count={count} />}
      </div>

      {/* The customer's own review, or the way to write one. */}
      <div className="review-compose">
        {!user && !authLoading && (
          <p className="review-hint">
            <MessageSquare size={15} /> Bought this? <Link href={`/login?redirect=/products/${productId}`}>Log in</Link> to review it.
          </p>
        )}
        {user && mine && !mine.canReview && !own && (
          <p className="review-hint">
            <MessageSquare size={15} /> You can review this product once you have received it. Confirm delivery on your order page first.
          </p>
        )}
        {user && own && !editing && (
          <div className="review-card review-own" data-flip="own">
            <div className="review-head">
              <Stars value={own.rating} />
              <b>Your review</b>
              {own.hidden && <span className="issue-flag"><EyeOff size={11} /> Hidden by the studio</span>}
            </div>
            {own.comment && <p className="review-text">{own.comment}</p>}
            <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
              <button className="btn secondary btn-sm" onClick={startEditing} disabled={busy}><Pencil size={14} /> Edit</button>
              <button className="btn secondary btn-sm" onClick={() => { setError(''); setConfirmingDelete(true) }} disabled={busy || confirmingDelete}><Trash2 size={14} /> Delete</button>
            </div>
            {confirmingDelete && (
              <InlineConfirm
                compact
                danger
                busy={busy}
                message="Delete your review? This cannot be undone."
                confirmLabel="Delete review"
                cancelLabel="Keep it"
                onConfirm={remove}
                onCancel={() => setConfirmingDelete(false)}
              />
            )}
          </div>
        )}
        {user && mine?.canReview && !own && !editing && (
          <button className="btn btn-primary" onClick={startEditing} data-flip="write"><Pencil size={15} /> Write a review</button>
        )}
        {editing && (
          <form className="review-form" onSubmit={save} data-flip="form">
            <StarInput value={rating} onChange={setRating} label="Your rating" />
            <label>
              Your review (optional)
              <textarea rows={3} maxLength={2000} value={comment} onChange={e => setComment(e.target.value)}
                placeholder="How is the print quality, finish and fit?" />
            </label>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : own ? 'Save changes' : 'Post review'}</button>
              <button className="btn secondary" type="button" disabled={busy} onClick={() => { snapshot(); setEditing(false) }}>Cancel</button>
            </div>
          </form>
        )}
        {error && <div className="alert alert-error" style={{ marginTop: 12 }}>{error}</div>}
      </div>

      {loadError && <div className="alert alert-error">{loadError}</div>}
      {pageInfo && reviews.length === 0 && !loadError && <p className="review-hint">No reviews yet.</p>}
      <div className="review-list">
        {reviews.map(review => (
          <article key={review.id} className="review-card" data-flip={`review-${review.id}`}>
            <div className="review-head">
              <Stars value={review.rating} />
              <b>{review.authorName}</b>
              <span className="review-date">{date(review.createdAt)}</span>
            </div>
            {review.comment && <p className="review-text">{review.comment}</p>}
          </article>
        ))}
      </div>
      {hasMore && (
        <button className="btn secondary" style={{ marginTop: 16 }} data-flip="more" onClick={() => loadPage(pageInfo!.page + 1)}>Show more reviews</button>
      )}
    </section>
  )
}

