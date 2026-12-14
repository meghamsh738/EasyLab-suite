import { readFile, writeFile } from 'node:fs/promises'
import { strFromU8, unzipSync } from 'fflate'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const STORAGE_KEY = 'easylab.next.lab-inventory.v1'

async function openInventory(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lab Inventory', exact: true })).toBeVisible()
}

async function waitForSavedCount(page: Page, count: number) {
  await page.waitForFunction(({ storageKey, expected }) => {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return false
    try { return JSON.parse(saved).items.length === expected } catch { return false }
  }, { storageKey: STORAGE_KEY, expected: count })
}

async function addItem(page: Page, fields: Record<string, string>, itemCount: number) {
  await page.getByRole('button', { name: 'Add item', exact: true }).click()
  const dialog = page.getByTestId('inventory-dialog')
  for (const [label, value] of Object.entries(fields)) await dialog.getByLabel(label).fill(value)
  await dialog.getByTestId('inventory-save').click()
  await waitForSavedCount(page, itemCount)
}

test('reduced motion keeps the stockroom illustrations still on hover and keyboard focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openInventory(page)
  const chemicals = page.getByTestId('inventory-bookmark-category-chemicals')
  const art = chemicals.locator('.li-original-art')
  await expect(art).toBeVisible()
  await chemicals.hover()
  await expect(art).toHaveCSS('transform', 'none')
  await expect(art).toHaveCSS('animation-name', 'none')
  await expect(art).toHaveCSS('transition-duration', '0s')
  await page.mouse.move(0, 0)
  await chemicals.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(chemicals).toBeFocused()
  await expect(art).toHaveCSS('transform', 'none')
})

test('Lab Inventory migrates a v1 backup without changing stock IDs or amounts', async ({ page }) => {
  const createdAt = '2026-11-13T10:00:00.000Z'
  const oldItem = {
    id: 'legacy-stock-1',
    name: 'Saved PBS',
    category: 'Reagent',
    location: 'Fridge B · Shelf 2',
    lot: 'PBS-004',
    unit: 'mL',
    amount: 12,
    reorderPoint: 3,
    expiry: '',
    notes: 'Keep this record.',
    archived: false,
    createdAt,
    updatedAt: createdAt,
  }
  await page.goto('/')
  await page.evaluate(({ storageKey, value }) => localStorage.setItem(storageKey, JSON.stringify(value)), {
    storageKey: STORAGE_KEY,
    value: { format: 'easylab-lab-inventory', version: 1, items: [oldItem], history: [] },
  })
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await expect(page.getByRole('article', { name: 'Saved PBS, 12 mL' })).toBeVisible()
  await page.waitForFunction(storageKey => JSON.parse(localStorage.getItem(storageKey) ?? '{}').version === 2, STORAGE_KEY)
  const migrated = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(migrated.items[0]).toMatchObject({
    id: 'legacy-stock-1',
    name: 'Saved PBS',
    category: 'Reagent',
    room: 'Lab',
    location: 'Fridge B · Shelf 2',
    lot: 'PBS-004',
    amount: 12,
    notes: 'Keep this record.',
  })
  expect(migrated.categories.some((entry: { name: string }) => entry.name === 'Reagent')).toBe(true)
  expect(migrated.rooms.some((entry: { name: string }) => entry.name === 'Lab')).toBe(true)
})

