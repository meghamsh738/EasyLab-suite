const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const catalog = require('../desktop/electron/workspace-tools.json')
const {
  openWorkspaceDestination,
  recoverableWorkspaceDestination,
} = require('../desktop/electron/workspace-destinations.cjs')

const browserFunction = (fn, globals = {}) => vm.runInNewContext(`(${fn.toString()})`, {
  Date,
  Promise,
  setTimeout,
  ...globals,
})

const element = (text = '') => ({
  innerText: text,
  textContent: text,
  disabled: false,
  hidden: false,
  clicked: 0,
  focused: 0,
  scrolled: 0,
  attributes: {},
  matches: () => false,
  hasAttribute(name) { return name in this.attributes },
  setAttribute(name, value) { this.attributes[name] = value },
  getAttribute(name) { return this.attributes[name] ?? null },
  querySelector() { return null },
  closest() { return null },
  focus() { this.focused += 1 },
  scrollIntoView() { this.scrolled += 1 },
  click() { this.clicked += 1 },
})

test('all eight hosted modules publish the approved shortcut order', () => {
  const expected = {
    labnotebook: ['today', 'calendar', 'attachments'],
    cdna: ['recipe', 'samples', 'preparation'],
    'qpcr-planner': ['samples', 'plate', 'mix', 'export'],
    'qpcr-analysis': ['import', 'wells', 'methods', 'results'],
    'elisa-analysis': ['plate', 'standards', 'curve', 'results'],
    'animal-pairing': ['roster', 'groups', 'review'],
    breeding: ['parents', 'targets', 'candidates'],
    ymaze: ['arms', 'schedule', 'review'],
  }
  for (const [moduleId, ids] of Object.entries(expected)) {
    assert.deepEqual(catalog[moduleId].map((action) => action[0]), ids)
  }
  assert.deepEqual(Object.keys(catalog).sort(), Object.keys(expected).sort())
})

test('notebook Today shortcut opens only the saved entry for today', async () => {
  const now = new Date()
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const entry = element('Saved daily entry')
  entry.attributes['data-workspace-entry-date'] = date
  const createToday = element('Create today entry')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-workspace-entry-date]') return [entry]
      if (selector === 'button') return [createToday]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('labnotebook', 'today')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'today')
  assert.equal(entry.clicked, 1)
  assert.equal(createToday.clicked, 0)
})

test('serialized Planner shortcut scrolls to export without activating export', async () => {
  const card = element('Per-well results')
  const reviewGate = element('Plan reviewed')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="output-card"]') return [card]
      if (selector === '[data-testid="plan-review-gate"]') return [reviewGate]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('qpcr-planner', 'export')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'export')
  assert.equal(card.clicked, 0)
  assert.equal(card.scrolled, 1)
})

test('Planner export prerequisite focuses calculation without running it', async () => {
  const output = element('Per-well results')
  const calculate = element('Calculate plan')
  const exportButton = element('Export plan')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="output-card"]') return [output]
      if (selector === '[data-testid="calculate-btn"]') return [calculate]
      if (selector === 'button') return [calculate, exportButton]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('qpcr-planner', 'export')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'plate')
  assert.match(result.message, /Compute the plan before exporting/)
  assert.equal(calculate.clicked, 0)
  assert.equal(calculate.focused, 1)
  assert.equal(exportButton.clicked, 0)
})

