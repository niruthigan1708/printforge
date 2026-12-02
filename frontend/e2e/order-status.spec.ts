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

test('status changes in the order list are confirmed on the page, never with a pop-up', async ({ browser }) => {
  const customer = await (await browser.newContext()).newPage()
  const admin = await (await browser.newContext()).newPage()
  const adminErrors = failOnBrowserErrors(admin) // a browser pop-up fails the test
  await login(customer, CUSTOMER)
  await login(admin, ADMIN)
  const orderNumber = await placeOrder(customer)

  await admin.goto('/admin/orders')
  const row = admin.getByRole('row', { name: new RegExp(orderNumber) })
  const status = row.getByLabel(`Status of order ${orderNumber}`)

  // Picking a status asks in the row; cancelling leaves the order as it was.
  await status.selectOption('CONFIRMED')
  await expect(row.getByText(`Move ${orderNumber} to CONFIRMED?`)).toBeVisible()
  await row.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(row.getByText(/Move .* to CONFIRMED\?/)).toHaveCount(0)
  await expect(status).toHaveValue('PENDING')

  // Confirming applies it.
  await status.selectOption('CONFIRMED')
  await row.getByRole('button', { name: 'Move to CONFIRMED' }).click()
  await expect(admin.getByText(`Order ${orderNumber} updated to CONFIRMED`)).toBeVisible()
  await expect(status).toHaveValue('CONFIRMED')

  // Shipping asks for the tracking number in the same place, and needs one.
  await status.selectOption('SHIPPED')
  const ship = row.getByRole('button', { name: 'Move to SHIPPED' })
  await expect(ship).toBeDisabled()
  await row.getByLabel('Tracking number').fill(unique('LK').toUpperCase())
  await ship.click()
  await expect(admin.getByText(`Order ${orderNumber} updated to SHIPPED`)).toBeVisible()

  adminErrors()
})
