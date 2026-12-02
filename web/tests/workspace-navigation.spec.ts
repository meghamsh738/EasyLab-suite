import { createRequire } from 'node:module'
import { expect, test } from '@playwright/test'

const require = createRequire(import.meta.url)
const { buildModuleShellOverlayScript } = require('../../desktop/electron/module-shell.cjs')
const { buildWorkspaceNavigationScript } = require('../../desktop/electron/workspace-navigation.cjs')
const catalog: Record<string, string[][]> = require('../../desktop/electron/workspace-tools.json')

function navigation(id: string) {
  return [buildModuleShellOverlayScript(id, id, [{ id, label: id }]), buildWorkspaceNavigationScript(id, id)].join('\n')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.body.innerHTML = '<main id="root"><section data-testid="samples-card"><h2>Sample inputs</h2><label>Sample ID <input></label></section><button id="generate">Generate plate</button></main>'
    document.querySelector('#generate')!.addEventListener('click', () => { document.body.dataset.generated = 'yes' })
    Object.assign(window, { electronAPI: { returnToSuite: async () => {} } })
  })
})

test('all hosted tool homes have complete offline illustrations and searchable destinations', async ({ page }) => {
  for (const [id, tasks] of Object.entries(catalog)) {
    await page.evaluate(navigation(id))
    const home = page.getByTestId('workspace-home')
    await expect(home).toBeVisible()
    await expect(home.getByRole('button')).toHaveCount(tasks.length)
    await expect.poll(() => home.locator('img').evaluateAll(nodes =>
      nodes.every(node => (node as HTMLImageElement).naturalWidth > 0))).toBe(true)
    await page.getByRole('searchbox').fill('no matched task')
    await expect(home.getByRole('button')).toHaveCount(0)
    await expect(home.getByRole('status')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Sample ID' })).toHaveCount(0)
  }
})

test('keyboard navigation preserves a live draft and never generates results on a shortcut', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(navigation('qpcr-planner'))
  const home = page.getByTestId('workspace-home')
  const search = page.getByRole('searchbox')
  await search.fill('samples')
  await search.press('Tab')
  await page.keyboard.press('Enter')
  const strip = page.getByTestId('workspace-shortcuts')
  await expect(strip).toBeVisible()
  await expect(strip.locator('[data-workspace-action=samples]')).toHaveAttribute('aria-current', 'location')
  const sample = page.getByRole('textbox', { name: 'Sample ID' })
  await sample.fill('001-A')
  await strip.getByRole('button', { name: 'Tool home' }).click()
  await expect(search).toBeFocused()
  await expect(home.getByRole('button')).toHaveCount(4)
  await home.locator('[data-workspace-action=samples]').click()
  await expect(sample).toHaveValue('001-A')
  await expect(page.locator('body')).not.toHaveAttribute('data-generated', 'yes')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect.poll(() => strip.locator('img').evaluateAll(nodes =>
    nodes.every(node => (node as HTMLImageElement).naturalWidth > 0))).toBe(true)
})

test('Notebook restores a saved destination when its records arrive, unless the user has started a different task', async ({ page }) => {
  const script = navigation('labnotebook')
  const rememberCalendar = () => page.evaluate(() => localStorage.setItem('easylab:workspace:labnotebook', 'calendar'))
  const loadRecords = () => page.evaluate(() => {
    document.querySelector('#root')!.insertAdjacentHTML('beforeend', '<section data-testid="calendar" tabindex="-1">Calendar entries</section><div data-testid="entry-list"><button>Saved note</button></div>')
  })
  await rememberCalendar()
  await page.evaluate(script)
  await expect(page.getByTestId('workspace-home')).toBeVisible()
  await loadRecords()
  await expect(page.getByTestId('workspace-shortcuts').locator('[data-workspace-action=calendar]')).toHaveAttribute('aria-current', 'location')
  await page.evaluate(() => {
    document.querySelectorAll('[data-testid="calendar"],[data-testid="entry-list"]').forEach(node => node.remove())
  })
  await page.evaluate(script)
  await page.getByRole('searchbox').fill('attachments')
  await loadRecords()
  await expect(page.getByRole('searchbox')).toHaveValue('attachments')
  await expect(page.getByTestId('workspace-home').getByRole('button')).toHaveCount(1)
})

test('both built-in homes find their labelled objects using a keyboard search', async ({ page }) => {
  for (const [tool, label, query, target] of [
    ['Gel Labeler', 'Find a task', 'pointers', 'Band pointers'],
    ['Lab Inventory', 'Find a category or room', 'surgery', 'Open Surgery room stock sheet'],
  ]) {
    await page.goto('/')
    await page.getByRole('button', { name: 'Open ' + tool, exact: true }).click()
    const field = page.getByRole('searchbox', { name: label })
    await field.fill(query)
    await field.press('Tab')
    await expect(page.getByRole('button', { name: new RegExp(target) })).toBeFocused()
    await field.fill('absent object')
    await expect(page.getByText(/^No matching (tasks|categories or rooms)\./)).toBeVisible()
  }
})

test('Inventory lets a keyboard user choose saved names inside the item form', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Lab Inventory', exact: true }).click()
  await page.getByRole('button', { name: 'Add item', exact: true }).click()
  const form = page.getByTestId('inventory-dialog')
  for (const [label, choice] of [['category', 'Chemicals'], ['room', 'Surgery room']]) {
    const group = form.locator('details').filter({ hasText: 'Choose a saved ' + label })
    await group.locator('summary').press('Enter')
    await group.getByRole('button', { name: choice, exact: true }).press('Enter')
    const input = form.getByRole('textbox', { name: new RegExp('^' + label + '$', 'i') })
    await expect(input).toHaveValue(choice)
    await expect(input).toBeFocused()
    await expect(group.getByRole('button', { name: choice, exact: true })).not.toBeVisible()
  }
})
