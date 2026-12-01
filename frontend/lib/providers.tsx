'use client'

import { AuthProvider } from './auth-context'
import { CartProvider } from './cart-context'
import { ScrollReveal } from '../components/ScrollReveal'
import { PrintReveal } from '../components/PrintReveal'
import { PageTransition } from '../components/PageTransition'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <CartProvider>
        {children}
        <ScrollReveal />
        <PrintReveal />
        <PageTransition />
      </CartProvider>
    </AuthProvider>
  )
}
