import { createRequire } from 'node:module'
import { test, expect } from '@playwright/test'

const require = createRequire(import.meta.url)
const { buildModuleShellOverlayScript } = require('../../desktop/electron/module-shell.cjs')
const script = buildModuleShellOverlayScript('cdna', 'cDNA Calculator', [
  { id: 'cdna', label: 'cDNA Calculator' }, { id: 'qpcr-planner', label: 'qPCR Planner' },
])

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // The host restores its folder before the first React mount. Wait for that
  // mount before replacing the launcher with this test's module fixture.
  await page.getByTestId('suite-root').waitFor()
  await page.evaluate(() => {
    document.body.innerHTML = '<label>Sample <input aria-label="Sample" value="Sample 1"></label><button>Calculate</button>'
    Object.assign(window, { electronAPI: {
      returnToSuite: async () => { document.documentElement.dataset.destination = 'home' },
      openModuleInSuite: async (id: string) => { document.documentElement.dataset.destination = id },
    } })
  })
  // Electron appends its existing zoom overlay after this script.
  await page.evaluate(script + '\n(() => { document.documentElement.dataset.zoomReady = "true" })()')
  await expect(page.locator('html')).toHaveAttribute('data-zoom-ready', 'true')
})

test('switching tools requires confirmation after edits and cancelling preserves work', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Sample' })
  await input.fill('My unsaved sample')
  const switcher = page.getByRole('combobox', { name: 'Switch tool' })
  await switcher.selectOption('qpcr-planner')
  const dialog = page.getByRole('dialog', { name: 'Leave this tool?' })
  await expect(dialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Keep working' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Leave tool', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(input).toHaveValue('My unsaved sample')
  await expect(switcher).toHaveValue('cdna')
  await expect(page.locator('html')).not.toHaveAttribute('data-destination')
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await page.getByRole('button', { name: 'Leave tool', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-destination', 'home')
})

test('generated work is guarded and shell can be reattached without duplicate controls', async ({ page }) => {
  await page.evaluate(script)
  await expect(page.getByRole('combobox', { name: 'Switch tool' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Calculate', exact: true }).click()
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Keep working' }).click()
  await expect(page.getByRole('button', { name: 'Back to tools', exact: true })).toBeFocused()
})

test('clean navigation and failed launches retain usable controls', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Switch tool' }).selectOption('qpcr-planner')
  await expect(page.locator('html')).toHaveAttribute('data-destination', 'qpcr-planner')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.evaluate(() => Object.assign(window, { electronAPI: {
    returnToSuite: async () => { throw new Error('Could not open the library') },
  } }))
  await page.evaluate(script)
  await page.getByRole('button', { name: 'Back to tools', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Could not open the library')
  await expect(page.getByRole('button', { name: 'Back to tools', exact: true })).toBeEnabled()
  await expect(page.getByRole('combobox', { name: 'Switch tool' })).toBeEnabled()
})

test('plate colours follow module data despite older theme overrides', async ({ page }) => {
  const plateScript = buildModuleShellOverlayScript('elisa-analysis', 'ELISA Analysis', [{ id: 'elisa-analysis', label: 'ELISA Analysis' }])
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<style>.well-square { background: white !important } .page :is(.card,section.card) :is(span,.muted) { color: #102033 !important }</style><div class="page"><section class="card"><div class="well-square" style="background-color: rgb(122, 168, 154)"><span class="well-label">Std1</span></div></section></div>')
  })
  await page.evaluate(plateScript)
  await expect(page.locator('.well-square')).toHaveCSS('background-color', 'rgb(122, 168, 154)')
  await page.locator('.well-square').evaluate(el => { (el as HTMLElement).style.backgroundColor = 'rgb(154, 160, 170)' })
  await expect(page.locator('.well-square')).toHaveCSS('background-color', 'rgb(154, 160, 170)')
  await expect(page.locator('.well-label')).toHaveCSS('color', 'rgb(0, 0, 0)')
  await page.locator('.well-square').evaluate(el => { (el as HTMLElement).style.backgroundColor = 'rgb(31, 91, 255)' })
  await expect(page.locator('.well-label')).toHaveCSS('color', 'rgb(255, 255, 255)')
})

test('Notebook browser handoff preserves work, fits narrow windows and reports launch failures', async ({ page }) => {
  const notebookScript = buildModuleShellOverlayScript('labnotebook', 'Lab Notebook', [{ id: 'labnotebook', label: 'Lab Notebook' }])
  await page.evaluate(() => Object.assign(window, { electronAPI: {
    returnToSuite: async () => {},
    openNotebookInBrowser: async () => { document.documentElement.dataset.browserOpened = 'true'; return 'http://127.0.0.1:18530/' },
  } }))
  await page.evaluate(notebookScript)
  await page.getByRole('textbox', { name: 'Sample' }).fill('Keep this note')
  await page.getByRole('button', { name: 'Open Notebook in browser' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-browser-opened', 'true')
  await expect(page.getByRole('status')).toHaveText('Notebook opened in your browser. Keep Easylab Suite Next open while you work.')
  await expect(page.getByRole('textbox', { name: 'Sample' })).toHaveValue('Keep this note')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.locator('#easylab-module-shell').evaluate(el => {
    const header = el.shadowRoot!.querySelector('header')!
    return header.scrollWidth <= header.clientWidth
  })).toBe(true)
  await page.evaluate(() => Object.assign(window, { electronAPI: {
    returnToSuite: async () => {},
    openNotebookInBrowser: async () => { throw new Error('Browser unavailable') },
  } }))
  await page.evaluate(notebookScript)
  await page.getByRole('button', { name: 'Open Notebook in browser' }).click()
  await expect(page.getByRole('alert')).toHaveText('Browser unavailable')
  await expect(page.getByRole('button', { name: 'Back to tools', exact: true })).toBeEnabled()
})

test('qPCR empty-well legend stays compact despite the legacy empty-state style', async ({ page }) => {
  await page.evaluate(() => {
    document.head.insertAdjacentHTML('beforeend','<style>.empty { min-height: 240px; height: 240px; width: 200px; padding: 32px; }</style>')
    document.body.insertAdjacentHTML('beforeend','<div class="legend"><span class="swatch empty"></span> Empty</div>')
  })
  await page.evaluate(buildModuleShellOverlayScript('qpcr-planner', 'qPCR Planner', [{ id: 'qpcr-planner', label: 'qPCR Planner' }]))
  await expect(page.locator('.swatch.empty')).toHaveCSS('height','14px')
  await expect(page.locator('.swatch.empty')).toHaveCSS('width','14px')
  expect(await page.locator('.legend').evaluate(el=>el.getBoundingClientRect().height)).toBeLessThan(60)
})

test('Practice opens beside the current tool and leaves the draft available at a narrow width', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 760 })
  await page.evaluate(() => Object.assign(window, { electronAPI: {
    returnToSuite: async () => { throw new Error('Unexpected navigation') },
    startPractice: async (id: string) => { document.documentElement.dataset.lesson = id },
  } }))
  await page.evaluate(buildModuleShellOverlayScript('labnotebook', 'Lab Notebook', [{ id: 'labnotebook', label: 'Lab Notebook' }]))
  const draft = page.getByRole('textbox', { name: 'Sample' })
  await draft.fill('Unfinished fictional note')
  await page.getByRole('button', { name: 'Practice', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-lesson', 'labnotebook')
  await expect(draft).toHaveValue('Unfinished fictional note')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.getByRole('button', { name: 'Back to tools' }).evaluate(button => button.getBoundingClientRect().right)).toBeLessThanOrEqual(760)
})

test('Notebook bounds the entry and calendar below the workspace header after a save', async ({ page }) => {
  await page.evaluate(() => {
    document.body.innerHTML = `<div id="root" style="overflow:auto">
      <div class="lab-notebook-app suite-shell" style="min-height:100vh">
        <div class="app-shell" style="display:flex">
          <aside class="sidebar" style="min-height:100vh">Calendar</aside>
          <main class="editor" style="min-height:100vh">
            <h1>Daily entry</h1><button>Edit</button>
          </main>
        </div>
      </div>
    </div>`
  })
  await page.evaluate(buildModuleShellOverlayScript('labnotebook', 'Lab Notebook', [{ id: 'labnotebook', label: 'Lab Notebook' }]))
  await page.evaluate(() => {
    document.documentElement.dataset.easylabWorkspace = 'work'
    document.documentElement.style.setProperty('--easylab-tool-header-height', '120px')
  })
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 840 })
    const bounds = await page.evaluate(() => {
      const root = document.querySelector('#root')!
      root.scrollTop = 90
      return ['.editor', '.sidebar'].map(selector => {
        const rect = document.querySelector(selector)!.getBoundingClientRect()
        return [rect.top, rect.bottom]
      })
    })
    for (const [top, bottom] of bounds) {
      expect(top).toBeGreaterThanOrEqual(120)
      expect(bottom).toBeLessThanOrEqual(840)
    }
  }
})

test('qPCR step heading clears both desktop toolbars', async ({ page }) => {
  // Streamlit positions its header inside the scrollable app viewport.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', `
      <div data-testid="stAppViewContainer" style="position:absolute;inset:0">
        <header data-testid="stHeader" style="position:absolute;height:60px;width:100%"></header>
        <main data-testid="stMainBlockContainer"><p>Step 1 of 7</p></main>
      </div>`)
  })
  await page.evaluate(buildModuleShellOverlayScript('qpcr-analysis', 'qPCR Analysis', [{ id: 'qpcr-analysis', label: 'qPCR Analysis' }]))
  const shell = await page.locator('#easylab-module-shell').boundingBox()
  const streamlit = await page.getByTestId('stHeader').boundingBox()
  const step = await page.getByText('Step 1 of 7', { exact: true }).boundingBox()
  expect(streamlit!.y).toBeGreaterThanOrEqual(shell!.y + shell!.height)
  expect(step!.y).toBeGreaterThanOrEqual(streamlit!.y + streamlit!.height)
})

test('qPCR practice follows the active step after a real confirmation', async ({ page }) => {
  const { buildPracticeShell } = require('../../desktop/electron/practice-shell.cjs')
  await page.evaluate(() => {
    document.body.innerHTML = '<div class="st-key-practice_open"><button>Open practice experiment</button></div>'
      + '<p>Practice experiment · fictional observations for learning the workflow.</p>'
      + '<button>Confirm columns</button><button>Confirm sample map</button>'
      + '<div class="qpcr-active-step" data-step="1">Step 1 of 7 · Import</div>'
      + '<p>Help for STEP 2 OF 7</p>'
  })
  await page.clock.install()
  await page.evaluate(buildPracticeShell('qpcr-analysis'))
  const locate = page.getByRole('button', { name: 'Show me where' })
  const open = page.getByRole('button', { name: 'Open practice experiment', exact: true })
  await locate.click()
  await expect(open).toBeFocused()
  await open.click()
  const instruction = page.locator('#easylab-practice-guide h3')
  await expect(instruction).toContainText('Confirm the instrument columns')
  await page.getByRole('button', { name: 'Confirm columns', exact: true }).click()
  await page.clock.runFor(700) // Two guide polling intervals, still on the Import step.
  await expect(instruction).toContainText('Confirm the instrument columns')
  await page.locator('.qpcr-active-step').evaluate(node => {
    node.setAttribute('data-step', '2')
    node.textContent = 'Step 2 of 7 · Map samples'
  })
  await expect(instruction).toContainText('Confirm the sample map')
})
