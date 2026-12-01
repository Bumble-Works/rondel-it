import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

// Runs only in the `pages` project: the production build served from /rondel-it/.
test('the Pages build loads every asset under /rondel-it/ and keeps a task after reload', async ({ page }) => {
  const failed: string[] = []
  page.on('response', response => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`) })
  page.on('requestfailed', request => failed.push(`failed ${request.url()}`))

  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
  const logo = page.locator('img.sidebar-logo')
  await expect(logo).toHaveAttribute('src', '/rondel-it/icon.svg')
  await expect.poll(() => logo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

  const input = page.getByPlaceholder('Add a task')
  await input.fill('Try the demo')
  await input.press('Enter')
  await expect(page.locator('.task-row', { hasText: 'Try the demo' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.task-row', { hasText: 'Try the demo' })).toBeVisible()
  expect(failed).toEqual([])
})

test('the Pages build downloads a backup from Settings', async ({ page }) => {
  await page.goto('./')
  const input = page.getByPlaceholder('Add a task')
  await input.fill('Keep a copy')
  await input.press('Enter')
  await page.getByRole('button', { name: 'Settings' }).click()

  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const download = await downloaded
  expect(download.suggestedFilename()).toMatch(/^rondel-backup-.+\.json$/)
  const backup = JSON.parse(await readFile((await download.path())!, 'utf8')) as { format: string; version: number }
  expect(backup).toMatchObject({ format: 'rondel-it-backup', version: 1 })
  expect(JSON.stringify(backup)).toContain('Keep a copy')
})

test('the Pages build imports an exported backup into empty storage', async ({ page }) => {
  await page.goto('./')
  const input = page.getByPlaceholder('Add a task')
  await input.fill('Bring me back')
  await input.press('Enter')
  await expect(page.getByText('Bring me back')).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()

  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export backup' }).click()
  const file = (await (await downloaded).path())!

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByText('Bring me back')).toHaveCount(0)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel(/Import a backup/).setInputFiles(file)
  await expect(page.getByText('Backup checked.')).toBeVisible()
  await page.getByRole('button', { name: 'Add to my data' }).click()
  await expect(page.getByText(/Backup added to your data: \d+ items? added/)).toBeVisible()
  await page.getByRole('button', { name: /back/i }).first().click()
  await expect(page.getByText('Bring me back')).toBeVisible()
})
