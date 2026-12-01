/**
 * Placeholders shown while a page loads: grey outlines in the shape of the real content, with a
 * soft light sweeping across. The layout appears at once, so the page feels faster than a spinner.
 * Each one is announced to screen readers as a single "Loading …" status; the shapes are hidden.
 */

type Width = number | string

/** One grey bar or block. */
export function Bone({ w = '100%', h = 12, r, style }: { w?: Width; h?: Width; r?: number | string; style?: React.CSSProperties }) {
  return <span className="skeleton" style={{ width: w, height: h, borderRadius: r, ...style }} />
}

function Status({ label, className, style, children }: { label: string; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" className={className} style={style}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" style={{ display: 'contents' }}>{children}</div>
    </div>
  )
}

/** A grid of product-card shapes. */
export function ProductGridSkeleton({ count = 8, label = 'Loading products…' }: { count?: number; label?: string }) {
  return (
    <Status label={label} className="product-grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="product-card skeleton-card">
          <span className="skeleton skeleton-image" />
          <div className="product-meta">
            <Bone w="38%" h={10} />
            <Bone w="82%" h={16} style={{ marginTop: 12 }} />
            <Bone w="46%" h={11} style={{ marginTop: 10 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 22 }}>
              <Bone w="34%" h={18} />
              <Bone w={36} h={36} r={10} />
            </div>
          </div>
        </div>
      ))}
    </Status>
  )
}

/** The product page: photo on the left, name, price and buttons on the right. */
export function ProductDetailSkeleton() {
  return (
    <Status label="Loading product details…" className="shell skeleton-detail">
      <span className="skeleton" style={{ height: 480, borderRadius: 'var(--radius-xl)' }} />
      <div>
        <Bone w="30%" h={11} />
        <Bone w="78%" h={34} style={{ marginTop: 18 }} />
        <Bone w="40%" h={13} style={{ marginTop: 14 }} />
        <Bone w="32%" h={30} style={{ marginTop: 26 }} />
        <Bone h={12} style={{ marginTop: 28 }} />
        <Bone h={12} style={{ marginTop: 10 }} />
        <Bone w="70%" h={12} style={{ marginTop: 10 }} />
        <div style={{ display: 'flex', gap: 12, marginTop: 32 }}>
          <Bone w={120} h={48} r={12} />
          <Bone w="100%" h={48} r={12} />
        </div>
      </div>
    </Status>
  )
}

/** A table: a header row and some body rows. */
export function TableSkeleton({ rows = 6, cols = 5, label = 'Loading…' }: { rows?: number; cols?: number; label?: string }) {
  const widths = ['70%', '85%', '55%', '45%', '60%', '40%', '50%']
  return (
    <Status label={label} className="table-wrap skeleton-table">
      <div className="skeleton-table-row skeleton-table-head" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols }, (_, c) => <Bone key={c} w="50%" h={10} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="skeleton-table-row" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols }, (_, c) => <Bone key={c} w={widths[(r + c) % widths.length]} h={12} />)}
        </div>
      ))}
    </Status>
  )
}

/** A stack of cards, e.g. the order list or an order page. */
export function CardListSkeleton({ count = 3, label = 'Loading…', className }: { count?: number; label?: string; className?: string }) {
  return (
    <Status label={label} className={className} style={{ display: 'grid', gap: 16 }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
            <Bone w="28%" h={16} />
            <Bone w={90} h={22} r={999} />
          </div>
          <Bone w="45%" h={11} style={{ marginTop: 14 }} />
          <Bone w="65%" h={11} style={{ marginTop: 10 }} />
        </div>
      ))}
    </Status>
  )
}

/** The admin dashboard: a row of stat cards above a table. */
export function DashboardSkeleton() {
  return (
    <Status label="Loading studio analytics…">
      <Bone w={110} h={11} />
      <Bone w={200} h={30} style={{ marginTop: 10, marginBottom: 28 }} />
      <div className="dashboard-cards">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="stat-card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <Bone w="55%" h={10} />
              <Bone w={16} h={16} r={4} />
            </div>
            <Bone w="40%" h={26} style={{ marginTop: 14 }} />
          </div>
        ))}
      </div>
      <div className="admin-section">
        <TableSkeleton rows={4} label="Loading recent orders…" />
      </div>
    </Status>
  )
}
