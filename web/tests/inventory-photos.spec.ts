import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const stock = 'easylab.next.lab-inventory.v1'
const view = 'easylab.next.lab-inventory-view.v1'
async function launch(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await expect(page.getByTestId('inventory-add')).toBeVisible()
}

async function picture(page: Page, color: string) {
  const b64 = await page.evaluate(fill => {
    const canvas = document.createElement('canvas')
    canvas.width = 1800
    canvas.height = 1200
    const c = canvas.getContext('2d')!
    c.fillStyle = fill
    c.fillRect(0, 0, canvas.width, canvas.height)
    return canvas.toDataURL().split(',')[1]
  }, color)
  return { name: 'demo.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }
}

async function fill(page: Page) {
  const dialog = page.getByTestId('inventory-dialog')
  await page.getByTestId('inventory-add').click()
  for (const [label, value] of Object.entries({ 'Item name': 'Demo buffer', Category: 'Chemicals', Room: 'Surgery room',
    'Storage location': 'Shelf A', Unit: 'mL', 'Amount in stock': '4', 'Reorder point': '1' })) {
    await dialog.getByLabel(label).fill(value)
  }
}

async function savePhoto(page: Page, color: string) {
  await page.getByTestId('inventory-photo-file').setInputFiles(await picture(page, color))
  await expect(page.getByAltText('Item photo preview')).toBeVisible()
  await page.getByTestId('inventory-save').click()
}

async function confirmPhoto(page: Page, selector: string, channel: number) {
  const button = page.locator(selector).getByRole('button', { name: 'Enlarge photo of Demo buffer' })
  await button.focus()
  await button.press('Enter')
  const viewer = page.getByRole('dialog', { name: 'Photo of Demo buffer' })
  const image = viewer.locator('img')
  await expect(viewer).toBeVisible()
  await expect(viewer).toContainText('Surgery room')
  const measured = await image.evaluate(async el => {
    await el.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(el, 0, 0)
    return { width: el.naturalWidth, color: Array.from(ctx.getImageData(0, 0, 1, 1).data) }
  })
  expect(measured.width).toBe(1440)
  expect(measured.color[channel]).toBeGreaterThan(220)
  await viewer.getByRole('button', { name: 'Zoom in' }).click()
  await expect(viewer.getByRole('button', { name: 'Fit', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await expect(button).toBeFocused()
}

test('photo follows one stock record through the list, sheets, relaunch, editing, backup and restore', async ({ page, browser }) => {
  await launch(page)
  await fill(page)
  await savePhoto(page, '#ff0000')
  await confirmPhoto(page, 'article', 0)
  const raw = await page.evaluate(key => localStorage.getItem(key)!, stock)
  expect(raw).not.toContain('base64')
  expect(JSON.parse(raw).items[0].photoId).toBeTruthy()
  await launch(page)
  await confirmPhoto(page, '[data-testid=inventory-item-inspector]', 0)
  await page.getByTestId('inventory-bookmark-category-chemicals').click()
  await confirmPhoto(page, 'tbody', 0)
  await page.getByTestId('inventory-bookmark-room-surgery').click()
  await confirmPhoto(page, 'tbody', 0)
  await page.getByRole('button', { name: 'Edit Demo buffer', exact: true }).click()
  await page.getByLabel('Notes', { exact: true }).fill('Edited without changing photo')
  await page.getByTestId('inventory-save').click()
  await confirmPhoto(page, 'tbody', 0)
  const download = page.waitForEvent('download')
  await page.getByTestId('inventory-export-json').click()
  const buffer = await readFile((await (await download).path())!)
  const backup = JSON.parse(buffer.toString())
  expect(backup.version).toBe(3)
  expect(backup.photos[backup.items[0].photoId]).toMatch(/^data:image\/webp;base64,/)
  const second = await browser.newPage()
  try {
    await launch(second)
    const file = second.getByLabel('Choose a Lab Inventory backup')
    await file.setInputFiles({ name: 'partial.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...backup, photos: {} })) })
    await expect(second.getByRole('alert')).toContainText('Missing or invalid photo')
    await file.setInputFiles({ name: 'stock.json', mimeType: 'application/json', buffer })
    await second.getByRole('button', { name: 'Add new items', exact: true }).click()
    await confirmPhoto(second, 'article', 0)
    const copy = await second.evaluate(key => JSON.parse(localStorage.getItem(key)!), stock)
    expect(copy.items[0].photoId).not.toBe(backup.items[0].photoId)
  } finally { await second.close() }
  await page.evaluate(key => localStorage.removeItem(key), view)
  await launch(page)
  await page.getByRole('button', { name: 'Edit Demo buffer', exact: true }).click()
  await savePhoto(page, '#0000ff')
  await confirmPhoto(page, 'article', 2)
  await page.getByRole('button', { name: 'Edit Demo buffer', exact: true }).click()
  await page.getByRole('button', { name: 'Remove photo' }).click()
  await page.getByTestId('inventory-save').click()
  await expect(page.getByTestId('inventory-dialog')).not.toBeVisible()
  await launch(page)
  await expect(page.locator('article').getByRole('button',{name: 'Add photo for Demo buffer'})).toBeVisible()
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), stock)
  expect(saved.items[0].photoId).toBeUndefined()
  expect(saved.items[0].amount).toBe(4)
})

test('rejected or cancelled photos do not replace saved photos or clear edits', async ({ page }) => {
  await launch(page)
  await fill(page)
  const input = page.getByTestId('inventory-photo-file')
  await input.setInputFiles({ name:'broken.png', mimeType:'image/png', buffer:Buffer.from('<svg></svg>') })
  await expect(page.getByTestId('inventory-dialog').getByRole('alert')).toContainText('JPEG')
  await expect(page.getByTestId('inventory-name')).toHaveValue('Demo buffer')
  await savePhoto(page, '#ff0000')
  await page.getByRole('button', { name: 'Edit Demo buffer', exact: true }).click()
  await input.setInputFiles(await picture(page,'#0000ff'))
  await page.getByTestId('inventory-dialog').getByRole('button', { name: 'Cancel' }).click()
  await confirmPhoto(page, 'article', 0)
})

test('a failed photo edit retains the old picture until the same save is retried successfully', async ({ page }) => {
  await launch(page)
  await fill(page)
  await savePhoto(page, '#ff0000')
  await confirmPhoto(page, 'article', 0)
  const before = await page.evaluate(key => localStorage.getItem(key), stock)
  await page.getByRole('button', { name: 'Edit Demo buffer', exact: true }).click()
  await page.evaluate(key => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, value) {
      if (k === key) {
        Storage.prototype.setItem = original
        throw new DOMException('No space', 'QuotaExceededError')
      }
      return original.call(this, k, value)
    }
  }, stock)
  await savePhoto(page, '#0000ff')
  const dialog = page.getByTestId('inventory-dialog')
  await expect(dialog.getByRole('alert')).toContainText('last saved stock is unchanged')
  expect(await page.evaluate(key => localStorage.getItem(key), stock)).toEqual(before)
  const keys = () => page.evaluate(() => new Promise<IDBValidKey[]>((resolve, reject) => {
    const req = indexedDB.open('easylab.inventory.photos')
    req.onsuccess = () => {
      const db = req.result
      const all = db.transaction('photos').objectStore('photos').getAllKeys()
      all.onsuccess = () => { resolve(all.result); db.close() }
      all.onerror = () => reject(all.error)
    }
  }))
  expect(await keys()).toEqual([JSON.parse(before!).items[0].photoId])
  await dialog.getByRole('button', { name: 'Retry save' }).click()
  await confirmPhoto(page, 'article', 2)
  const after = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), stock)
  expect(await keys()).toEqual([after.items[0].photoId])
  expect(after.items[0].photoId).not.toBe(JSON.parse(before!).items[0].photoId)
})