test('Inventory keeps the saved stock after a quota failure and retries the pending change', async ({ page }) => {
  await openInventory(page)
  await addItem(page, {
    'Item name': 'Retry PBS',
    Category: 'Reagent',
    Room: 'Lab',
    'Storage location': 'Fridge B',
    Unit: 'mL',
    'Amount in stock': '4',
    'Reorder point': '1',
  }, 1)
  const savedBefore = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  await page.evaluate(storageKey => {
    const storagePrototype = Storage.prototype
    const originalSetItem = storagePrototype.setItem
    let failNext = true
    storagePrototype.setItem = function (key, value) {
      if (key === storageKey && failNext) {
        failNext = false
        throw new DOMException('Storage quota exceeded', 'QuotaExceededError')
      }
      return originalSetItem.call(this, key, value)
    }
  }, STORAGE_KEY)

  await page.getByTestId('inventory-receive').click()
  const dialog = page.getByTestId('inventory-dialog')
  await dialog.getByTestId('inventory-adjust-amount').fill('2')
  await dialog.getByTestId('inventory-adjust-save').click()
  await expect(page.locator('.li-message[role="alert"]').filter({ hasText: 'Inventory is read-only right now.' }))
    .toContainText('The browser could not save this change.')
  const retryButton = dialog.getByRole('button', { name: 'Retry save', exact: true })
  await expect(retryButton).toBeVisible()
  const afterFailure = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(afterFailure).toEqual(savedBefore)

  await retryButton.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('article', { name: 'Retry PBS, 6 mL' })).toBeVisible()
  const afterRetry = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(afterRetry.items[0]).toMatchObject({ id: savedBefore.items[0].id, amount: 6 })
  expect(afterRetry.history[0]).toMatchObject({ itemId: savedBefore.items[0].id, action: 'received', amountAfter: 6 })
})

