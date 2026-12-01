'use client'

import { FormEvent, useState } from 'react'
import { Smile } from 'lucide-react'
import { StarInput, Stars } from './Stars'
import { api, ApiError } from '../lib/api'
import type { Order } from '../lib/types'

/**
 * The customer's rating of the whole order (delivery, packaging, service), offered once it has
 * arrived. One rating per order; once given it is shown read-only.
 */
export function OrderFeedback({ order, onChange }: { order: Order; onChange: (order: Order) => void }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (order.feedback) {
    return (
      <div className="feedback-card">
        <div className="review-head">
          <Smile size={16} color="var(--accent-primary)" />
          <b>Your rating of this order</b>
          <Stars value={order.feedback.rating} />
        </div>
        {order.feedback.comment && <p className="review-text">{order.feedback.comment}</p>}
        <p className="review-hint" style={{ margin: '6px 0 0' }}>Thank you for your feedback.</p>
      </div>
    )
  }
  if (!order.canGiveFeedback) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (rating < 1) { setError('Choose a star rating.'); return }
    setBusy(true)
    setError('')
    try {
      onChange(await api.put<Order>(`/orders/${order.id}/feedback`, { rating, comment }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send your feedback.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="feedback-card" onSubmit={submit}>
      <div className="review-head">
        <Smile size={16} color="var(--accent-primary)" />
        <b>How was this order?</b>
      </div>
      <p className="review-hint" style={{ margin: '4px 0 10px' }}>Rate the delivery, packaging and service. You can rate each order once.</p>
      <StarInput value={rating} onChange={setRating} label="Order rating" />
      <label style={{ marginTop: 10 }}>
        Comment (optional)
        <textarea rows={2} maxLength={2000} value={comment} onChange={e => setComment(e.target.value)} placeholder="Anything we could do better?" />
      </label>
      <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: 'max-content', marginTop: 10 }}>
        {busy ? 'Sending…' : 'Send feedback'}
      </button>
      {error && <div className="alert alert-error" style={{ marginTop: 12 }}>{error}</div>}
    </form>
  )
}
