'use client'

import { AuthProvider } from './auth-context'
import { CartProvider } from './cart-context'
import { WishlistProvider } from './wishlist-context'
import { ScrollReveal } from '../components/ScrollReveal'
import { PageTransition } from '../components/PageTransition'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          {children}
          <ScrollReveal />
          <PageTransition />
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  )
}
