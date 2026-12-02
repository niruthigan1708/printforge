import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

export const API_URL = process.env.E2E_API_URL || 'http://localhost:8080/api'

export const CUSTOMER = { email: 'customer@printforge.com', password: 'Customer@12345' }
export const ADMIN = { email: 'admin@printforge.com', password: 'Admin@12345' }

/** A value no other test run has used, for emails and names. */
export const unique = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Signs in through the login form, as a user would. */
export async function login(page: Page, user: { email: string; password: string }) {
  await page.goto('/login')
  await page.locator('input[type=email]').fill(user.email)
  await page.locator('input[type=password]').fill(user.password)
  await page.locator('button[type=submit]').click()
  await expect(page).not.toHaveURL(/\/login/)
}

/**
 * Fails the test on any page error, console error (which includes CSP violations) or browser
 * pop-up. The app asks for confirmation on the page itself, never with alert/confirm/prompt.
 */
export function failOnBrowserErrors(page: Page) {
  const problems: string[] = []
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`))
  page.on('dialog', dialog => {
    problems.push(`pop-up: ${dialog.type()} "${dialog.message()}"`)
    dialog.dismiss().catch(() => {})
  })
  page.on('console', message => {
    // Expected 4xx answers (e.g. checking a signed-out session, or a refused discount code) are
    // logged by the browser too.
    if (message.type() === 'error' && !/status of 40[0134]/.test(message.text())) problems.push(`console: ${message.text()}`)
  })
  return () => expect(problems, 'browser errors').toEqual([])
}

/**
 * Where a local Mailpit inbox usually listens; tried when MAILPIT_URL is not set. Both spellings,
 * because Node may resolve localhost to IPv6 first while Mailpit may listen on IPv4 only.
 */
const DEFAULT_MAILPIT_URLS = ['http://127.0.0.1:8025', 'http://localhost:8025']

/** Mailpit's address: MAILPIT_URL, else a Mailpit answering on the default port, else none. */
async function findMailpit(): Promise<string | null> {
  if (process.env.MAILPIT_URL) return process.env.MAILPIT_URL.replace(/\/$/, '')
  for (const url of DEFAULT_MAILPIT_URLS) {
    try {
      const res = await fetch(`${url}/api/v1/info`, { signal: AbortSignal.timeout(1500) })
      if (res.ok) return url
    } catch {
      // not answering here; try the next address
    }
  }
  return null
}

/**
 * The password reset link most recently sent to {@code email}. Looks wherever the API may have put
 * it: a Mailpit inbox (MAILPIT_URL, or found on localhost:8025 without any setting) when the API
 * sends email, and the API's log (BACKEND_LOG points at that file) when SMTP is not configured.
 * Test emails are unique per run, so an older message can never be mistaken for this one.
 */
export async function latestResetLink(email: string): Promise<string> {
  const mailpit = await findMailpit()
  const log = process.env.BACKEND_LOG
  if (!mailpit && !log) {
    throw new Error('Cannot read password reset links: start Mailpit on localhost:8025, or set MAILPIT_URL or BACKEND_LOG')
  }
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    const link = (mailpit ? await fromMailpit(mailpit, email) : null) ?? (log ? fromBackendLog(log, email) : null)
    if (link) return link
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  const looked = [mailpit && `Mailpit at ${mailpit}`, log && `the log ${log}`].filter(Boolean).join(' and ')
  throw new Error(`No password reset link for ${email} arrived (looked in ${looked})`)
}

async function fromMailpit(base: string, email: string): Promise<string | null> {
  const search = await (await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()
  const newest = search.messages?.[0]
  if (!newest) return null
  const message = await (await fetch(`${base}/api/v1/message/${newest.ID}`)).json()
  return (message.Text as string).match(/https?:\/\/\S+\/reset-password\?token=\S+/)?.[0] ?? null
}

function fromBackendLog(path: string, email: string): string | null {
  const log = readFileSync(path, 'utf8')
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matches = Array.from(log.matchAll(new RegExp(`reset link for ${escaped} is logged instead of emailed: (\\S+)`, 'g')))
  return matches.length ? matches[matches.length - 1][1] : null
}
