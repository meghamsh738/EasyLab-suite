import { test, expect } from '@playwright/test'
import { BUILTIN_LESSONS } from '../src/tools/practice-builtins'

const modules = ['labnotebook', 'cdna', 'qpcr-planner', 'qpcr-analysis', 'elisa-analysis', 'animal-pairing', 'breeding', 'ymaze', 'gel-labeler', 'lab-inventory']
const practiceLabels: Record<string, string> = {
  labnotebook: 'Create and revisit a lab note',
  cdna: 'Choose a feasible RNA sample',
  'qpcr-planner': 'Place and review a qPCR plate plan',
  'qpcr-analysis': 'Choose a qPCR reference and compare groups',
  'elisa-analysis': 'Find and report an out-of-range ELISA result',
  'animal-pairing': 'Balance and constrain animal groups',
  breeding: 'Review parentage before choosing a breeding pair',
  ymaze: 'Save and review a Y-maze protocol',
  'gel-labeler': 'Label a gel image',
  'lab-inventory': 'Back up and export inventory',
}

async function openToolFromLauncher(page: import('@playwright/test').Page, id: string) {
  await page.getByTestId(`module-launch-${id}`).click()
}

test('all tools render without overflow or runtime errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your lab workspace' })).toBeVisible()
  await expect(page.getByTestId('first-use-practice-invite')).toBeVisible()
  await page.getByRole('button', { name: 'Start my work' }).click()
  for (const id of modules) await expect(page.getByTestId(`module-card-${id}`)).toBeVisible()
  await expect(page.getByTestId('suite-signature')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.getByTestId('module-card-ymaze').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight)).toBe(true)
  expect(errors).toEqual([])
})

test('a new profile can open the ten-lesson picker and search by task', async ({ page }) => {
  await page.goto('/')
  const invite = page.getByTestId('first-use-practice-invite')
  await expect(invite).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(invite.getByRole('button')).toHaveCount(2)
  await invite.getByRole('button', { name: 'Practise with an example' }).click()
  await expect(page.getByTestId('first-use-practice-invite')).toHaveCount(0)
  const picker = page.getByTestId('practice-picker')
  await expect(picker).toBeVisible()
  await expect(picker.locator('.practice-picker-row')).toHaveCount(10)
  for (const id of modules) {
    await expect(page.getByTestId(`practice-lesson-${id}`).getByRole('heading', { name: practiceLabels[id] })).toBeVisible()
    await expect(page.getByTestId(`practice-lesson-start-${id}`)).toHaveText('Practice')
  }
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Practice lessons' })).toBeFocused()
  await page.reload()
  await expect(page.getByTestId('first-use-practice-invite')).toHaveCount(0)

  for (const [phrase, id] of [['write experiment notes', 'labnotebook'], ['place samples', 'qpcr-planner'], ['check low stock', 'lab-inventory']]) {
    await page.getByRole('searchbox').fill(phrase)
    await expect(page.getByTestId(`module-card-${id}`)).toBeVisible()
    await expect(page.locator('.module-row')).toHaveCount(1)
  }
})

test('Start my work dismisses the invitation for this profile', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('first-use-practice-invite')).toBeVisible()
  await page.getByRole('button', { name: 'Start my work' }).click()
  await expect(page.getByTestId('first-use-practice-invite')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('first-use-practice-invite')).toHaveCount(0)
})

test('all ten tools keep a practice picker and show recorded completion badges', async ({ page }) => {
  await page.addInitScript(ids => Object.assign(window, { electronAPI: { getCompletedPractice: async () => ids } }), modules)
  await page.goto('/')
  for (const id of modules) {
    await expect(page.getByTestId(`module-practice-${id}`)).toHaveText('Practice')
    await expect(page.getByTestId(`module-practice-${id}`)).toHaveAccessibleName(`Practice: ${practiceLabels[id]}`)
    await expect(page.getByTestId(`module-card-${id}`).getByText('Practice complete')).toBeVisible()
  }
})