test('Inventory waits for a pending stock save before returning to tools', async ({ page }) => {
  await openInventory(page)
  await addItem(page, {
    'Item name': 'Locked PBS',
    Category: 'Reagent',
    Room: 'Lab',
    'Storage location': 'Fridge B',
    Unit: 'mL',
    'Amount in stock': '4',
    'Reorder point': '1',
  }, 1)
  await page.evaluate(async storageKey => {
    const lockWindow = window as Window & { releaseInventoryTestLock?: () => void }
    let markAcquired!: () => void
    const acquired = new Promise<void>(resolve => { markAcquired = resolve })
    const holdLock = new Promise<void>(resolve => { lockWindow.releaseInventoryTestLock = resolve })
    void navigator.locks.request(`${storageKey}:write`, { mode: 'exclusive' }, async () => {
      markAcquired()
      await holdLock
    })
    await acquired
  }, STORAGE_KEY)

  await page.getByTestId('inventory-toggle-sheet').click()
  const categoryCell = page.getByLabel('Category for Locked PBS', { exact: true })
  await categoryCell.fill('Updated reagent')
  await categoryCell.press('Enter')
  await expect(page.getByText('Saving changes…', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lab Inventory', exact: true })).toBeVisible()

  await page.evaluate(() => (window as Window & { releaseInventoryTestLock?: () => void }).releaseInventoryTestLock?.())
  await expect(page.getByRole('button', { name: 'Open Lab Inventory', exact: true })).toBeVisible()
  const saved = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(saved.items[0].category).toBe('Updated reagent')
})

test('stockroom inspector previews movement, clears drafts on item change, and ignores duplicate submits', async ({ page }) => {
  await openInventory(page)
  await addItem(page, {
    'Item name': 'Preview PBS',
    Category: 'Reagent',
    Room: 'Lab',
    'Storage location': 'Fridge B',
    Unit: 'mL',
    'Amount in stock': '4',
    'Reorder point': '1',
  }, 1)

  const amountField = page.getByTestId('inventory-inline-amount')
  await amountField.fill('2')
  await expect(page.locator('.li-inline-preview')).toContainText('After use')
  await expect(page.locator('.li-inline-preview')).toContainText('2 mL')

  await page.evaluate(async storageKey => {
    const lockWindow = window as Window & { releaseInlineInventoryTestLock?: () => void }
    let markAcquired!: () => void
    const acquired = new Promise<void>(resolve => { markAcquired = resolve })
    const holdLock = new Promise<void>(resolve => { lockWindow.releaseInlineInventoryTestLock = resolve })
    void navigator.locks.request(`${storageKey}:write`, { mode: 'exclusive' }, async () => {
      markAcquired()
      await holdLock
    })
    await acquired
  }, STORAGE_KEY)
  await page.evaluate(() => {
    const form = document.querySelector('[data-testid="inventory-item-inspector"] form')
    if (!form) throw new Error('Inspector movement form was not rendered.')
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  await expect(page.getByText('Saving changes…', { exact: true })).toBeVisible()
  await page.evaluate(() => (window as Window & { releaseInlineInventoryTestLock?: () => void }).releaseInlineInventoryTestLock?.())
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible()
  const saved = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(saved.items[0]).toMatchObject({ name: 'Preview PBS', amount: 2 })
  expect(saved.history.filter((event: { action: string }) => event.action === 'used')).toHaveLength(1)

  await addItem(page, {
    'Item name': 'Supply box',
    Category: 'Consumables',
    Room: 'Lab',
    'Storage location': 'Shelf C',
    Unit: 'packs',
    'Amount in stock': '8',
    'Reorder point': '2',
  }, 2)
  await page.getByTestId('inventory-inline-amount').fill('7')
  await page.getByRole('searchbox', { name: 'Search inventory' }).fill('Supply box')
  await expect(page.getByTestId('inventory-item-inspector')).toContainText('Supply box')
  await expect(page.getByTestId('inventory-inline-amount')).toHaveValue('1')
})

test('stock bookmarks share one editable source and exports contain only visible rows', async ({ page }) => {
  await openInventory(page)
  const formulaName = '=HYPERLINK("https://example.invalid","buffer")'
  await addItem(page, {
    'Item name': formulaName,
    Category: 'Chemicals',
    Room: 'Surgery room',
    'Storage location': 'Cart · Shelf A',
    'Lot or reference': 'CHEM-001',
    'Catalog number': 'CAT-77',
    'CAS number': '111-22-3',
    Supplier: 'LabCo',
    'SDS link': 'https://example.invalid/sds/chem-001',
    Unit: 'mL',
    'Amount in stock': '3',
    'Reorder point': '1',
  }, 1)
  await addItem(page, {
    'Item name': 'General buffer',
    Category: 'Chemicals',
    Room: 'Lab',
    'Storage location': 'Shelf B',
    'Lot or reference': 'BUF-002',
    Supplier: 'LabCo',
    Unit: 'mL',
    'Amount in stock': '9',
    'Reorder point': '2',
  }, 2)
  await addItem(page, {
    'Item name': 'Surgery gloves',
    Category: 'Consumables',
    Room: 'Surgery room',
    'Storage location': 'Cabinet C',
    'Lot or reference': 'GLOVE-003',
    Supplier: 'MedStore',
    Unit: 'pairs',
    'Amount in stock': '20',
    'Reorder point': '5',
  }, 3)

  const sourceItems = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!).items, STORAGE_KEY)
  const chemicalItemId = sourceItems.find((item: { name: string }) => item.name === formulaName).id

  await page.getByTestId('inventory-bookmark-category-chemicals').click()
  const sheet = page.getByTestId('inventory-stock-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('inventory-sheet-row')).toHaveCount(2)
  const chemicalRow = sheet.locator(`[data-item-id="${chemicalItemId}"]`)
  const amountCell = chemicalRow.getByLabel(/^In stock for/)
  await expect(amountCell).toHaveJSProperty('tagName', 'OUTPUT')
  await chemicalRow.getByRole('button', { name: `Edit ${formulaName}`, exact: true }).click()
  const editDialog = page.getByTestId('inventory-dialog')
  await expect(editDialog.getByRole('spinbutton', { name: 'Amount in stock' })).toHaveCount(0)
  await expect(editDialog.getByLabel(/^In stock for/)).toHaveText('3 mL')
  await editDialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await chemicalRow.getByRole('button', { name: 'Receive', exact: true }).click()
  const receiveDialog = page.getByTestId('inventory-dialog')
  await receiveDialog.getByTestId('inventory-adjust-amount').fill('1')
  await receiveDialog.getByTestId('inventory-adjust-save').click()
  await expect(amountCell).toHaveText('4')
  await page.waitForFunction(({ storageKey, id }) => JSON.parse(localStorage.getItem(storageKey)!).items.find((item: { id: string }) => item.id === id)?.amount === 4,
    { storageKey: STORAGE_KEY, id: chemicalItemId })
  const stockAfterReceive = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)!), STORAGE_KEY)
  expect(stockAfterReceive.history[0]).toMatchObject({ itemId: chemicalItemId, action: 'received', amountAfter: 4 })

  await page.getByTestId('inventory-bookmark-room-surgery').click()
  await expect(sheet.getByTestId('inventory-sheet-row')).toHaveCount(2)
  await expect(sheet.locator(`[data-item-id="${chemicalItemId}"]`).getByLabel(/^In stock for/)).toHaveText('4')
  await page.getByTestId('inventory-bookmark-category-chemicals').click()
  await expect(sheet.getByTestId('inventory-sheet-row')).toHaveCount(2)
  await expect(sheet.locator(`[data-item-id="${chemicalItemId}"]`).getByLabel(/In stock for/)).toHaveText('4')

  await page.getByTestId('inventory-manage-shortcuts').click()
  const manageDialog = page.getByTestId('inventory-dialog')
  await manageDialog.getByRole('button', { name: 'Pin Chemicals', exact: true }).click()
  await manageDialog.getByRole('button', { name: 'Pin Surgery room', exact: true }).click()
  await manageDialog.getByLabel('Category shortcut Chemicals').fill('Chemical stocks')
  await manageDialog.getByLabel('Icon for Chemical stocks').selectOption('chemicals')
  await manageDialog.getByLabel('Room shortcut Surgery room').fill('Surgery prep')
  await manageDialog.getByLabel('Icon for Surgery prep').selectOption('surgery-cart')
  await manageDialog.getByLabel('New category name').fill('Buffers')
  await manageDialog.getByLabel('New category icon').selectOption('clipboard')
  await manageDialog.getByRole('button', { name: 'Add category', exact: true }).click()
  await manageDialog.getByLabel('New room name').fill('Tissue prep')
  await manageDialog.getByLabel('New room icon').selectOption('room')
  await manageDialog.getByRole('button', { name: 'Add room', exact: true }).click()
  await manageDialog.getByRole('button', { name: 'Save shortcuts', exact: true }).click()
  await page.waitForFunction(({ storageKey, id }) => {
    const saved = JSON.parse(localStorage.getItem(storageKey)!)
    return saved.items.some((item: { id: string; category: string; room: string }) => item.id === id && item.category === 'Chemical stocks' && item.room === 'Surgery prep')
  }, { storageKey: STORAGE_KEY, id: chemicalItemId })

  await page.getByTestId('inventory-bookmark-category-chemicals').click()
  await expect(page.getByTestId('inventory-stock-sheet').locator(`[data-item-id="${chemicalItemId}"]`)).toBeVisible()
  await page.getByTestId('inventory-bookmark-room-surgery').click()
  await expect(page.getByTestId('inventory-stock-sheet').getByTestId('inventory-sheet-row')).toHaveCount(2)
  await page.getByRole('searchbox', { name: 'Search inventory' }).fill('LabCo')
  await expect(page.getByTestId('inventory-stock-sheet').getByTestId('inventory-sheet-row')).toHaveCount(1)

  const workbookDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('inventory-export-xlsx').click()
  const workbookDownload = await workbookDownloadPromise
  const workbookPath = await workbookDownload.path()
  const workbookBytes = await readFile(workbookPath!)
  await writeFile('/tmp/easylab-inventory-xlsx-validation.xlsx', workbookBytes)
  const entries = unzipSync(new Uint8Array(workbookBytes))
  const worksheetXml = strFromU8(entries['xl/worksheets/sheet1.xml'])
  expect(worksheetXml).toContain(`<dimension ref="A1:P2"/>`)
  expect(worksheetXml).toContain(chemicalItemId)
  expect(worksheetXml).toContain('&quot;buffer&quot;')
  expect(worksheetXml).toContain('t="inlineStr"')
  expect(worksheetXml).not.toContain('<f>')
  expect(worksheetXml).not.toContain('General buffer')
  expect(worksheetXml).not.toContain('Surgery gloves')

  const csvDownloadPromise = page.waitForEvent('download')
  await page.getByTestId('inventory-export-csv').click()
  const csvDownload = await csvDownloadPromise
  const csv = await readFile((await csvDownload.path())!, 'utf8')
  expect(csv).toContain('"ID",')
  expect(csv).toContain(chemicalItemId)
  expect(csv).toContain("'=HYPERLINK")
  expect(csv).not.toContain('General buffer')
  expect(csv).not.toContain('Surgery gloves')

  await page.getByRole('button', { name: 'Inventory home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Start with a category or room' })).toBeVisible()
  await page.getByTestId('inventory-bookmark-room-surgery').click()
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await expect(page.getByTestId('inventory-stock-sheet')).toBeVisible()
  await expect(page.getByTestId('inventory-bookmark-room-surgery')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('inventory-stock-sheet').getByTestId('inventory-sheet-row')).toHaveCount(2)
})

