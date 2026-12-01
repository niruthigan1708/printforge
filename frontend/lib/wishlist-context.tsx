'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { useAuth } from './auth-context'

type WishlistContextValue = {
  /** Whether this product is saved. Always false when signed out. */
  isSaved: (productId: number) => boolean
  count: number
  /** True once the signed-in customer's saved list has loaded. */
  ready: boolean
  /** Saves or removes a product. Updates at once and puts it back if the server refuses. */
  setSaved: (productId: number, saved: boolean) => Promise<void>
}

const WishlistContext = createContext<WishlistContextValue>({
  isSaved: () => false,
  count: 0,
  ready: false,
  setSaved: async () => {},
})

/**
 * The signed-in customer's saved product ids, for the hearts across the shop. The list itself lives
 * on the account (GET /wishlist/ids), so it follows the customer between devices.
 */
export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  // Keyed by user, so after logging out (or in as someone else) the old hearts are never shown.
  const [loaded, setLoaded] = useState<{ userId: number; ids: number[] } | null>(null)
  const ids = useMemo(() => (user && loaded?.userId === user.id ? loaded.ids : []), [user, loaded])

  useEffect(() => {
    if (!user) return
    let stale = false
    api.get<number[]>('/wishlist/ids')
      .then(result => { if (!stale) setLoaded({ userId: user.id, ids: result }) })
      .catch(() => { if (!stale) setLoaded({ userId: user.id, ids: [] }) })
    return () => { stale = true }
  }, [user])

  const setSaved = useCallback(async (productId: number, saved: boolean) => {
    if (!user) return
    const update = (add: boolean) => setLoaded(current => {
      const base = current?.userId === user.id ? current.ids : []
      const without = base.filter(id => id !== productId)
      return { userId: user.id, ids: add ? [productId, ...without] : without }
    })
    update(saved)
    try {
      if (saved) await api.put(`/wishlist/${productId}`)
      else await api.del(`/wishlist/${productId}`)
    } catch (err) {
      update(!saved)
      throw err
    }
  }, [user])

  const value = useMemo<WishlistContextValue>(() => {
    const set = new Set(ids)
    return { isSaved: id => set.has(id), count: ids.length, ready: !!user && loaded?.userId === user.id, setSaved }
  }, [ids, setSaved, user, loaded])

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export const useWishlist = () => useContext(WishlistContext)
