'use client'

import { useEffect, useRef } from 'react'
import { AlertTriangle } from 'lucide-react'

/**
 * Asks "are you sure?" right where the action was clicked, instead of a browser pop-up. Shows
 * the question, any extra fields (children, e.g. a tracking number), and confirm / cancel buttons.
 * The confirm button gets focus, so Enter confirms; Escape cancels.
 */
export function InlineConfirm({ message, confirmLabel, cancelLabel = 'Cancel', danger = false, busy = false, disabled = false, onConfirm, onCancel, children, compact = false }: {
  message: React.ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** Red confirm button, for deleting or cancelling things. */
  danger?: boolean
  busy?: boolean
  /** Confirm is blocked (e.g. a required field in children is still empty). */
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
  children?: React.ReactNode
  /** Tighter layout for small spaces such as a table cell or a photo tile. */
  compact?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Focus the first field if there is one (e.g. the tracking number), otherwise the confirm button.
    const field = box.current?.querySelector<HTMLElement>('input, textarea, select')
    ;(field ?? box.current?.querySelector<HTMLElement>('[data-confirm]'))?.focus()
  }, [])

  return (
    <div
      ref={box}
      className={`inline-confirm${danger ? ' danger' : ''}${compact ? ' compact' : ''}`}
      role="group"
      aria-label="Confirm action"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onCancel() } }}
    >
      <div className="inline-confirm-message">
        <AlertTriangle size={compact ? 13 : 15} aria-hidden="true" />
        <span>{message}</span>
      </div>
      {children}
      <div className="inline-confirm-actions">
        <button type="button" data-confirm className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy || disabled} onClick={onConfirm}>
          {busy ? 'Working…' : confirmLabel}
        </button>
        <button type="button" className="btn secondary btn-sm" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
      </div>
    </div>
  )
}
