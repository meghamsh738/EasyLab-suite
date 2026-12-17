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
  // The host restores its folder before the first React mount. Wait for that
  // mount before replacing the launcher with this test's module fixture.
  await page.getByTestId('suite-root').waitFor()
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

test('Planner shortcuts return from the recipe without computing or discarding input', async ({ page }) => {
  await page.evaluate(() => {
    const samples = document.querySelector<HTMLElement>('[data-testid="samples-card"]')!
    samples.querySelector('input')!.value = 'Demo-4'
    samples.remove()
    const plate = document.createElement('button')
    plate.dataset.testid = 'plate-tab'
    plate.setAttribute('aria-pressed', 'false')
    plate.textContent = 'Plate layout'
    plate.onclick = () => {
      plate.setAttribute('aria-pressed', 'true')
      plate.after(samples)
    }
    document.querySelector('#root')!.prepend(plate)
  })
  await page.evaluate(navigation('qpcr-planner'))
  await page.getByTestId('workspace-home').locator('[data-workspace-action=samples]').click()
  await expect(page.getByTestId('plate-tab')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('textbox', { name: 'Sample ID' })).toHaveValue('Demo-4')
  await expect(page.locator('body')).not.toHaveAttribute('data-generated', 'yes')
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

test('long animal result tables end before the footer and their rows receive clicks', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.addStyleTag({ content: `
    .app-bg { display: flex; flex-direction: column; height: 100dvh !important; overflow: hidden !important }
    .app-shell { display: grid; height: calc(100dvh - 24px) !important; min-height: 0 }
    td { height: 100px }
    footer { margin-top: auto }
  ` })
  for (const id of ['animal-pairing', 'breeding', 'ymaze']) {
    await page.evaluate(id => {
      const rows = Array.from({ length: 28 }, (_, i) => '<tr><td>Animal ' + (i + 1) + '</td></tr>').join('')
      document.querySelector('#root')!.innerHTML = '<div class="app-bg ' + id + '-app"><main class="app-shell"><table>' +
        rows + '</table></main><footer>Author</footer></div>'
    }, id)
    await page.evaluate(buildModuleShellOverlayScript(id, id, [{ id, label: id }]))
    const table = page.getByRole('table')
    const footer = page.locator('#root footer')
    const bottom = await table.evaluate(element => element.getBoundingClientRect().bottom)
    expect(await footer.evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom - 1)
    await table.getByText('Animal 24', { exact: true }).click({ timeout: 2000 })
  }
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

test('assay lessons retain interactive steps when the Suite shortcut bar is absent', async ({ page }) => {
  await page.addStyleTag({ path: require.resolve('../../desktop/electron/practice-layout.css') })
  for (const [id, label] of [['cdna', 'Preparation steps'], ['elisa-analysis', 'Analysis steps']]) {
    await page.evaluate(([id, label]) => {
      document.documentElement.dataset.easylabModule = id
      document.documentElement.dataset.easylabPracticing = id
      document.body.innerHTML = '<div id="easylab-module-shell">Suite</div><nav><button>Review</button></nav>'
      document.querySelector('nav')!.setAttribute('aria-label', label)
      document.querySelector('button')!.addEventListener('click', event => {
        (event.currentTarget as HTMLButtonElement).textContent = 'Reviewed'
      })
    }, [id, label])
    await expect(page.locator('#easylab-module-shell')).toBeHidden()
    await page.getByRole('navigation', { name: label }).getByRole('button', { name: 'Review', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Reviewed' })).toBeVisible()
  }
})

test('cDNA resumes a saved sample draft when the new step strip loads', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('easylab:workspace:cdna', 'samples')
    localStorage.setItem('easylab-next:cdna:experiment:v1', JSON.stringify({ raw_text: 'Demo A' }))
  })
  await page.evaluate(navigation('cdna'))
  await expect(page.getByTestId('workspace-home')).toBeVisible()
  await page.evaluate(() => {
    const nav = document.createElement('nav')
    nav.setAttribute('aria-label', 'Preparation steps')
    nav.innerHTML = '<button>✓ Samples</button>'
    nav.querySelector('button')!.onclick = () => {
      const field = document.createElement('textarea')
      field.setAttribute('aria-label', 'Sample table')
      field.value = 'Demo A'
      nav.after(field)
    }
    document.querySelector('#root')!.prepend(nav)
  })
  await expect(page.getByRole('textbox', { name: 'Sample table' })).toHaveValue('Demo A')
  await expect(page.getByTestId('workspace-shortcuts').locator('[data-workspace-action=samples]')).toHaveAttribute('aria-current', 'location')
  await expect(page.locator('body')).not.toHaveAttribute('data-generated', 'yes')
})

test('desktop Focus keeps shortcuts in the single application bar with work directly below it', async ({ page }) => {
  await page.evaluate(navigation('qpcr-planner'))
  await page.getByTestId('workspace-home').locator('[data-workspace-action=samples]').click()
  const strip = page.getByTestId('workspace-shortcuts')
  await expect(strip).toBeVisible()
  const bounds = await strip.boundingBox()
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(54)
  await expect(page.locator('body')).toHaveCSS('padding-top', '54px')
  expect((await page.locator('#root').boundingBox())!.y).toBeGreaterThanOrEqual(54)
  await expect(page.getByRole('combobox', { name: 'Switch tool' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to tools' })).toBeVisible()
})

test('Planner opens the real recipe step without computing, then returns to the sample draft', async ({ page }) => {
  await page.evaluate(() => {
    const samples = document.querySelector<HTMLElement>('[data-testid="samples-card"]')!
    samples.querySelector('input')!.value = 'Sample-A'
    const mix = document.createElement('section')
    mix.id = 'focus-mix'
    mix.textContent = 'Reaction recipe'
    mix.hidden = true
    samples.after(mix)
    for (const id of ['step-samples', 'recipe-tab']) {
      const button = document.createElement('button')
      button.dataset.testid = id
      button.onclick = () => {
        samples.hidden = id === 'recipe-tab'
        mix.hidden = !samples.hidden
      }
      document.querySelector('#root')!.prepend(button)
    }
  })
  await page.evaluate(navigation('qpcr-planner'))
  await page.getByTestId('workspace-home').locator('[data-workspace-action=mix]').click()
  await expect(page.locator('#focus-mix')).toBeVisible()
  await expect(page.getByTestId('workspace-shortcuts').locator('[data-workspace-action=mix]')).toHaveAttribute('aria-current', 'location')
  await page.getByTestId('workspace-shortcuts').locator('[data-workspace-action=samples]').click()
  await expect(page.getByRole('textbox', { name: 'Sample ID' })).toHaveValue('Sample-A')
  await expect(page.locator('body')).not.toHaveAttribute('data-generated', 'yes')
})

test('a worksheet step change clears the old prerequisite and follows the selected step without moving focus', async ({ page }) => {
  await page.evaluate(() => {
    const nav = document.createElement('nav')
    nav.setAttribute('aria-label', 'Preparation steps')
    nav.innerHTML = '<button aria-current="step">Recipe</button><button>Samples</button><button>Review &amp; export</button>'
    const field = document.createElement('textarea')
    field.setAttribute('aria-label', 'Sample table')
    nav.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
      if (button.textContent === 'Samples') nav.after(field)
      else field.remove()
      nav.querySelector('[aria-current]')?.removeAttribute('aria-current')
      button.setAttribute('aria-current', 'step')
    }))
    document.querySelector('#root')!.prepend(nav)
  })
  await page.evaluate(navigation('cdna'))
  await page.getByTestId('workspace-home').locator('[data-workspace-action=preparation]').click()
  const active = page.getByTestId('workspace-shortcuts').locator('[aria-current=location]')
  const notice = page.getByText('Add or load a sample list before preparing the reaction.')
  await expect(notice).toBeVisible()
  await expect(active).toHaveAttribute('data-workspace-action', 'samples')
  const recipe = page.getByRole('navigation', { name: 'Preparation steps' }).getByRole('button', { name: 'Recipe' })
  await recipe.click()
  await expect(active).toHaveAttribute('data-workspace-action', 'recipe')
  await expect(recipe).toBeFocused()
  await expect(notice).toBeHidden()
  await expect(page.locator('body')).not.toHaveAttribute('data-generated', 'yes')
})
