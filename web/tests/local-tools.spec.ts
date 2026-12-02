import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const gelImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAQQAAACMCAIAAAAV/kBcAAABu0lEQVR4nO3cMU7EMBRAQS/iMFtstddBSBwNCeWeFDxaKnuJYaZKFaV5+rGV+HK93QcwxtNvPwCchRggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGiBggYoCIASIGyPNY4Ph4n3Wrl9e3WbeCn5kMEDFAxAARA+Ryvd2/r+FfMxkgYoCIASIGiBggYoCIASIGiBggYoCIASIGWPmn2478nYfJABEDRAwQMUD86bYxi/65TAaIGCBigIgBVi6gLezYkckAEQNEDBBfrfJQx4nXk0tisOplR16TIGKAiAHiq1WIyQARA0QMEDFAxAARA0QMEDFAxAARA0QMEDFAxAARA0QMEDHAygMBznwCwl96ZuZyVMzGBDyX1ySIGCBigDhRb+NnZi5HxUDsJvFQx4l3wKwZIGKAiAEiBojdJIjJABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwQMUDEABEDRAwwvnwCsZwjFJjEzrIAAAAASUVORK5CYII=', 'base64')

test('Gel Labeler annotates an imported copy and reopens its editable project', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Gel Labeler', exact: true }).click()
  await page.getByLabel('Choose gel or blot image').setInputFiles({
    name: 'fictional-gel.png', mimeType: 'image/png', buffer: gelImage,
  })
  await page.getByRole('button', { name: 'Place lane label', exact: true }).click()
  await page.getByTestId('gel-stage').click({ position: { x: 40, y: 30 } })
  await page.getByLabel('Label name', { exact: true }).fill('Sample A')
  const pngDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export labeled PNG', exact: true }).click()
  await expect(page.getByTestId('gel-export-preview')).toContainText('px')
  await expect(page.getByTestId('gel-export-preview')).toContainText('260 × 140')
  await page.getByTestId('gel-export-confirm').click()
  const png = await readFile((await (await pngDownload).path())!)
  expect(png.subarray(0, 8)).toEqual(gelImage.subarray(0, 8))
  expect(png).not.toEqual(gelImage)
  await expect(page.getByRole('status').filter({ hasText: /download started at/ })).toBeVisible()
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await page.getByRole('button', { name: 'Open Gel Labeler', exact: true }).click()
  await expect(page.getByTestId('gel-stage')).toBeVisible()
  await expect(page.getByLabel('Label name', { exact: true })).toHaveValue('Sample A')
  const projectDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save editable project', exact: true }).click()
  const project = await readFile((await (await projectDownload).path())!)
  const projectValue = JSON.parse(project.toString())
  const savedImage = projectValue.source.dataUrl.split(',')[1]
  expect(Buffer.from(savedImage, 'base64')).toEqual(gelImage)
  await page.getByRole('button', { name: /back to tools/i }).click()
  await page.getByRole('button', { name: 'Open Gel Labeler', exact: true }).click()
  await page.getByLabel('Open Gel Labeler project').setInputFiles({
    name: 'fictional-gel.easylab.json', mimeType: 'application/json', buffer: project,
  })
  await expect(page.getByTestId('gel-lane-header').filter({ hasText: 'Sample A' })).toBeVisible()
})

