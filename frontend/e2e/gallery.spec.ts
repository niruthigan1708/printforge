import { expect, test, type Page } from '@playwright/test'
import { ADMIN, failOnBrowserErrors, login } from './support'

/** A real 1x1 PNG, so the browser can show it. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

/** Removes every gallery photo of the product being edited, so the test starts the same way each run. */
async function clearGallery(admin: Page) {
  const removeButtons = admin.getByRole('button', { name: /^Remove photo/ })
  while (await removeButtons.count() > 0) {
    const before = await removeButtons.count()
    await removeButtons.first().click()
    await admin.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(removeButtons).toHaveCount(before - 1)
  }
}

test('the studio adds gallery photos and shoppers browse them full screen', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage()
  const shopper = await (await browser.newContext()).newPage()
  const adminErrors = failOnBrowserErrors(admin)
  const shopperErrors = failOnBrowserErrors(shopper)
  await login(admin, ADMIN)

  // The studio adds two photos to product 1, then moves the second one first.
  await admin.goto('/admin/products/1/edit')
  await expect(admin.getByRole('heading', { name: 'Gallery photos' })).toBeVisible()
  await expect(admin.getByText(/\d+ of 8/)).toBeVisible()
  await clearGallery(admin)
  await admin.getByLabel('Add gallery photos').setInputFiles([
    { name: 'front.png', mimeType: 'image/png', buffer: PNG },
    { name: 'side.png', mimeType: 'image/png', buffer: PNG },
  ])
  await expect(admin.getByText('2 photos added.')).toBeVisible()
  await expect(admin.getByText('2 of 8')).toBeVisible()
  const firstSrc = await admin.getByRole('img', { name: 'Gallery photo 1' }).getAttribute('src')
  await admin.getByRole('button', { name: 'Move photo 2 earlier' }).click()
  await expect(admin.getByRole('img', { name: 'Gallery photo 2' })).toHaveAttribute('src', firstSrc!)

  // A shopper sees three thumbnails (main photo + two) and switches between them.
  await shopper.goto('/products/1')
  const thumbs = shopper.getByRole('group', { name: 'Product photos' }).getByRole('button')
  await expect(thumbs).toHaveCount(3)
  await thumbs.nth(2).click()
  await expect(thumbs.nth(2)).toHaveAttribute('aria-current', 'true')

  // The big photo opens full screen; arrows move between photos and Escape closes it.
  await shopper.getByRole('button', { name: 'Enlarge photo 3 of 3' }).click()
  const dialog = shopper.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName(/photo 3 of 3/)
  await shopper.keyboard.press('ArrowRight')
  await expect(dialog).toHaveAccessibleName(/photo 1 of 3/)
  await shopper.getByRole('button', { name: 'Previous photo' }).click()
  await expect(dialog).toHaveAccessibleName(/photo 3 of 3/)
  await shopper.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // Clean up so later runs start the same way.
  await clearGallery(admin)
  await expect(admin.getByText('0 of 8')).toBeVisible()

  adminErrors()
  shopperErrors()
})
