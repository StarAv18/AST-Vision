import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

async function chooseAmber(page: Page) {
  await page.getByRole('button', { name: 'Amber grid', exact: true }).click()
  await expect(page.getByTestId('plate-svg')).toBeVisible()
}

async function analyze(page: Page) {
  const response = page.waitForResponse(r => r.url().endsWith('/api/v1/analyze') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Run analysis' }).click()
  const result = await response
  expect(result.status()).toBe(200)
  await expect(page.getByRole('row', { name: /^D01 / })).toBeVisible()
  return result.json()
}

test('live sample, coordinate alignment, review, rejection and three exports', async ({ page }) => {
  await page.goto('/workspace')
  await expect(page.getByText('No image selected')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Run analysis' })).toBeDisabled()
  await chooseAmber(page)
  const result = await analyze(page)
  expect(result.disks.length).toBeGreaterThan(0)
  expect(result.disks[0].diameter_mm).toBeNull()
  expect(result.calibration.status).toBe('pixel_only')
  const svg = page.getByTestId('plate-svg')
  await expect(svg).toHaveAttribute('viewBox', `0 0 ${result.image_width} ${result.image_height}`)
  const align = () => svg.evaluate(element => {
    const image = element.querySelector('image')!
    const circle = element.querySelector<SVGCircleElement>('.disk-ring')!
    const fromRaster = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value).matrixTransform(image.getScreenCTM()!)
    const fromOverlay = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value).matrixTransform(circle.getScreenCTM()!)
    return Math.hypot(fromRaster.x - fromOverlay.x, fromRaster.y - fromOverlay.y)
  })
  expect(await align()).toBeLessThan(.5)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  expect(await align()).toBeLessThan(.5)
  await page.setViewportSize({ width: 1050, height: 850 })
  expect(await align()).toBeLessThan(.5)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await page.getByRole('button', { name: 'Original', exact: true }).click()
  await expect(svg.locator('.disk-ring')).toHaveCount(0)
  await page.getByRole('button', { name: 'Overlay', exact: true }).click()
  await page.getByRole('button', { name: 'D01', exact: true }).click()
  await page.getByLabel('Radius (px)').fill('5000')
  await page.getByRole('button', { name: 'Save revision' }).click()
  await expect(page.getByRole('alert')).toContainText('inside the image')
  await page.getByLabel('Radius (px)').fill('40')
  await page.getByLabel('Review note').fill('Reviewed visible arc')
  await page.getByRole('button', { name: 'Save revision' }).click()
  await expect(page.getByRole('row', { name: /^D01 / })).toContainText('80.0 px')
  await page.getByRole('button', { name: 'D02', exact: true }).click()
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(page.getByRole('row', { name: /^D02 / })).toContainText('Rejected')

  for (const format of ['CSV', 'JSON', 'PDF']) {
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: format, exact: true }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`))
    const data = await readFile((await file.path())!)
    if (format === 'CSV') expect(data.toString()).toContain('Reviewed visible arc')
    if (format === 'PDF') expect(data.subarray(0, 5).toString()).toBe('%PDF-')
    if (format === 'JSON') {
      const exported = JSON.parse(data.toString())
      expect(exported.analysis.disks[0].diameter_px).toBe(result.disks[0].diameter_px)
      expect(exported.revisions).toEqual(expect.arrayContaining([
        expect.objectContaining({ action: 'corrected', source: 'manual' }),
        expect.objectContaining({ action: 'rejected', source: 'manual' }),
      ]))
    }
  }
})

test('invalid upload, API error, retry, uploaded photograph and verified scale', async ({ page }) => {
  await page.goto('/workspace?upload=1')
  const input = page.getByLabel('Upload plate image', { exact: true })
  await input.setInputFiles({ name: 'wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('unsupported') })
  await expect(page.getByRole('alert')).toContainText('Unsupported file')
  await input.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) })
  await page.getByRole('button', { name: 'Run analysis' }).click()
  await expect(page.getByRole('alert')).toContainText('could not be decoded')
  await expect(page.getByRole('button', { name: 'Retry analysis' })).toBeVisible()
  await input.setInputFiles(resolve('../data/samples/amber-grid.jpg'))
  await page.getByRole('button', { name: 'Verified scale' }).click()
  await page.getByRole('button', { name: 'Run analysis' }).click()
  await expect(page.getByRole('alert')).toContainText('confirm verification')
  await page.getByLabel('Reference length (mm)').fill('10')
  await page.getByLabel('Image length (px)').fill('100')
  await page.getByLabel('Reference source').fill('E2E supplied scale check')
  await page.getByLabel('I verified this scale').check()
  // Block only the first request. Then retry against the real API.
  await page.route('**/api/v1/analyze', route => route.abort(), { times: 1 })
  await page.getByRole('button', { name: 'Retry analysis' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not reach')
  const next = page.waitForResponse(r => r.url().endsWith('/api/v1/analyze') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Retry analysis' }).click()
  expect((await next).status()).toBe(200)
  await expect(page.getByRole('table')).toContainText(' mm')
})

test('mobile layout, direct routes and benchmark availability', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Measure the image. Review the evidence.' })).toBeVisible()
  await page.goto('/workspace')
  await chooseAmber(page)
  await analyze(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const viewer = await page.getByRole('region', { name: 'Image viewer' }).boundingBox()
  const run = await page.getByRole('button', { name: 'Run analysis' }).boundingBox()
  expect(run!.y).toBeGreaterThan(viewer!.y)
  await page.goto('/benchmark')
  await expect(page.getByText('Quantitative benchmark unavailable')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Evaluation benchmark' })).toBeVisible()
  await page.goto('/methodology')
  await expect(page.getByRole('heading', { name: 'Methodology', exact: true })).toBeVisible()
})

test('loading disables duplicate requests and a blank upload produces no disks', async ({ page }) => {
  await page.goto('/workspace?upload=1')
  await page.getByLabel('Upload plate image', { exact: true }).setInputFiles(resolve('../tests/fixtures/blank.png'))
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/v1/analyze', async route => {
    await gate
    await route.continue()
  }, { times: 1 })
  await page.getByRole('button', { name: 'Run analysis' }).click()
  try {
    await expect(page.getByRole('button', { name: 'Analyzing image…' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(page.getByText('No disks detected in this image.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'JSON', exact: true })).toBeEnabled()
})

test('dummy images distinguish a true edge from a thin reflection', async ({ page }) => {
  await page.goto('/workspace?upload=1')
  await expect(page.getByText('Developed by Aman kumar IITD', { exact: true })).toBeVisible()
  const input = page.getByLabel('Upload plate image', { exact: true })
  await input.setInputFiles(resolve('../tests/fixtures/synthetic-edge-with-reflection.png'))
  const measured = await analyze(page)
  expect(measured.engine_version).toBe('classical-1.1.0')
  expect(measured.disks).toHaveLength(1)
  expect(Math.abs(measured.disks[0].diameter_px - 152)).toBeLessThanOrEqual(4)
  await input.setInputFiles(resolve('../tests/fixtures/synthetic-reflection-only.png'))
  const reflection = await analyze(page)
  expect(reflection.disks).toHaveLength(1)
  expect(reflection.disks[0].diameter_px).toBeNull()
  await expect(page.getByRole('row', { name: /^D01 / })).toContainText('Abstained')
})
