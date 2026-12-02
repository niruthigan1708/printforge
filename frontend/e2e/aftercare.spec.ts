import { expect, test, type Page } from '@playwright/test'
import { ADMIN, CUSTOMER, failOnBrowserErrors, login, unique } from './support'

async function placeOrder(page: Page): Promise<string> {
  await page.goto('/products/2')
  await page.getByRole('button', { name: /Add to Cart/ }).click()
  await page.goto('/cart')
  await page.getByRole('link', { name: /Proceed to Checkout/ }).click()
  await page.getByPlaceholder('07X XXX XXXX').fill('0771234567')
  await page.getByPlaceholder('Apartment, suite, unit, building, street').fill('12 Lake Road')
  await page.getByPlaceholder('e.g. Colombo, Kandy, Galle').fill('Colombo')
  await page.getByPlaceholder('e.g. 00100').fill('00300')
  await page.getByRole('button', { name: /Place Order/ }).click()
  const confirmation = page.getByText(/Order Confirmed · PF-\d+/)
  await expect(confirmation).toBeVisible()
  return (await confirmation.textContent())!.match(/PF-\d+/)![0]
}

async function setStatus(admin: Page, status: string, tracking?: string) {
  await admin.getByLabel('New status').selectOption(status)
  if (tracking) await admin.getByLabel('Tracking number').fill(tracking)
  await admin.getByRole('button', { name: 'Update status' }).click()
  await admin.getByRole('button', { name: `Move to ${status}` }).click()
  await expect(admin.getByText(`updated to ${status}`)).toBeVisible()
}

test('a lost order is sent again, then rated, and its product reviewed and moderated', async ({ browser }) => {
  // A long journey across two browsers and many pages.
  test.setTimeout(180_000)
  const customer = await (await browser.newContext()).newPage()
  const admin = await (await browser.newContext()).newPage()
  const customerErrors = failOnBrowserErrors(customer)
  const adminErrors = failOnBrowserErrors(admin)
  await login(customer, CUSTOMER)
  await login(admin, ADMIN)

  const orderNumber = await placeOrder(customer)
  const firstTracking = unique('LK').toUpperCase()
  const secondTracking = unique('LK').toUpperCase()

  // The admin opens the order from the list with the View button, ships and delivers it.
  await admin.goto('/admin/orders')
  await admin.getByRole('link', { name: `View order ${orderNumber}` }).click()
  await expect(admin.getByRole('heading', { name: orderNumber })).toBeVisible()
  await setStatus(admin, 'SHIPPED', firstTracking)
  await setStatus(admin, 'DELIVERED')

  // The customer reports it missing; the tracker no longer claims it was delivered.
  await customer.goto('/orders')
  await customer.getByRole('link', { name: orderNumber }).first().click()
  await customer.getByRole('button', { name: "I haven't received it" }).click()
  await customer.getByRole('button', { name: 'Report problem' }).click()
  await expect(customer.locator('.tracker-step.problem .tracker-label')).toHaveText('Not received')

  // The admin finds it under "Delivery problems" and sends it again.
  await admin.goto('/admin/orders')
  await admin.getByLabel('Filter orders').selectOption('PROBLEMS')
  const row = admin.getByRole('row', { name: new RegExp(orderNumber) })
  await expect(row.getByText('Not received')).toBeVisible()
  await expect(admin.locator('tbody tr .issue-flag')).toHaveCount(await admin.locator('tbody tr').count())
  await row.getByRole('link', { name: `View order ${orderNumber}` }).click()
  await admin.getByLabel('New tracking number').fill(secondTracking)
  await admin.getByLabel(/Message to the customer/).fill('Sorry, the courier lost the first parcel.')
  await admin.getByRole('button', { name: 'Send again' }).click()
  await admin.getByRole('button', { name: 'Yes, send it again' }).click()
  await expect(admin.getByText(`Order ${orderNumber} sent again`)).toBeVisible()
  await expect(admin.locator('.tracking-number', { hasText: secondTracking })).toBeVisible()

  // The customer sees the new shipment and the studio's message.
  await customer.reload()
  await expect(customer.locator('.tracking-number', { hasText: secondTracking })).toBeVisible()
  await expect(customer.getByText('Studio: Sorry, the courier lost the first parcel.')).toBeVisible()
  await expect(customer.locator('.tracker-step.problem')).toHaveCount(0)
  await expect(customer.getByText('Order sent again')).toBeVisible()

  // Delivered again; the customer confirms and rates the order.
  await setStatus(admin, 'DELIVERED')
  await customer.reload()
  await customer.getByRole('button', { name: 'Yes, I received it' }).click()
  await customer.getByRole('button', { name: 'Confirm receipt' }).click()
  await customer.getByRole('radiogroup', { name: 'Order rating' }).getByRole('radio', { name: '4 stars' }).click()
  await customer.getByLabel('Comment (optional)').fill('Second parcel came quickly.')
  await customer.getByRole('button', { name: 'Send feedback' }).click()
  await expect(customer.getByText('Your rating of this order')).toBeVisible()
  await admin.reload()
  await expect(admin.getByText('Second parcel came quickly.')).toBeVisible()

  // The customer reviews the product from the order page.
  await customer.getByRole('link', { name: 'Review this product' }).first().click()
  await expect(customer.getByRole('heading', { name: 'Customer reviews.' })).toBeVisible()
  // An earlier run may have left a review by this customer: start from a clean slate.
  const deleteOld = customer.getByRole('button', { name: 'Delete' })
  if (await deleteOld.isVisible()) {
    await deleteOld.click()
    await customer.getByRole('button', { name: 'Delete review' }).click()
    await expect(customer.getByRole('button', { name: 'Write a review' })).toBeVisible()
  }
  const reviewText = `Crisp layers and a clean finish ${unique('r')}`
  await customer.getByRole('button', { name: 'Write a review' }).click()
  await customer.getByRole('radiogroup', { name: 'Your rating' }).getByRole('radio', { name: '5 stars' }).click()
  await customer.getByLabel('Your review (optional)').fill(reviewText)
  await customer.getByRole('button', { name: 'Post review' }).click()
  await expect(customer.getByText('Your review', { exact: true })).toBeVisible()
  await expect(customer.locator('.review-list').getByText(reviewText)).toBeVisible()
  await expect(customer.locator('.detail-rating')).toBeVisible()

  // The studio hides the review: it disappears from the shop, and the author sees why.
  await admin.goto('/admin/reviews')
  const reviewRow = admin.getByRole('row', { name: new RegExp(reviewText) })
  await reviewRow.getByRole('button', { name: 'Hide' }).click()
  await expect(reviewRow.getByText('Hidden from the shop')).toBeVisible()
  await customer.reload()
  await expect(customer.locator('.review-list').getByText(reviewText)).toHaveCount(0)
  await expect(customer.getByText('Hidden by the studio')).toBeVisible()

  // Clean up so later runs start the same way.
  await customer.getByRole('button', { name: 'Delete' }).click()
  await customer.getByRole('button', { name: 'Delete review' }).click()
  await expect(customer.getByRole('button', { name: 'Write a review' })).toBeVisible()

  customerErrors()
  adminErrors()
})
