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

test('serialized Planner shortcut scrolls to export without activating export', async () => {
  const card = element('Per-well results')
  const dom = {
    querySelectorAll(selector) {
      return selector === '[data-testid="output-card"]' ? [card] : []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('qpcr-planner', 'export')
  assert.equal(result.ok, true)
  assert.equal(card.clicked, 0)
  assert.equal(card.scrolled, 1)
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
  assert.equal(radio.clicked, 1)
  assert.equal(heading.scrolled, 1)
})

test('Y-maze review shortcut focuses its prerequisite and never locks a schedule', async () => {
  const generate = element('Generate Schedule')
  const dom = {
    querySelectorAll(selector) {
      if (selector === '[data-testid="generate-btn"]') return [generate]
      return []
    },
  }
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) }
  const open = browserFunction(openWorkspaceDestination, { document: dom, window })
  const result = await open('ymaze', 'review')
  assert.equal(result.ok, true)
  assert.match(result.message, /Generate a schedule before reviewing/)
  assert.equal(generate.clicked, 0)
  assert.equal(generate.scrolled, 1)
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
