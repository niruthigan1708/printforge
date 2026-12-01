import { expect, test, type Page } from '@playwright/test'
import { CUSTOMER, failOnBrowserErrors, login } from './support'

/** The heart for a product on its own page. */
const heart = (page: Page) => page.locator('.wishlist-inline')

/** Makes sure the product on this page starts unsaved, whatever an earlier run left behind. */
async function unsave(page: Page) {
  if ((await heart(page).getAttribute('aria-pressed')) === 'true') {
    await heart(page).click()
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'false')
  }
}

test('a customer saves products, finds them on the saved page, and moves a cart item there', async ({ page }) => {
  const errors = failOnBrowserErrors(page)

  // Signed out, the heart sends you to log in and back to the same product.
  await page.goto('/products/3')
  await heart(page).click()
  await expect(page).toHaveURL(/\/login\?redirect=%2Fproducts%2F3/)

  await login(page, CUSTOMER)
  for (const id of [2, 3]) {
    await page.goto(`/products/${id}`)
    await expect(heart(page)).toBeVisible()
    await unsave(page)
  }

  // Save product 3 from its page; the header shows a count and the saved page lists it.
  await page.goto('/products/3')
  const name = (await page.getByRole('heading', { level: 1 }).textContent())!.trim()
  await heart(page).click()
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('link', { name: 'Saved items' })).toBeVisible()

  await page.goto('/wishlist')
  const card = page.locator('.product-card', { hasText: name })
  await expect(card).toBeVisible()
  // The heart on the card is filled; un-hearting it takes the product off the page.
  const cardHeart = card.getByRole('button', { name: `Remove ${name} from saved` })
  await expect(cardHeart).toHaveAttribute('aria-pressed', 'true')
  await cardHeart.click()
  await expect(card).toHaveCount(0)

  // Save for later from the cart: the item leaves the cart and appears on the saved page.
  await page.goto('/products/2')
  const cartName = (await page.getByRole('heading', { level: 1 }).textContent())!.trim()
  await page.getByRole('button', { name: /Add to Cart/ }).click()
  await page.goto('/cart')
  await page.getByRole('button', { name: `Save ${cartName} for later` }).click()
  await expect(page.getByText(`${cartName} saved for later.`)).toBeVisible()
  await expect(page.getByRole('button', { name: `Remove ${cartName}` })).toHaveCount(0)
  await page.goto('/wishlist')
  await expect(page.locator('.product-card', { hasText: cartName })).toBeVisible()

  // Saved items are kept on the account: they are still there after reloading.
  await page.reload()
  await expect(page.locator('.product-card', { hasText: cartName })).toBeVisible()

  // Clean up so later runs start the same way.
  await page.getByRole('button', { name: `Remove ${cartName} from saved` }).click()
  await expect(page.locator('.product-card', { hasText: cartName })).toHaveCount(0)

  errors()
})
