'use client'

import { FormEvent, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { api, ApiError } from '../../../lib/api'
import { money, type DiscountCode, type Page } from '../../../lib/types'
import { Pagination } from '../../../components/Pagination'
import { TableSkeleton } from '../../../components/Skeleton'
import { flashRow } from '../../../lib/flash-row'

const EMPTY = { code: '', type: 'PERCENT' as DiscountCode['type'], value: '', minSubtotal: '', expiresOn: '', maxUses: '', oncePerCustomer: true }

const date = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })

function describe(code: DiscountCode) {
  return code.type === 'PERCENT' ? `${code.value}% off` : `${money(code.value)} off`
}

/** Why a code does or does not work right now, for the status column. */
function state(code: DiscountCode): { label: string; tone: string } {
  if (!code.active) return { label: 'Switched off', tone: 'badge-neutral' }
  if (code.expired) return { label: 'Expired', tone: 'badge-red' }
  if (code.maxUses != null && code.usedCount >= code.maxUses) return { label: 'Used up', tone: 'badge-orange' }
  return { label: 'Active', tone: 'badge-green' }
}

/**
 * Discount codes customers enter at checkout. Codes come off the items, never the delivery fee.
 * They are switched off rather than deleted, so orders that used them keep their record.
 */
export default function AdminDiscountsPage() {
  const [codes, setCodes] = useState<DiscountCode[]>([])
  const [pageInfo, setPageInfo] = useState<Page<DiscountCode> | null>(null)
  const [pageNumber, setPageNumber] = useState(0)
  const [reloadToken, setReloadToken] = useState(0)
  const query = `${pageNumber}:${reloadToken}`
  const [finishedQuery, setFinishedQuery] = useState<string | null>(null)
  const loading = finishedQuery !== query
  const [draft, setDraft] = useState(EMPTY)
  const [creating, setCreating] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let stale = false
    api.get<Page<DiscountCode>>(`/admin/discount-codes?page=${pageNumber}&size=20`)
      .then(result => { if (!stale) { setPageInfo(result); setCodes(result.content) } })
      .catch(err => { if (!stale) setError(err instanceof ApiError ? err.message : 'Could not load discount codes.') })
      .finally(() => { if (!stale) setFinishedQuery(query) })
    return () => { stale = true }
  }, [pageNumber, query])

  async function create(event: FormEvent) {
    event.preventDefault()
    setCreating(true)
    setError('')
    try {
      const created = await api.post<DiscountCode>('/admin/discount-codes', {
        code: draft.code.trim(),
        type: draft.type,
        value: Number(draft.value),
        minSubtotal: draft.minSubtotal ? Number(draft.minSubtotal) : null,
        expiresOn: draft.expiresOn || null,
        maxUses: draft.maxUses ? Number(draft.maxUses) : null,
        oncePerCustomer: draft.oncePerCustomer,
      })
      setDraft(EMPTY)
      setNotice(`Discount code ${created.code} created.`)
      setTimeout(() => setNotice(''), 3000)
      setPageNumber(0)
      setReloadToken(t => t + 1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the discount code.')
    } finally {
      setCreating(false)
    }
  }

  async function setActive(code: DiscountCode, active: boolean) {
    setBusyId(code.id)
    setError('')
    try {
      const updated = await api.put<DiscountCode>(`/admin/discount-codes/${code.id}/active`, { active })
      setCodes(current => current.map(item => (item.id === code.id ? updated : item)))
      requestAnimationFrame(() => flashRow(document.querySelector(`tr[data-code-id="${code.id}"]`), active ? '--accent-emerald' : '--text-muted'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update this discount code.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <div style={{ marginBottom: 28 }}>
        <div className="eyebrow">Promotions</div>
        <h1 className="admin-title" style={{ margin: 0 }}>Discount Codes</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '8px 0 0' }}>
          Codes take money off the items, never the delivery fee. A cancelled order gives its use back.
        </p>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <form className="form-card discount-admin-form" onSubmit={create} style={{ maxWidth: 'none', marginBottom: 28 }}>
        <label>
          Code
          <input required maxLength={30} pattern="[A-Za-z0-9_\-]{3,30}" title="3 to 30 letters, numbers, dashes or underscores"
            placeholder="e.g. WELCOME10" value={draft.code} onChange={e => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
        </label>
        <label>
          Type
          <select aria-label="Discount type" value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as DiscountCode['type'] })}>
            <option value="PERCENT">Percentage off</option>
            <option value="AMOUNT">Fixed amount off (Rs.)</option>
          </select>
        </label>
        <label>
          {draft.type === 'PERCENT' ? 'Percent off' : 'Amount off (Rs.)'}
          <input required type="number" min="0.01" max={draft.type === 'PERCENT' ? 100 : undefined} step="0.01"
            placeholder={draft.type === 'PERCENT' ? '10' : '500'} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} />
        </label>
        <label>
          Minimum order (optional)
          <input type="number" min="0" step="0.01" placeholder="Rs." value={draft.minSubtotal} onChange={e => setDraft({ ...draft, minSubtotal: e.target.value })} />
        </label>
        <label>
          Last day (optional)
          <input type="date" value={draft.expiresOn} onChange={e => setDraft({ ...draft, expiresOn: e.target.value })} />
        </label>
        <label>
          Total uses (optional)
          <input type="number" min="1" step="1" placeholder="Unlimited" value={draft.maxUses} onChange={e => setDraft({ ...draft, maxUses: e.target.value })} />
        </label>
        <label className="discount-checkbox">
          <input type="checkbox" checked={draft.oncePerCustomer} onChange={e => setDraft({ ...draft, oncePerCustomer: e.target.checked })} />
          Once per customer
        </label>
        <button className="btn btn-primary" type="submit" disabled={creating}>
          <Plus size={16} /> {creating ? 'Creating…' : 'Create code'}
        </button>
      </form>

      {loading ? (
        <TableSkeleton rows={4} cols={6} label="Loading discount codes…" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Limits</th>
                <th>Used</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="stagger-rows">
              {codes.map((code, index) => {
                const { label, tone } = state(code)
                return (
                  <tr key={code.id} data-code-id={code.id} style={{ '--i': index } as React.CSSProperties}>
                    <td><span className="discount-code-tag">{code.code}</span></td>
                    <td><b>{describe(code)}</b></td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {code.minSubtotal != null && <div>Orders from {money(code.minSubtotal)}</div>}
                      {code.expiresOn && <div>Until {date(code.expiresOn)}</div>}
                      {code.oncePerCustomer && <div>Once per customer</div>}
                      {code.minSubtotal == null && !code.expiresOn && !code.oncePerCustomer && <div>None</div>}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{code.usedCount}{code.maxUses != null ? ` / ${code.maxUses}` : ''}</td>
                    <td><span className={`badge ${tone}`}><span className="badge-dot" />{label}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn secondary btn-sm" disabled={busyId === code.id} onClick={() => setActive(code, !code.active)}
                        aria-label={`${code.active ? 'Switch off' : 'Switch on'} ${code.code}`}>
                        {code.active ? 'Switch off' : 'Switch on'}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {codes.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: 36 }}>No discount codes yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={pageInfo} onChange={setPageNumber} />
    </>
  )
}
