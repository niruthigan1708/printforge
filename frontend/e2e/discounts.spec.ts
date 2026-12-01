import { expect, test } from '@playwright/test'
import { acceptDialogs, ADMIN, CUSTOMER, failOnBrowserErrors, login, unique } from './support'

test('the studio creates a discount code, a customer uses it, and a switched-off code stops working', async ({ browser }) => {
  test.setTimeout(120_000)
  const customer = await (await browser.newContext()).newPage()
  const admin = await (await browser.newContext()).newPage()
  const customerErrors = failOnBrowserErrors(customer)
  const adminErrors = failOnBrowserErrors(admin)
  acceptDialogs(customer)
  acceptDialogs(admin)
  await login(customer, CUSTOMER)
  await login(admin, ADMIN)

  // The studio creates a 10% code anyone can use more than once.
  const code = unique('E2E').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30)
  await admin.goto('/admin/discounts')
  await admin.getByLabel('Code').fill(code)
  await admin.getByLabel('Percent off').fill('10')
  await admin.getByLabel('Once per customer').uncheck()
  await admin.getByRole('button', { name: 'Create code' }).click()
  await expect(admin.getByText(`Discount code ${code} created.`)).toBeVisible()
  const row = admin.getByRole('row', { name: new RegExp(code) })
  await expect(row.getByText('Active')).toBeVisible()

  // The customer applies it at checkout (typed in lower case) and sees 10% off the items.
  await customer.goto('/products/2')
  await customer.getByRole('button', { name: /Add to Cart/ }).click()
  await customer.goto('/checkout')
  await customer.getByLabel('Discount code').fill(code.toLowerCase())
  await customer.getByRole('button', { name: 'Apply' }).click()
  await expect(customer.getByText('10% off your items')).toBeVisible()
  await expect(customer.locator('.summary .discount-line')).toBeVisible()

  await customer.getByPlaceholder('07X XXX XXXX').fill('0771234567')
  await customer.getByPlaceholder('Apartment, suite, unit, building, street').fill('12 Lake Road')
  await customer.getByPlaceholder('e.g. Colombo, Kandy, Galle').fill('Colombo')
  await customer.getByPlaceholder('e.g. 00100').fill('00300')
  await customer.getByRole('button', { name: /Place Order/ }).click()
  await expect(customer.getByText(/Order Confirmed · PF-\d+/)).toBeVisible()
  await expect(customer.getByText(`DISCOUNT (${code}):`)).toBeVisible()

  // The studio sees the use, then switches the code off.
  await admin.reload()
  await expect(row.getByRole('cell', { name: '1', exact: true })).toBeVisible()
  await row.getByRole('button', { name: `Switch off ${code}` }).click()
  await expect(row.getByText('Switched off')).toBeVisible()

  // Now it is refused at checkout.
  await customer.goto('/products/2')
  await customer.getByRole('button', { name: /Add to Cart/ }).click()
  await customer.goto('/checkout')
  await customer.getByLabel('Discount code').fill(code)
  await customer.getByRole('button', { name: 'Apply' }).click()
  await expect(customer.getByRole('alert').filter({ hasText: 'This discount code is not valid.' })).toBeVisible()

  customerErrors()
  adminErrors()
})
