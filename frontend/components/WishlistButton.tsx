'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Heart } from 'lucide-react'
import { useAuth } from '../lib/auth-context'
import { useWishlist } from '../lib/wishlist-context'

/**
 * A heart that saves a product for later. Signed-out visitors are sent to log in and come back to
 * the same page. The heart fills at once and pops; if the server refuses, it empties again.
 */
export function WishlistButton({ productId, productName, variant = 'card' }: {
  productId: number
  productName: string
  /** 'card': a round button over a product photo. 'inline': a full button with a label. */
  variant?: 'card' | 'inline'
}) {
  const { user } = useAuth()
  const { isSaved, setSaved } = useWishlist()
  const router = useRouter()
  const pathname = usePathname()
  const saved = isSaved(productId)
  // Bumped on each save so the pop replays.
  const [pops, setPops] = useState(0)
  const [busy, setBusy] = useState(false)

  async function toggle(event: React.MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    if (!user) { router.push(`/login?redirect=${encodeURIComponent(pathname)}`); return }
    if (busy) return
    setBusy(true)
    if (!saved) setPops(p => p + 1)
    try {
      await setSaved(productId, !saved)
    } catch {
      // The heart has already gone back; nothing else to undo.
    } finally {
      setBusy(false)
    }
  }

  const label = saved ? `Remove ${productName} from saved` : `Save ${productName} for later`
  return (
    <button
      type="button"
      className={`wishlist-btn wishlist-${variant}${saved ? ' saved' : ''}`}
      aria-pressed={saved}
      aria-label={label}
      title={saved ? 'Saved' : 'Save for later'}
      onClick={toggle}
    >
      <Heart key={pops} size={variant === 'card' ? 17 : 18} className={pops > 0 && saved ? 'wishlist-pop' : undefined} />
      {variant === 'inline' && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  )
}
