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