test('Inventory practice edits only its fictional copy', async ({ page }) => {
  await openInventory(page)
  await addItem(page, {
    'Item name': 'Private lab stock',
    Category: 'Chemicals',
    Room: 'Lab',
    'Storage location': 'Shelf A',
    Unit: 'mL',
    'Amount in stock': '6',
    'Reorder point': '1',
  }, 1)
  const normalData = await page.evaluate(storageKey => localStorage.getItem(storageKey), STORAGE_KEY)

  const practicePopup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Try practice lesson', exact: true }).click()
  const practice = await practicePopup
  await expect(practice.getByText('Practice mode', { exact: true })).toBeVisible()
  await expect(practice.locator('.practice-current-step h2')).toContainText('Use 40 mL from Practice PBS')
  const practiceRow = practice.locator('[data-practice-anchor="inventory-practice-item"]')
  await practiceRow.getByRole('button', { name: 'Use', exact: true }).click()
  const adjustDialog = practice.getByTestId('inventory-dialog')
  await adjustDialog.getByTestId('inventory-adjust-amount').fill('40')
  await adjustDialog.getByTestId('inventory-adjust-save').click()
  await expect(practice.locator('.practice-current-step h2')).toContainText('Filter the inventory list to Low stock')
  await practice.locator('[data-practice-anchor="inventory-low-filter"]').click()
  await expect(practice.locator('.practice-current-step h2')).toContainText('Download a restorable JSON backup')

  const backupPromise = practice.waitForEvent('download')
  await practice.getByRole('button', { name: 'Back up inventory', exact: true }).click()
  const backupPath = await (await backupPromise).path()
  const backup = JSON.parse(await readFile(backupPath!, 'utf8'))
  expect(backup.items).toMatchObject([{ id: 'practice-pbs-1x', amount: 10, room: 'Lab' }])
  await expect(practice.locator('.practice-finished h2')).toHaveText('Practice complete')
  await practice.close()

  expect(await page.evaluate(storageKey => localStorage.getItem(storageKey), STORAGE_KEY)).toBe(normalData)
  await expect(page.getByRole('article', { name: 'Private lab stock, 6 mL' })).toBeVisible()
})

