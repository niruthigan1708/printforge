import { expect, test } from '@playwright/test'
import { ADMIN, CUSTOMER, login } from './support'

const PUBLIC = ['/', '/products', '/products/1', '/cart', '/login', '/register']
const CUSTOMER_PAGES = ['/checkout', '/orders', '/account', '/custom-print', '/wishlist']
const ADMIN_PAGES = ['/admin', '/admin/products', '/admin/products/new', '/admin/categories', '/admin/orders', '/admin/custom-prints', '/admin/discounts']

test.use({ viewport: { width: 360, height: 740 } })

/** Wide content (tables, button rows) must scroll inside its own box, never sideways across the page. */
async function expectNoSidewaysScroll(page: import('@playwright/test').Page, paths: string[]) {
  for (const path of paths) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0)
  }
}

test('pages fit a phone screen for customers', async ({ page }) => {
  await login(page, CUSTOMER)
  await expectNoSidewaysScroll(page, [...PUBLIC, ...CUSTOMER_PAGES])
})

test('admin pages fit a phone screen', async ({ page }) => {
  await login(page, ADMIN)
  await expectNoSidewaysScroll(page, ADMIN_PAGES)
})

/**
 * Regression: sections used to set `padding: 70px 0 80px`-style shorthands, which wiped out the
 * page shell's side padding, so between about 800 and 1350 px wide (most laptops) content touched
 * the window edges. Every shell must keep its side padding.
 */
test('content keeps its side margins on a laptop screen', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  await login(page, CUSTOMER)
  for (const path of ['/', '/products', '/products/1', '/cart', '/orders', '/account', '/custom-print', '/wishlist']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const flush = await page.evaluate(() => Array.from(document.querySelectorAll('.shell'))
      .filter(el => parseFloat(getComputedStyle(el).paddingLeft) < 16 || parseFloat(getComputedStyle(el).paddingRight) < 16)
      .map(el => el.className))
    expect(flush, `${path}: sections without side padding`).toEqual([])
  }
})
