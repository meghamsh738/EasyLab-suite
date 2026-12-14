const fs = require('node:fs')
const path = require('node:path')
const catalog = require('./workspace-tools.json')
const { openWorkspaceDestination, recoverableWorkspaceDestination } = require('./workspace-destinations.cjs')

// Runs in the module renderer. Only the chosen navigation ID is stored here.
// Scientific records, stock and files remain under the control of their tools.
function mountWorkspace({ moduleId, label, tasks, css }, openDestination, canRecover) {
  const shell = document.getElementById('easylab-module-shell')
  if (!shell?.shadowRoot || !tasks.length) return
  const host = document.createElement('div')
  host.id = 'easylab-workspace-nav'
  const root = host.attachShadow({ mode: 'open' })
  shell.shadowRoot.querySelector('.actions').before(host)
  const style = document.createElement('style')
  style.textContent = css
  root.append(style)
  const el = (tag, className, parent, text) => {
    const node = document.createElement(tag)
    node.className = className
    if (text) node.textContent = text
    parent.append(node)
    return node
  }
  const landing = el('section', 'landing', root)
  landing.dataset.testid = 'workspace-home'
  landing.setAttribute('aria-labelledby', 'tool-heading')
  const inner = el('div', 'inner', landing)
  const top = el('div', 'top', inner)
  const heading = el('div', '', top)
  const title = el('h1', '', heading, label)
  title.id = 'tool-heading'
  el('p', 'intro', heading, 'Choose a task to get started.')
  const find = el('label', 'find', top, 'Find a task')
  const search = el('input', '', find)
  search.type = 'search'
  search.placeholder = 'Search this tool'
  const cards = el('div', 'objects', inner)
  const empty = el('p', 'empty', inner, 'No matching tasks. Try another word.')
  empty.setAttribute('role', 'status')
  empty.hidden = true
  const bar = el('nav', 'bar', root)
  bar.dataset.testid = 'workspace-shortcuts'
  bar.setAttribute('aria-label', label + ' shortcuts')
  const home = el('button', '', bar, 'Tool home')
  home.type = 'button'
  home.title = 'Tool home'
  home.setAttribute('aria-label', 'Tool home')
  const notice = el('p', 'notice', root)
  notice.setAttribute('role', 'status')
  notice.hidden = true
  const page = document.documentElement
  const storageKey = 'easylab:workspace:' + moduleId
  const remember = id => {
    try {
      if (id) localStorage.setItem(storageKey, id)
      else localStorage.removeItem(storageKey)
    } catch { /* Navigation remains available without browser storage. */ }
  }
  let sequence = 0
  let disposed = false
  let observer = null
  const madeInert = new Map()
  const blockUnderlyingApp = () => {
    for (const child of document.body.children) {
      if (!(child instanceof HTMLElement) || child.inert || child === shell || child.id.startsWith('easylab-') ||
          ['SCRIPT','STYLE','LINK'].includes(child.tagName)) continue
      madeInert.set(child, child.getAttribute('aria-hidden'))
      child.inert = true
      child.setAttribute('aria-hidden', 'true')
    }
  }
  const unblock = () => {
    observer?.disconnect()
    observer = null
    for (const [child, previous] of madeInert) {
      child.inert = false
      if (child.getAttribute('aria-hidden') === 'true') {
        if (previous === null) child.removeAttribute('aria-hidden')
        else child.setAttribute('aria-hidden', previous)
      }
    }
    madeInert.clear()
  }
  const filter = () => {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/)
    for (const card of cards.children) {
      const content = card.textContent.toLocaleLowerCase()
      card.hidden = !words.every(word => content.includes(word))
    }
    empty.hidden = Boolean(cards.querySelector('button:not([hidden])'))
  }
  search.addEventListener('input', filter)
  const showHome = (requested = false) => {
    sequence++
    bar.hidden = true
    bar.setAttribute('aria-busy', 'false')
    landing.hidden = false
    notice.hidden = true
    page.dataset.easylabWorkspace = 'home'
    unblock()
    blockUnderlyingApp()
    observer = new MutationObserver(blockUnderlyingApp)
    observer.observe(document.body, { childList: true })
    if (requested) {
      remember(null)
      search.value = ''
      filter()
      search.focus()
    }
  }
  const select = async id => {
    if (bar.getAttribute('aria-busy') === 'true') return
    bar.setAttribute('aria-busy', 'true')
    const turn = ++sequence
    unblock()
    bar.hidden = false
    landing.hidden = true
    notice.hidden = true
    page.dataset.easylabWorkspace = 'work'
    const buttons = Array.from(bar.querySelectorAll('[data-workspace-action]'))
    for (const button of buttons) button.removeAttribute('aria-current')
    const selected = buttons.find(button => button.dataset.workspaceAction === id)
    selected?.focus({ preventScroll: true })
    // Wait for the compact header to occupy its space before scrolling in the module.
    await new Promise(resolve => requestAnimationFrame(resolve))
    if (turn !== sequence || disposed) return
    let result
    try { result = await openDestination(moduleId, id) }
    catch { result = { ok: false, message: 'This section could not open. Use the controls below or choose another task.' } }
    if (turn !== sequence || disposed) return
    bar.setAttribute('aria-busy', 'false')
    if (result?.ok) {
      const activeId = result.activeId === undefined ? id : result.activeId
      const current = buttons.find(button => button.dataset.workspaceAction === activeId)
      current?.setAttribute('aria-current', 'location')
      // Keep the selected task visible after switching or resuming in a narrow window.
      current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      remember(current?.dataset.workspaceAction)
    } else {
      remember(null)
    }
    if (!result?.ok || result.message) {
      notice.textContent = result?.message || 'Open the required inputs below, then choose this task again.'
      notice.hidden = false
    }
  }
  home.addEventListener('click', () => showHome(true))
  for (const task of tasks) {
    for (const compact of [false, true]) {
      const button = el('button', compact ? '' : 'card', compact ? bar : cards)
      button.type = 'button'
      button.dataset.workspaceAction = task.id
      if (compact) { button.title = task.label; button.setAttribute('aria-label', task.label) }
      const frame = compact ? button : el('span', 'stage', button)
      const image = el('img', '', frame)
      image.alt = ''
      image.src = compact ? task.small : task.image
      el(compact ? 'span' : 'strong', '', button, task.label)
      if (!compact) el('span', 'desc', button, task.description)
      button.addEventListener('click', () => void select(task.id))
    }
  }
  // A prerequisite message reserves its own space, including when it wraps on a phone.
  const reserve = new ResizeObserver(() => {
    if (!disposed) page.style.setProperty('--easylab-tool-header-height', shell.offsetHeight + 'px')
  })
  reserve.observe(shell)
  shell.addEventListener('easylab-dispose', () => {
    disposed = true
    sequence++
    unblock()
    reserve.disconnect()
    delete page.dataset.easylabWorkspace
    page.style.removeProperty('--easylab-tool-header-height')
  }, { once: true })
  // Internal step controls and Next buttons can change the active panel
  // without going through a Suite shortcut. Reflect that change without
  // triggering another navigation or moving focus away from the work.
  const workflow = {
    'qpcr-planner': ['.focus-step-rail', ['samples', null, 'plate', 'mix', 'export']],
    cdna: ['nav[aria-label="Preparation steps"]', ['recipe', 'samples', 'preparation', null]],
    'elisa-analysis': ['nav[aria-label="Analysis steps"]', ['plate', 'standards', 'curve', 'results', 'results']],
    'qpcr-analysis': ['.qpcr-active-step', ['import', null, 'wells', 'methods', 'results', 'results', null]],
  }[moduleId]
  if (workflow) {
    const [selector, shortcuts] = workflow
    const streamlit = moduleId === 'qpcr-analysis'
    const readStep = () => {
      const rail = document.querySelector(selector)
      if (!rail) return -1
      if (streamlit) return Number(rail.dataset.step) - 1
      return Array.from(rail.querySelectorAll('button')).findIndex(button => button.getAttribute('aria-current') === 'step')
    }
    let previous = readStep()
    const steps = new MutationObserver(() => {
      const index = readStep()
      if (index < 0 || index === previous || index >= shortcuts.length) return
      previous = index
      if (disposed || bar.hidden || bar.getAttribute('aria-busy') === 'true') return
      for (const button of bar.querySelectorAll('[data-workspace-action]')) {
        if (button.dataset.workspaceAction === shortcuts[index]) button.setAttribute('aria-current', 'location')
        else button.removeAttribute('aria-current')
      }
      notice.hidden = true
    })
    // Streamlit replaces its step marker on reruns. React keeps its button
    // nodes mounted and changes aria-current.
    steps.observe(document.body, { subtree: true, childList: streamlit, attributes: true,
      attributeFilter: [streamlit ? 'data-step' : 'aria-current'] })
    shell.addEventListener('easylab-dispose', () => steps.disconnect(), { once: true })
  }
  showHome()
  let saved
  try { saved = localStorage.getItem(storageKey) } catch { /* Storage is optional. */ }
  if (!tasks.some(task => task.id === saved)) return
  // Several modules load their local records after did-finish-load. Let their
  // actual controls appear, but never interrupt a user already using the home.
  const readySelector = {
    labnotebook: '[data-testid="entry-list"]',
    cdna: 'nav[aria-label="Preparation steps"] button',
    'elisa-analysis': 'nav[aria-label="Analysis steps"] button',
    'animal-pairing': '[data-testid="animal-data-input"]',
    breeding: '[data-testid="breeders-upload-field"]',
    ymaze: '[data-testid="ymaze-settings-section"]',
  }[moduleId]
  if (!readySelector) return
  const initialTurn = sequence
  const controller = new AbortController()
  const pending = new MutationObserver(tryRecovery)
  const deadline = setTimeout(() => controller.abort(), 15000)
  controller.signal.addEventListener('abort', () => {
    pending.disconnect()
    clearTimeout(deadline)
  }, { once: true })
  function tryRecovery() {
    if (disposed || sequence !== initialTurn) return controller.abort()
    try {
      if (!document.querySelector(readySelector) || !canRecover(moduleId, saved)) return
      controller.abort()
      void select(saved)
    } catch { controller.abort() }
  }
  for (const event of ['pointerdown', 'keydown', 'input']) {
    document.addEventListener(event, () => controller.abort(), { capture: true, signal: controller.signal })
  }
  shell.addEventListener('easylab-dispose', () => controller.abort(), { once: true, signal: controller.signal })
  pending.observe(document.body, { childList: true, subtree: true })
  tryRecovery()
}

function buildWorkspaceNavigationScript(moduleId, label) {
  const entries = catalog[moduleId]
  if (!entries) return ''
  const source = path.join(__dirname, '../../web/public/workspace-art')
  const dir = fs.existsSync(source) ? source : path.join(__dirname, '../../.suite-dist/web/workspace-art')
  const image = filename => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(dir, filename)).toString('base64')
  const tasks = entries.map(([id, art, label, description]) => ({
    id, label, description, image: image(art + '.svg'), small: image(art + '-small.svg'),
  }))
  const css = fs.readFileSync(path.join(__dirname, 'workspace-navigation.css'), 'utf8')
  return ';(' + mountWorkspace.toString() + ')(' + JSON.stringify({ moduleId, label, tasks, css }) +
    ',(' + openWorkspaceDestination.toString() + '),(' + recoverableWorkspaceDestination.toString() + '));'
}

module.exports = { buildWorkspaceNavigationScript }
