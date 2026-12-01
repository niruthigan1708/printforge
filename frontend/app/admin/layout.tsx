'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Box, ShoppingBag, Layers, ShieldCheck, Star, Tags, BadgePercent } from 'lucide-react'
import { Header } from '../../components/Header'
import { RequireAdmin } from '../../lib/guards'

const LINKS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/products', label: 'Products', icon: Box },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/custom-prints', label: 'Custom Prints', icon: Layers },
  { href: '/admin/reviews', label: 'Reviews', icon: Star },
  { href: '/admin/discounts', label: 'Discounts', icon: BadgePercent },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <RequireAdmin>
      <Header />
      <div className="admin-shell">
        <nav className="admin-sidebar">
          <div className="admin-sidebar-title">
            STUDIO CONSOLE
          </div>
          {LINKS.map(link => {
            const Icon = link.icon
            const isActive = pathname === link.href || (link.href !== '/admin' && pathname.startsWith(link.href))
            return (
              <Link
                key={link.href}
                href={link.href}
                className={isActive ? 'active' : ''}
              >
                <Icon size={16} />
                <span>{link.label}</span>
              </Link>
            )
          })}
        </nav>
        <main className="admin-main">{children}</main>
      </div>
    </RequireAdmin>
  )
}