test('Lab Inventory keeps stock changes and restores a portable backup', async ({ page, browser }) => {
  async function openInventory(target: typeof page) {
    await target.goto('/')
    await target.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  }

  await openInventory(page)
  await page.getByRole('button', { name: 'Add item', exact: true }).click()
  const dialog = page.getByTestId('inventory-dialog')
  for (const [label, value] of [
    ['Item name', 'Fictional buffer'],
    ['Category', 'Reagent'],
    ['Storage location', 'Fridge B'],
    ['Unit', 'mL'],
    ['Amount in stock', '5'],
    ['Reorder point', '2'],
  ]) {
    await dialog.getByLabel(label).fill(value)
  }
  await dialog.getByTestId('inventory-save').click()
  await page.getByRole('button', { name: 'Use', exact: true }).click()
  await dialog.getByTestId('inventory-adjust-amount').fill('6')
  await dialog.getByTestId('inventory-adjust-save').click()
  await expect(dialog.getByRole('alert')).toContainText('Only 5 mL')
  await dialog.getByTestId('inventory-adjust-amount').fill('3')
  await dialog.getByTestId('inventory-adjust-save').click()
  const lowStockItem = page.getByRole('article', { name: 'Fictional buffer, 2 mL' })
  await expect(lowStockItem.getByText('Low stock', { exact: true })).toBeVisible()
  await lowStockItem.getByRole('button', { name: 'Receive', exact: true }).click()
  await dialog.getByTestId('inventory-adjust-amount').fill('2')
  await dialog.getByTestId('inventory-adjust-save').click()
  await expect(dialog).toBeHidden()
  await openInventory(page)
  await expect(page.getByRole('article', { name: 'Fictional buffer, 4 mL' })).toBeVisible()

  const stale = await page.context().newPage()
  try {
    await openInventory(stale)
    await stale.getByRole('button', { name: 'Edit Fictional buffer', exact: true }).click()
    await stale.getByLabel('Notes', { exact: true }).fill('Draft from the other window')
    await page.getByRole('button', { name: 'Use', exact: true }).click()
    await dialog.getByTestId('inventory-adjust-amount').fill('0.1')
    await dialog.getByTestId('inventory-adjust-save').click()
    await expect(stale.getByTestId('inventory-save')).toBeDisabled()
    await expect(stale.getByTestId('inventory-dialog').getByRole('alert')).toContainText('another Suite window')
    await stale.getByTestId('inventory-dialog').getByRole('button', { name: 'Reload latest inventory', exact: true }).click()
    await expect(stale.getByRole('article', { name: 'Fictional buffer, 3.9 mL' })).toBeVisible()
  } finally {
    await stale.close()
  }
  const csvDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click()
  const csv = await readFile((await (await csvDownload).path())!, 'utf8')
  expect(csv).toContain('Fictional buffer')
  expect(csv).toContain('Fridge B')
  const backupDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Back up inventory', exact: true }).click()
  const backup = await readFile((await (await backupDownload).path())!)
  const saved = JSON.parse(backup.toString())
  expect(saved.items).toHaveLength(1)
  expect(saved.items[0].amount).toBe(3.9)
  expect(saved.history.map((event: { action: string }) => event.action)).toEqual(
    expect.arrayContaining(['created', 'received', 'used']),
  )

  const restored = await browser.newPage()
  try {
    await openInventory(restored)
    await restored.getByLabel('Choose a Lab Inventory backup').setInputFiles({
      name: 'inventory-backup.json', mimeType: 'application/json', buffer: backup,
    })
    await restored.getByRole('button', { name: 'Add new items', exact: true }).click()
    await expect(restored.getByRole('article', { name: 'Fictional buffer, 3.9 mL' })).toBeVisible()
  } finally {
    await restored.close()
  }
})