test('web practice opens a separate built-in example and Show me focuses the highlighted control', async ({ page }) => {
  await page.goto('/?practice=cdna')
  await expect(page.getByTestId('suite-root')).toBeVisible()
  await expect(page.getByTestId('practice-experience')).toHaveCount(0)
  await page.getByTestId('module-practice-cdna').click()
  await expect(page.getByRole('dialog', { name: 'Practise in the desktop app' })).toBeVisible()
  await page.getByRole('button', { name: 'Got it' }).click()

  const [practiceWindow] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByTestId('module-practice-gel-labeler').click(),
  ])
  await expect(practiceWindow).toHaveURL(/practice=gel-labeler/)
  await expect(practiceWindow.getByRole('heading', { name: 'Label a gel image' })).toBeVisible()
  const laneButton = practiceWindow.locator('[data-practice-anchor="gel-place-lane"]')
  await expect(laneButton).toBeVisible()
  await practiceWindow.getByRole('button', { name: 'Show me' }).click()
  await expect(laneButton).toBeFocused()
  await expect(laneButton).toHaveClass(/practice-spotlight/)

  await practiceWindow.evaluate(() => window.dispatchEvent(new CustomEvent('easylab-practice-progress', { detail: { id: 'gel-labeler', step: 1 } })))
  await expect(practiceWindow.getByText(`Step 1 of ${BUILTIN_LESSONS['gel-labeler'].steps.length}`)).toBeVisible()
  await practiceWindow.getByRole('button', { name: 'Place lane label' }).click()
  const stage = practiceWindow.getByTestId('gel-stage')
  await expect(stage).toBeFocused()
  await stage.press('Enter')
  await expect(practiceWindow.getByText(`Step 2 of ${BUILTIN_LESSONS['gel-labeler'].steps.length}`)).toBeVisible()
  await practiceWindow.close()
})

test('search and category filters combine, persist and reset from an empty result', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Planning 2', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Planning 2', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('searchbox').fill('qPCR')
  await expect(page.getByTestId('module-card-qpcr-planner')).toBeVisible()
  await expect(page.getByTestId('module-card-qpcr-analysis')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('searchbox')).toHaveValue('qPCR')
  await expect(page.getByTestId('module-card-qpcr-planner')).toBeVisible()
  await page.getByRole('searchbox').fill('missing tool')
  await expect(page.getByTestId('suite-empty')).toBeVisible()
  await page.getByRole('button', { name: 'Show all tools' }).click()
  await expect(page.locator('.module-row')).toHaveCount(10)
  await expect(page.getByRole('searchbox')).toBeFocused()
  await page.getByRole('searchbox').fill('Plan reactions')
  await expect(page.getByTestId('module-card-cdna')).toBeVisible()
  await expect(page.locator('.module-row')).toHaveCount(1)
})

test('desktop notice has a name, traps focus and returns focus on Escape', async ({ page }) => {
  await page.goto('/')
  const opener = page.getByTestId('module-launch-cdna')
  await expect(page.getByTestId('first-use-practice-invite')).toBeVisible()
  await openToolFromLauncher(page, 'cdna')
  await expect(page.getByTestId('first-use-practice-invite')).toHaveCount(0)
  const dialog = page.getByRole('dialog', { name: 'Open in the desktop app' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Got it' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  expect(await page.evaluate(() => document.querySelector('dialog')?.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('failed launch retries the same module and background startup rejection is handled', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    let attempts = 0
    Object.assign(window, { electronAPI: {
      getSuiteInfo: async () => ({ version: 'test', platform: 'test', name: 'Easylab Suite' }),
      prewarmModule: async () => { throw new Error('Offline') },
      openModuleInSuite: async (id: string) => { attempts++; document.documentElement.dataset.launch = `${id}:${attempts}`; if (attempts === 1) throw new Error('Backend unavailable') },
    } })
  })
  await page.goto('/')
  await openToolFromLauncher(page, 'cdna')
  await expect(page.getByRole('alert')).toContainText('Backend unavailable')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-launch', 'cdna:2')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('pending launch prevents a second tool from starting', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { electronAPI: {
    openModuleInSuite: () => new Promise(() => {}),
  } }))
  await page.goto('/')
  await openToolFromLauncher(page, 'cdna')
  await expect(page.getByRole('status').filter({ hasText: 'Opening cDNA Calculator' })).toBeVisible()
  for (const id of modules) await expect(page.getByTestId(`module-launch-${id}`)).toBeDisabled()
})

test('mobile library keeps navigation, launch actions and modal within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Behaviour', exact: true }).click()
  await expect(page.getByTestId('module-card-ymaze')).toBeVisible()
  await openToolFromLauncher(page, 'ymaze')
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.getByRole('dialog').evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByTestId('module-launch-ymaze')).toBeFocused()
})


test('both built-in tools open from the library and return to the initiating button', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  for (const name of ['Gel Labeler', 'Lab Inventory']) {
    const launch = page.getByRole('button', { name: `Open ${name}`, exact: true })
    await openToolFromLauncher(page, name === 'Gel Labeler' ? 'gel-labeler' : 'lab-inventory')
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    const practicePopup = page.waitForEvent('popup')
    await page.getByRole('button', { name: 'Try practice lesson' }).click()
    const example = await practicePopup
    await expect(example.getByTestId('practice-experience')).toBeVisible()
    await example.close()
    await page.getByRole('button', { name: /back to tools/i }).click()
    await expect(launch).toBeFocused()
  }
  expect(errors).toEqual([])
})
