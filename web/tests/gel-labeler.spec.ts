import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const samplePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAQQAAACMCAIAAAAV/kBcAAABu0lEQVR4nO3cMU7EMBRAQS/iMFtstddBSBwNCeWeFDxaKnuJYaZKFaV5+rGV+HK93QcwxtNvPwCchRggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGyPNY4Ph4n3Wrl9e3WbeCn5kMEDFAxAARA+Ryvd2/r+FfMxkgYoCIASIGiBggYoCIASIGiBggYoCIASIGWPmn2478nYfJABEDRAwQMUD86bYxi/65TAaIGCBigIgBVi6gLezYkckAEQNEDBBfrfJQx4nXk0tisOplR16TIGKAiAHiq1WIyQARA0QMEDFAxAARA0QMEDFAxAARA0QMEDFAxAARA0QMEDHAygMBznwCwl96ZuZyVMzGBDyX1ySIGCBigDhRb+NnZi5HxUDsJvFQx4l3wKwZIGKAiAEiBojdJIjJABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwwvnwCsZwjFJjEzrIAAAAASUVORK5CYII=',
  'base64',
)

async function openGel(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Gel Labeler', exact: true }).click()
}

async function exportedPixel(page: import('@playwright/test').Page, png: Buffer, x: number, y: number): Promise<number[]> {
  return page.evaluate(async ({ dataUrl, pixelX, pixelY }) => {
    const image = new Image()
    image.src = dataUrl
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas readback is not available.')
    context.drawImage(image, 0, 0)
    return [...context.getImageData(pixelX, pixelY, 1, 1).data]
  }, { dataUrl: 'data:image/png;base64,' + png.toString('base64'), pixelX: x, pixelY: y })
}

test('Gel home objects explain the image prerequisite and preserve work through Tool home', async ({ page }) => {
  await openGel(page)
  for (const name of ['Choose image', 'Lane headers', 'Band pointers', 'Open project']) {
    await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Lane headers' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Choose an image first' })).toBeVisible()

  await page.getByLabel('Choose gel or blot image').setInputFiles({
    name: 'sample-gel.png',
    mimeType: 'image/png',
    buffer: samplePng,
  })
  await expect(page.getByTestId('gel-stage')).toBeVisible()
  await page.getByTestId('gel-lane-shortcut').click()
  const stage = page.getByTestId('gel-stage')
  const stageBox = await stage.boundingBox()
  expect(stageBox).not.toBeNull()
  await stage.click({ position: { x: stageBox!.width * 0.28, y: stageBox!.height * 0.18 } })
  await expect(page.getByTestId('gel-lane-header')).toBeVisible()
  await page.getByTestId('gel-home-shortcut').click()
  await expect(page.getByRole('article', { name: 'Current Gel Labeler work' })).toContainText('sample-gel.png')
  await page.getByRole('button', { name: 'Resume work', exact: true }).click()
  await expect(page.getByTestId('gel-lane-header')).toBeVisible()
})

