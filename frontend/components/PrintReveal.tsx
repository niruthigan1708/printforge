'use client'

import { useEffect } from 'react'

/** Product photos that "print" in as they scroll into view. */
const SELECTOR = '.product-image img, .detail-media img'

/** How many layers the photo is built from, and how long the whole print takes. */
const LAYERS = 18
const DURATION_MS = 1100
/** Lets the card's own fade-up get going before the print starts. */
const START_DELAY_MS = 120
/** Delay between photos that come into view together (one row of the grid). */
const STAGGER_MS = 90
const MAX_STAGGER_STEPS = 6
/** Never keep a photo hidden for longer than this while waiting for it to download. */
const LOAD_TIMEOUT_MS = 3000

/** The photo is uncovered from the bottom up in visible steps, one layer at a time. */
const PRINT_KEYFRAMES: Keyframe[] = [
  { clipPath: 'inset(100% 0 0 0)' },
  { clipPath: 'inset(0 0 0 0)' },
]
/** The glowing nozzle line rides smoothly up the photo, just ahead of the layers. */
const NOZZLE_KEYFRAMES: Keyframe[] = [
  { top: '100%', opacity: 0 },
  { opacity: 1, offset: 0.08 },
  { opacity: 1, offset: 0.9 },
  { top: '0%', opacity: 0 },
]

/**
 * A layer-by-layer "3D print" reveal for product photos, mounted once for the whole app, built
 * like ScrollReveal: a paused Web Animation holds each photo hidden (it changes no attribute, so
 * hydration is unaffected), and it plays once the photo is on screen and downloaded. A thin
 * nozzle line is added beside the photo while it prints and removed afterwards.
 *
 * Progressive enhancement: without JavaScript, the Web Animations API or with reduced motion,
 * photos just appear. Photos already painted at first load are left alone.
 */
export function PrintReveal() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || typeof Element.prototype.animate !== 'function') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // Keyed by the photo's frame: a photo hidden by its own clip never counts as on screen, so
    // watching the img itself would neither fire the observer nor let lazy loading fetch it.
    const pending = new Map<Element, { img: HTMLImageElement; animation: Animation }>()
    const cleanups = new Set<() => void>()

    function print(img: HTMLImageElement, animation: Animation, delay: number) {
      animation.effect?.updateTiming({ delay })
      animation.play()

      const frame = img.parentElement
      let nozzle: HTMLDivElement | null = null
      if (frame) {
        nozzle = document.createElement('div')
        nozzle.className = 'print-nozzle'
        nozzle.setAttribute('aria-hidden', 'true')
        frame.appendChild(nozzle)
        nozzle.animate(NOZZLE_KEYFRAMES, { duration: DURATION_MS, delay, easing: 'linear', fill: 'both' })
      }
      const done = () => {
        animation.cancel()
        nozzle?.remove()
        cleanups.delete(done)
      }
      cleanups.add(done)
      animation.finished.then(done, done)
    }

    /** Plays once the photo has downloaded (or after a timeout), so the print shows the real image. */
    function whenLoaded(img: HTMLImageElement, run: () => void) {
      if (img.complete && img.naturalWidth > 0) { run(); return }
      let started = false
      const start = () => {
        if (started) return
        started = true
        clearTimeout(timer)
        img.removeEventListener('load', start)
        cleanups.delete(cancel)
        run()
      }
      const cancel = () => { clearTimeout(timer); img.removeEventListener('load', start) }
      // A failed photo swaps to the placeholder, which then fires its own load event.
      img.addEventListener('load', start)
      const timer = setTimeout(start, LOAD_TIMEOUT_MS)
      cleanups.add(cancel)
    }

    const observer = new IntersectionObserver(entries => {
      let step = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const item = pending.get(entry.target)
        observer.unobserve(entry.target)
        pending.delete(entry.target)
        if (!item) continue
        const { img, animation } = item
        // The frame is on screen, so fetch the photo now instead of leaving it to lazy loading.
        if (img.loading === 'lazy') img.loading = 'eager'
        const delay = START_DELAY_MS + Math.min(step++, MAX_STAGGER_STEPS) * STAGGER_MS
        whenLoaded(img, () => print(img, animation, delay))
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.15 })

    const seen = new WeakSet<Element>()
    const viewportHeight = () => window.innerHeight || document.documentElement.clientHeight

    function scan(initial: boolean) {
      document.querySelectorAll<HTMLImageElement>(SELECTOR).forEach(img => {
        const frame = img.parentElement
        if (!frame || seen.has(img) || pending.has(frame)) return
        seen.add(img)
        // Already painted on screen at first load: leave it visible.
        if (initial && img.complete && img.getBoundingClientRect().top < viewportHeight()) return
        const animation = img.animate(PRINT_KEYFRAMES, {
          duration: DURATION_MS,
          easing: `steps(${LAYERS}, end)`,
          fill: 'backwards',
        })
        animation.pause() // held at the first (hidden) frame until it is on screen
        pending.set(frame, { img, animation })
        observer.observe(frame)
      })
    }

    scan(true)

    let queued = false
    const mutations = new MutationObserver(() => {
      if (queued) return
      queued = true
      queueMicrotask(() => { queued = false; scan(false) })
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      mutations.disconnect()
      pending.forEach(({ animation }) => animation.cancel())
      pending.clear()
      cleanups.forEach(cleanup => cleanup())
      cleanups.clear()
    }
  }, [])

  return null
}