test('serialized qPCR Analysis shortcut only clicks the safe step radio', async () => {
  const radio = element('3. Review wells')
  const heading = element('Review wells')
  heading.attributes['data-step'] = '3'
  const dom = {
    body: element(''),
    querySelectorAll(selector) {
      if (selector === '[data-testid="stSidebar"] [role="radiogroup"] label') return [radio]
      if (selector === '.qpcr-active-step') return [heading]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('qpcr-analysis', 'wells')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'wells')
  assert.equal(radio.clicked, 1)
  assert.equal(heading.scrolled, 1)
})

test('qPCR results prerequisite routes to Map samples as the wells action', async () => {
  let activeStep = '5'
  const mapRadio = element('2. Map samples')
  const resultsRadio = element('5. Results')
  const activate = (radio, number) => {
    radio.click = () => {
      radio.clicked += 1
      activeStep = number
    }
  }
  activate(mapRadio, '2')
  activate(resultsRadio, '5')
  const heading = element('Active step')
  heading.getAttribute = (name) => name === 'data-step' ? activeStep : null
  const sidebar = element('Approved steps: Import · Review wells · Methods')
  const calculate = element('Calculate reviewed results')
  calculate.disabled = true
  const grid = element('Sample mapping table')
  const dom = {
    body: element('Results need prerequisite review'),
    querySelectorAll(selector) {
      if (selector === '[data-testid="stSidebar"] [role="radiogroup"] label') return [mapRadio, resultsRadio]
      if (selector === '.qpcr-active-step') return [heading]
      if (selector === '[data-testid="stSidebar"]') return [sidebar]
      if (selector === 'button') return [calculate]
      if (selector === '[data-testid="stDataFrame"]') return [grid]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('qpcr-analysis', 'results')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'wells')
  assert.match(result.message, /Complete the Map samples step/)
  assert.equal(resultsRadio.clicked, 1)
  assert.equal(mapRadio.clicked, 1)
  assert.equal(grid.focused, 1)
  assert.equal(calculate.clicked, 0)
})

test('cDNA preparation prerequisite opens Samples and focuses its input', async () => {
  const samplesTab = element('✓ Samples')
  const sampleInput = element('Sample table')
  sampleInput.value = ''
  const calculate = element('Calculate reaction')
  const save = element('Save experiment')
  const exportButton = element('Export reaction')
  const lock = element('Lock review')
  const dom = {
    body: element('No samples loaded'),
    querySelectorAll(selector) {
      if (selector === 'nav[aria-label="Preparation steps"] button') return [samplesTab]
      if (selector === 'textarea[aria-label="Sample table"]') return samplesTab.clicked ? [sampleInput] : []
      if (selector === 'button') return [samplesTab, calculate, save, exportButton, lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('cdna', 'preparation')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'samples')
  assert.equal(samplesTab.clicked, 1)
  assert.equal(sampleInput.focused, 1)
  assert.deepEqual([calculate, save, exportButton, lock].map((button) => button.clicked), [0, 0, 0, 0])
})

test('cDNA with a sample list opens Preparation without calculating or exporting', async () => {
  const tabs = ['Recipe', 'Samples', 'Preparation', 'Export'].map((name) => element(name))
  const input = element('Sample table')
  input.value = 'Demo row'
  const heading = element('Preparation')
  const dom = {
    body: element('Review a saved list'),
    querySelectorAll(selector) {
      if (selector === 'nav[aria-label="Preparation steps"] button') return tabs
      if (selector === 'textarea[aria-label="Sample table"]') return [input]
      if (selector === 'h2') return [heading]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('cdna', 'preparation')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'preparation')
  assert.deepEqual(tabs.map(tab => tab.clicked), [0, 0, 1, 0])
})

test('ELISA prerequisite opens Import and focuses reader data without approving or exporting', async () => {
  const importTab = element('Import & map')
  const standardsTab = element('Standards & blanks')
  const curveTab = element('Review fit')
  const concentrationsTab = element('Concentrations')
  const readerInput = element('Reader output')
  readerInput.value = ''
  const calculate = element('Calculate concentrations')
  const approve = element('Approve fit')
  const exportButton = element('Export results')
  const lock = element('Lock review')
  const nav = [importTab, standardsTab, curveTab, concentrationsTab]
  const dom = {
    querySelector(selector) {
      return selector === 'textarea[aria-label="Reader output"]' ? readerInput : null
    },
    querySelectorAll(selector) {
      if (selector === 'nav[aria-label="Analysis steps"] button') return nav
      if (selector === 'textarea[aria-label="Reader output"]') return [readerInput]
      if (selector === 'button') return [...nav, calculate, approve, exportButton, lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('elisa-analysis', 'results')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'plate')
  assert.equal(importTab.clicked, 1)
  assert.equal(readerInput.focused, 1)
  assert.deepEqual([calculate, approve, exportButton, lock].map((button) => button.clicked), [0, 0, 0, 0])
})

test('animal-pairing review prerequisite focuses roster without processing', async () => {
  const roster = element('Animal roster')
  roster.value = ''
  const process = element('Process roster')
  const save = element('Save pairing')
  const exportButton = element('Export groups')
  const lock = element('Lock review')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="animal-data-input"]') return [roster]
      if (selector === '[data-testid="pairing-results-panel"]') return [element('Results will appear here after processing')]
      if (selector === '[data-testid="process-btn"]') return [process]
      if (selector === 'button') return [process, save, exportButton, lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('animal-pairing', 'review')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'roster')
  assert.equal(roster.focused, 1)
  assert.deepEqual([process, save, exportButton, lock].map((button) => button.clicked), [0, 0, 0, 0])
})

test('breeding candidate prerequisite routes to parent records without starting a pairing', async () => {
  const parentSection = element('Parent records')
  const exampleToggle = element('Use example data')
  exampleToggle.closest = (selector) => selector === '.sidebar-section' ? parentSection : null
  parentSection.querySelector = () => exampleToggle
  const results = element('Waiting for parent records')
  const process = element('Pair candidates')
  const exportButton = element('Export candidates')
  const lock = element('Lock review')
  const dom = {
    body: element('Loaded breeders: 0'),
    querySelectorAll(selector) {
      if (selector === '[data-testid="breeding-results-panel"]') return [results]
      if (selector === '[data-testid="breeding-use-example-toggle"]') return [exampleToggle]
      if (selector === '[data-testid="process-btn"]') return [process]
      if (selector === 'button') return [exampleToggle, process, exportButton, lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('breeding', 'candidates')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'parents')
  assert.equal(exampleToggle.focused, 1)
  assert.deepEqual([exampleToggle.clicked, process.clicked, exportButton.clicked, lock.clicked], [0, 0, 0, 0])
})

test('breeding shortcut distinguishes loaded records from a completed review', async () => {
  const panel = element('Compare records')
  const process = element('Review selection')
  const dom = {
    body: element('Loaded breeders: 4'),
    querySelectorAll(selector) {
      if (selector === '[data-testid="breeding-results-panel"]') return [panel]
      if (selector === '[data-testid="process-btn"]') return [process]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const before = await open('breeding', 'candidates')
  assert.match(before.message, /create candidates/)
  assert.equal(process.focused, 1)
  panel.querySelector = selector => selector.includes('.pair-review-layout') ? element('Candidate pairs') : null
  const after = await open('breeding', 'candidates')
  assert.equal(after.ok, true)
  assert.equal(after.activeId, 'candidates')
  assert.equal(after.message, undefined)
  assert.equal(panel.focused, 1)
  assert.equal(process.focused, 1)
  assert.equal(process.clicked, 0)
})

test('Y-maze review shortcut focuses its prerequisite and never locks a schedule', async () => {
  const animals = element('Animal roster')
  animals.value = 'A01'
  const generate = element('Generate Schedule')
  const lock = element('Lock schedule')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="ymaze-animal-input"]') return [animals]
      if (selector === '[data-testid="generate-btn"]') return [generate]
      if (selector === '[data-testid="ymaze-review-lock-btn"]') return [lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('ymaze', 'review')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, 'schedule')
  assert.match(result.message, /Generate a schedule before reviewing/)
  assert.equal(generate.clicked, 0)
  assert.equal(generate.scrolled, 1)
  assert.equal(lock.clicked, 0)
})

test('Y-maze review with no roster focuses animal input and clears the active shortcut', async () => {
  const animals = element('Animal roster')
  animals.value = ''
  const generate = element('Generate schedule')
  const lock = element('Lock schedule')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="ymaze-animal-input"]') return [animals]
      if (selector === '[data-testid="generate-btn"]') return [generate]
      if (selector === '[data-testid="ymaze-review-lock-btn"]') return [lock]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('ymaze', 'review')
  assert.equal(result.ok, true)
  assert.equal(result.activeId, null)
  assert.match(result.message, /Enter animal data before generating/)
  assert.equal(animals.focused, 1)
  assert.deepEqual([generate.clicked, lock.clicked], [0, 0])
})

test('resume requires automatically restored work and excludes explicit-open workflows', () => {
  const saved = new Map([
    ['easylab-next:cdna:experiment:v1', JSON.stringify({ revision: 3, raw_text: 'sample\t10\t2', source_copies: [], recipe: {} })],
    ['easylab-next:ymaze:reviewed-run:v1', JSON.stringify({ format: 'easylab-ymaze-run', version: 1, reviewed: true, schedule: {} })],
  ])
  const window = { localStorage: { getItem: (key) => saved.get(key) ?? null } }
  const document = { querySelector: () => null, querySelectorAll: () => [] }
  const recover = browserFunction(recoverableWorkspaceDestination, { window, document })
  assert.equal(recover('cdna', 'samples'), true)
  assert.equal(recover('cdna', 'preparation'), false)
  assert.equal(recover('qpcr-planner', 'samples'), false)
  assert.equal(recover('qpcr-analysis', 'results'), false)
  assert.equal(recover('ymaze', 'review'), true)
  saved.set('easylab-next:ymaze:reviewed-run:v1', JSON.stringify({ format: 'easylab-ymaze-run', version: 1, reviewed: false, schedule: {} }))
  assert.equal(recover('ymaze', 'review'), false)
})

test('Y-maze shortcuts switch between day and assignment views without regenerating or locking', async () => {
  const animals = { ...element(), value: 'Demo animal' }
  const tabs = [element('Schedule'), element('Assignments'), element('Balance & rules')]
  const day = element()
  const assignments = element()
  const generate = element()
  const lock = element()
  let selected = 'Balance & rules'
  for (const tab of tabs) tab.click = () => { selected = tab.innerText }
  const document = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="ymaze-animal-input"]') return [animals]
      if (selector === '.schedule-view-tabs') return [element()]
      if (selector === '.schedule-view-tabs button') return tabs
      if (selector === '[data-testid="ymaze-day-table"]' && selected === 'Schedule') return [day]
      if (selector === '[data-testid="ymaze-assignment-table"]' && selected === 'Assignments') return [assignments]
      if (selector === '[data-testid="generate-btn"]') return [generate]
      if (selector === '[data-testid="ymaze-review-lock-btn"]') return [lock]
      return []
    },
  }
  const open = browserFunction(openWorkspaceDestination, { document, window: {} })
  assert.equal((await open('ymaze', 'arms')).activeId, 'arms')
  assert.equal(assignments.focused, 1)
  assert.equal((await open('ymaze', 'schedule')).activeId, 'schedule')
  assert.equal(day.focused, 1)
  assert.equal(generate.clicked + lock.clicked, 0)
})