test('the same shelf, query and quantity follow the user from the spreadsheet to the item list', async ({ page }) => {
  await openInventory(page)
  await page.getByTestId('inventory-bookmark-room-surgery').click()
  await page.getByTestId('inventory-add').click()
  const form = page.getByTestId('inventory-dialog')
  await expect(form.getByRole('textbox', { name: 'Room', exact: true })).toHaveValue('Surgery room')
  await form.getByLabel('Item name').fill('Lab tape')
  await form.getByLabel('Storage location').fill('Drawer A')
  await form.getByRole('textbox', { name: 'Unit', exact: true }).fill('rolls')
  await form.getByLabel('Amount in stock').fill('8')
  await form.getByLabel('Reorder point').fill('2')
  await form.getByTestId('inventory-save').click()
  await waitForSavedCount(page, 1)
  await page.getByRole('searchbox', { name: 'Search inventory' }).fill('tape')
  await page.getByRole('button', { name: 'Item list', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Surgery room' })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search inventory' })).toHaveValue('tape')
  await page.getByTestId('inventory-inline-amount').fill('2')
  await page.getByTestId('inventory-inline-record').click()
  await expect(page.getByRole('article', { name: 'Lab tape, 6 rolls' })).toBeVisible()
  await page.getByTestId('inventory-toggle-sheet').click()
  await expect(page.getByLabel('In stock for Lab tape')).toHaveText('6')
})