test('built-in practice lessons export real downloads in a browser', async ({ page }) => {
  await page.context().addInitScript(() => {
    const trackedWindow = window as Window & { __indexedDbOpenCalls?: number }
    trackedWindow.__indexedDbOpenCalls = 0
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = ((...args: Parameters<IDBFactory['open']>) => {
      trackedWindow.__indexedDbOpenCalls = (trackedWindow.__indexedDbOpenCalls ?? 0) + 1
      return open(...args)
    }) as IDBFactory['open']
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Gel Labeler', exact: true }).click()
  const gelPopupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Try practice lesson', exact: true }).click()
  const gel = await gelPopupPromise
  await expect(gel.getByText('Practice mode', { exact: true })).toBeVisible()
  expect(await gel.evaluate(() => (window as Window & { __indexedDbOpenCalls?: number }).__indexedDbOpenCalls)).toBe(0)
  await expect(gel.locator('.practice-current-step h2')).toContainText('Place a lane header')
  await gel.getByRole('button', { name: 'Place lane label', exact: true }).click()
  const stage = gel.getByTestId('gel-stage')
  const stageBox = await stage.boundingBox()
  expect(stageBox).not.toBeNull()
  await stage.click({ position: { x: stageBox!.width * 0.32, y: stageBox!.height * 0.15 } })
  await expect(gel.locator('.practice-current-step h2')).toContainText('Label a bright DNA band')
  await gel.getByRole('button', { name: 'Place band label', exact: true }).click()
  await stage.click({ position: { x: stageBox!.width * 0.32, y: stageBox!.height * 0.72 } })
  await gel.getByTestId('gel-band-size-value').fill('500')
  await expect(gel.locator('.practice-current-step h2')).toContainText('Show its source pointer')
  await gel.getByTestId('gel-pointer-enabled').check()
  const pointerBefore = await gel.getByTestId('gel-pointer-anchor').boundingBox()
  expect(pointerBefore).not.toBeNull()
  await gel.mouse.move(pointerBefore!.x + pointerBefore!.width / 2, pointerBefore!.y + pointerBefore!.height / 2)
  await gel.mouse.down()
  await gel.mouse.move(stageBox!.x + stageBox!.width * 0.32, stageBox!.y + stageBox!.height * 0.48, { steps: 6 })
  await gel.mouse.up()
  const pointerOnBand = await gel.getByTestId('gel-pointer-anchor').boundingBox()
  expect(pointerOnBand).not.toBeNull()
  expect(Math.abs(pointerOnBand!.y - pointerBefore!.y)).toBeGreaterThan(30)
  await expect(gel.locator('.practice-current-step h2')).toContainText('Show its source pointer')

  const labelBefore = await gel.locator('.gel-annotation').boundingBox()
  expect(labelBefore).not.toBeNull()
  await gel.mouse.move(labelBefore!.x + labelBefore!.width / 2, labelBefore!.y + labelBefore!.height / 2)
  await gel.mouse.down()
  await gel.mouse.move(labelBefore!.x + labelBefore!.width / 2 + 120, labelBefore!.y + labelBefore!.height / 2 - 28, { steps: 6 })
  await gel.mouse.up()
  const labelAfter = await gel.locator('.gel-annotation').boundingBox()
  const pointerAfter = await gel.getByTestId('gel-pointer-anchor').boundingBox()
  expect(labelAfter!.x).toBeGreaterThan(labelBefore!.x + 60)
  expect(Math.abs(pointerAfter!.x - pointerOnBand!.x)).toBeLessThan(3)
  await expect(gel.locator('.practice-current-step h2')).toContainText('Save the editable project')

  const projectDownloadPromise = gel.waitForEvent('download')
  await gel.getByRole('button', { name: 'Save editable project', exact: true }).click()
  const projectDownload = await projectDownloadPromise
  const projectBytes = await readFile((await projectDownload.path())!)
  const project = JSON.parse(projectBytes.toString())
  const originalPhoto = await readFile(new URL('../src/tools/gel/practice/sgroey-original.jpg', import.meta.url))
  expect(project.format).toBe('easylab-gel-labeler')
  expect(project.source.credit).toMatchObject({ author: 'Sgroey', license: 'CC BY-SA 4.0' })
  expect(Buffer.from(project.source.dataUrl.split(',')[1], 'base64')).toEqual(originalPhoto)
  expect(project.annotations.map((annotation: { kind: string }) => annotation.kind)).toEqual(expect.arrayContaining(['lane', 'band']))
  expect(project.annotations.find((annotation: { kind: string }) => annotation.kind === 'band')).toMatchObject({ bandSize: '500 bp', pointer: true })
  await expect(gel.locator('.practice-current-step h2')).toContainText('Reopen your saved practice project')

  await expect(gel.locator('[data-practice-anchor="gel-open-project"]')).toBeVisible()
  await gel.getByLabel('Open saved Gel Labeler practice project').setInputFiles({
    name: 'Sgroey-DNA-gel-practice.gel.json', mimeType: 'application/json', buffer: projectBytes,
  })
  await expect(gel.getByRole('status').filter({ hasText: 'Practice project reopened with the same original photo' })).toBeVisible()
  await expect(gel.locator('.practice-current-step h2')).toContainText('Review the output dimensions')
  const reopenedPointer = await gel.getByTestId('gel-pointer-anchor').boundingBox()
  const reopenedLabel = await gel.locator('.gel-annotation').boundingBox()
  expect(reopenedPointer).not.toBeNull()
  expect(reopenedLabel!.x).toBeGreaterThan(reopenedPointer!.x + 60)

  const pngDownloadPromise = gel.waitForEvent('download')
  await gel.getByRole('button', { name: 'Export labeled PNG', exact: false }).click()
  await expect(gel.getByTestId('gel-export-preview')).toContainText(/1,440 × 625|1440 × 625/)
  await gel.getByTestId('gel-export-confirm').click()
  const pngDownload = await pngDownloadPromise
  const png = await readFile((await pngDownload.path())!)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(png.readUInt32BE(16)).toBe(1440)
  expect(png.readUInt32BE(20)).toBe(625)
  await expect(gel.locator('.practice-finished h2')).toHaveText('Practice complete')
  await expect(gel.getByRole('status').filter({ hasText: 'Labeled PNG download started' })).toBeVisible()
  await gel.close()

  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  const now = new Date().toISOString()
  const savedInventory = {
    format: 'easylab-lab-inventory',
    version: 1,
    items: [{
      id: 'normal-inventory-preserved', name: 'Saved lab buffer', category: 'Reagent', location: 'Shelf A',
      lot: '', unit: 'mL', amount: 12, reorderPoint: 2, expiry: '', notes: 'Existing work stays here.',
      archived: false, createdAt: now, updatedAt: now,
    }],
    history: [],
  }
  await page.evaluate(value => localStorage.setItem('easylab.next.lab-inventory.v1', JSON.stringify(value)), savedInventory)
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await expect(page.getByRole('article', { name: 'Saved lab buffer, 12 mL' })).toBeVisible()

  const inventoryPopupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Try practice lesson', exact: true }).click()
  const inventory = await inventoryPopupPromise
  await expect(inventory.locator('[data-practice-anchor="inventory-practice-item"]')).toContainText('50 mL')
  await expect(inventory.locator('.practice-current-step h2')).toContainText('Use 40 mL from Practice PBS')
  const practiceItem = inventory.locator('[data-practice-anchor="inventory-practice-item"]')
  await practiceItem.getByRole('button', { name: 'Use', exact: true }).click()
  const adjustment = inventory.getByTestId('inventory-dialog')
  await adjustment.getByTestId('inventory-adjust-amount').fill('40')
  await adjustment.getByRole('button', { name: 'Save stock change', exact: true }).click()
  await expect(inventory.locator('.practice-current-step h2')).toContainText('Filter the inventory list to Low stock')
  await expect(practiceItem).toContainText('10 mL')
  await expect(practiceItem.getByText('Low stock', { exact: true })).toBeVisible()
  await inventory.locator('[data-practice-anchor="inventory-low-filter"]').click()
  await expect(inventory.locator('.practice-current-step h2')).toContainText('Download a restorable JSON backup')

  const backupDownloadPromise = inventory.waitForEvent('download')
  await inventory.getByRole('button', { name: 'Back up inventory', exact: true }).click()
  const backupDownload = await backupDownloadPromise
  const backup = JSON.parse((await readFile((await backupDownload.path())!)).toString())
  expect(backup.format).toBe('easylab-lab-inventory')
  expect(backup.items).toHaveLength(1)
  expect(backup.items[0]).toMatchObject({ name: 'Practice PBS (1×)', amount: 10, reorderPoint: 10 })
  expect(backup.history.map((event: { action: string; amountAfter: number | null }) => event.action === 'used' && event.amountAfter === 10)).toContain(true)
  await expect(inventory.locator('.practice-finished h2')).toHaveText('Practice complete')
  await expect(inventory.getByRole('status').filter({ hasText: 'Practice backup download started' })).toBeVisible()
  await inventory.close()

  const unchanged = await page.evaluate(() => localStorage.getItem('easylab.next.lab-inventory.v1'))
  const migratedInventory = JSON.parse(unchanged!)
  expect(migratedInventory.version).toBe(2)
  expect(migratedInventory.items[0]).toMatchObject({
    id: 'normal-inventory-preserved',
    name: 'Saved lab buffer',
    category: 'Reagent',
    room: 'Lab',
    amount: 12,
    notes: 'Existing work stays here.',
  })
  expect(migratedInventory.history).toEqual([])
  await expect(page.getByRole('article', { name: 'Saved lab buffer, 12 mL' })).toBeVisible()
})