test('legacy projects keep their image bytes, separate pointers, and preview export dimensions', async ({ page }) => {
  const legacyProject = {
    format: 'easylab-gel-labeler',
    version: 1,
    source: {
      fileName: 'legacy-gel.png',
      mimeType: 'image/png',
      width: 260,
      height: 140,
      dataUrl: 'data:image/png;base64,' + samplePng.toString('base64'),
    },
    annotations: [
      { id: 'legacy-lane', kind: 'lane', x: 0.24, y: 0.2, label: 'Ladder', bandSize: '', note: '', color: 'yellow' },
      { id: 'legacy-band', kind: 'band', x: 0.52, y: 0.57, label: 'Protein marker', bandSize: '42 kDa', note: 'Legacy note', color: 'mint' },
    ],
  }

  await openGel(page)
  await page.getByLabel('Open Gel Labeler project').setInputFiles({
    name: 'legacy.gel.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(legacyProject)),
  })
  await expect(page.getByTestId('gel-lane-header')).toContainText('Ladder')
  await expect(page.getByTestId('gel-band-size-unit')).toHaveValue('kDa')
  await expect(page.getByTestId('gel-band-size-value')).toHaveValue('42')
  await expect(page.getByTestId('gel-pointer-enabled')).not.toBeChecked()

  await page.getByTestId('gel-pointer-enabled').check()
  const bandLabel = page.getByTestId('gel-annotation')
  const pointer = page.getByTestId('gel-pointer-anchor')
  const labelBefore = await bandLabel.boundingBox()
  const pointerBefore = await pointer.boundingBox()
  expect(labelBefore).not.toBeNull()
  expect(pointerBefore).not.toBeNull()
  await bandLabel.focus()
  await bandLabel.press('ArrowRight')
  const labelAfter = await bandLabel.boundingBox()
  const pointerAfterLabelMove = await pointer.boundingBox()
  expect(labelAfter!.x).toBeGreaterThan(labelBefore!.x)
  expect(pointerAfterLabelMove!.x).toBeCloseTo(pointerBefore!.x, 0)
  await pointer.focus()
  await pointer.press('ArrowDown')
  const pointerAfterNudge = await pointer.boundingBox()
  expect(pointerAfterNudge!.y).toBeGreaterThan(pointerAfterLabelMove!.y)

  const projectDownloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save editable project', exact: true }).click()
  const projectDownload = await projectDownloadPromise
  const savedProjectBytes = await readFile((await projectDownload.path())!)
  const savedProject = JSON.parse(savedProjectBytes.toString())
  expect(Buffer.from(savedProject.source.dataUrl.split(',')[1], 'base64')).toEqual(samplePng)
  expect(savedProject.annotations.find((annotation: { id: string }) => annotation.id === 'legacy-band')).toMatchObject({
    bandSize: '42 kDa',
    pointer: true,
    anchorX: 0.52,
  })

  await page.getByRole('button', { name: 'Export labeled PNG', exact: true }).click()
  await expect(page.getByTestId('gel-export-preview')).toContainText('260 × 140')
  const pngDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('gel-export-confirm').click()
  const pngDownload = await pngDownloadPromise
  const defaultPng = await readFile((await pngDownload.path())!)
  expect(defaultPng.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(defaultPng.readUInt32BE(16)).toBe(260)
  expect(defaultPng.readUInt32BE(20)).toBe(140)
  expect(await exportedPixel(page, defaultPng, 10, 10)).toEqual([241, 245, 244, 255])

  await page.getByRole('button', { name: 'Export labeled PNG', exact: true }).click()
  await page.getByLabel('Add optional white margin around the image').check()
  await expect(page.getByTestId('gel-export-preview')).toContainText('388 × 268')
  const marginDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('gel-export-confirm').click()
  const marginDownload = await marginDownloadPromise
  const marginPng = await readFile((await marginDownload.path())!)
  expect(marginPng.readUInt32BE(16)).toBe(388)
  expect(marginPng.readUInt32BE(20)).toBe(268)
  expect(await exportedPixel(page, marginPng, 20, 20)).toEqual([241, 245, 244, 255])
})

test('Focus zoom is reversible and undo restores the selected label and its pointer only in this project', async ({ page }) => {
  await openGel(page)
  const source = page.getByLabel('Choose gel or blot image')
  const image = { name: 'focus-gel.png', mimeType: 'image/png', buffer: samplePng }
  await source.setInputFiles(image)
  const stage = page.getByTestId('gel-stage')
  await expect(stage).toBeVisible()
  await page.getByRole('button', { name: 'Place band label' }).click()
  await stage.press('Enter')
  await page.getByLabel('Label name', { exact: true }).fill('Band A')
  await page.getByTestId('gel-pointer-enabled').check()
  const original = (await stage.boundingBox())!.width
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeCloseTo(original * 1.25, 0)
  await page.getByRole('button', { name: 'Fit', exact: true }).click()
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeCloseTo(original, 0)
  await page.getByRole('button', { name: 'Remove label' }).click()
  await expect(page.getByTestId('gel-annotation')).toHaveCount(0)
  const undo = page.getByRole('button', { name: 'Undo label change' })
  await undo.click()
  await expect(page.getByLabel('Label name', { exact: true })).toHaveValue('Band A')
  await expect(page.getByTestId('gel-pointer-anchor')).toBeVisible()
  await page.getByRole('button', { name: 'Image', exact: true }).click()
  await expect(page.getByText('Choose another image')).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await source.setInputFiles({ ...image, name: 'second-image.png' })
  await expect(page.getByText('second-image.png', { exact: true }).first()).toBeVisible()
  await expect(undo).toBeDisabled()
  await expect(page.getByTestId('gel-annotation')).toHaveCount(0)
})
