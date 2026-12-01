'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'
import { Stars } from '../../../components/Stars'
import { Pagination } from '../../../components/Pagination'
import { api, ApiError } from '../../../lib/api'
import type { Page, Review } from '../../../lib/types'
import { TableSkeleton } from '../../../components/Skeleton'
import { flashRow } from '../../../lib/flash-row'

const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })

/**
 * Every product review, newest first. Hiding one removes it from the shop and from the product's
 * rating without deleting it; it can be shown again at any time.
 */
export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [pageInfo, setPageInfo] = useState<Page<Review> | null>(null)
  const [pageNumber, setPageNumber] = useState(0)
  const [finishedPage, setFinishedPage] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const loading = finishedPage !== pageNumber

  useEffect(() => {
    let stale = false
    const page = pageNumber
    api.get<Page<Review>>(`/admin/reviews?page=${page}&size=20`)
      .then(result => { if (!stale) { setPageInfo(result); setReviews(result.content) } })
      .catch(err => { if (!stale) setError(err instanceof ApiError ? err.message : 'Could not load reviews.') })
      .finally(() => { if (!stale) setFinishedPage(page) })
    return () => { stale = true }
  }, [pageNumber])

  async function setHidden(review: Review, hidden: boolean) {
    setUpdatingId(review.id)
    setError('')
    try {
      const updated = await api.put<Review>(`/admin/reviews/${review.id}/visibility`, { hidden })
      setReviews(current => current.map(item => (item.id === review.id ? updated : item)))
      requestAnimationFrame(() => flashRow(document.querySelector(`tr[data-review-id="${review.id}"]`), hidden ? '--accent-amber' : '--accent-emerald'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update this review.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <>
      <div style={{ marginBottom: 28 }}>
        <div className="eyebrow">Customer Voice</div>
        <h1 className="admin-title" style={{ margin: 0 }}>Product Reviews</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '8px 0 0' }}>
          Only customers who received a product can review it. Hidden reviews stay saved but are not shown in the shop or counted in ratings.
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <TableSkeleton cols={6} label="Loading reviews…" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Rating & Review</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Visibility</th>
              </tr>
            </thead>
            <tbody className="stagger-rows">
              {reviews.map((review, index) => (
                <tr key={review.id} data-review-id={review.id} className={review.hidden ? 'review-row-hidden' : undefined} style={{ '--i': index } as React.CSSProperties}>
                  <td>
                    <Link href={`/products/${review.productId}`} style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{review.productName}</Link>
                  </td>
                  <td style={{ maxWidth: 380 }}>
                    <Stars value={review.rating} size={13} />
                    <div style={{ fontSize: 13, color: review.comment ? 'var(--text-primary)' : 'var(--text-muted)', marginTop: 4, whiteSpace: 'pre-wrap' }}>
                      {review.comment ?? 'No comment.'}
                    </div>
                  </td>
                  <td>
                    <b>{review.authorName}</b>
                    <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>{review.authorEmail}</div>
                  </td>
                  <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{date(review.createdAt)}</td>
                  <td>
                    {review.hidden ? (
                      <button className="btn secondary btn-sm" disabled={updatingId === review.id} onClick={() => setHidden(review, false)}>
                        <Eye size={14} /> Show
                      </button>
                    ) : (
                      <button className="btn secondary btn-sm" disabled={updatingId === review.id} onClick={() => setHidden(review, true)}>
                        <EyeOff size={14} /> Hide
                      </button>
                    )}
                    {review.hidden && <div className="receipt-state">Hidden from the shop</div>}
                  </td>
                </tr>
              ))}
              {reviews.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '36px' }}>No reviews yet.</td>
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
