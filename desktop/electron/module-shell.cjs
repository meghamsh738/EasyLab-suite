const fs = require('node:fs')
const path = require('node:path')
const { toolIdentity } = require('./tool-identity.cjs')

// Suite-owned presentation is applied to bundled modules without changing their data or calculations.
function mountModuleShell({ inWorkspace, moduleId, label, modules, theme, shellCss, flask, identity }) {
  const api = window.electronAPI
  if (!api?.returnToSuite) return
  const previousShell = document.getElementById('easylab-module-shell')
  previousShell?.dispatchEvent(new Event('easylab-dispose'))
  previousShell?.remove()
  document.getElementById('easylab-module-theme')?.remove()
  document.documentElement.dataset.easylabModule = moduleId
  const style = document.createElement('style')
  style.id = 'easylab-module-theme'
  style.textContent = theme
  document.head.append(style)

  const shell = document.createElement('div')
  shell.id = 'easylab-module-shell'
  // Shadow DOM prevents module button, select and modal styles from leaking into navigation.
  shell.style.setProperty('--tool-accent', identity.accent)
  const root = shell.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>${shellCss}</style>
    <header aria-label="Suite navigation">
      <div class="identity">
        <button class="home brand" type="button" aria-label="Back to tools" title="Back to tools">
          <img width="32" height="32" alt="" src="${flask}"><span>EasyLab</span>
        </button>
        <div class="switcher">
          <img class="tool-icon" alt="">
          <label class="sr-only" for="tool-switcher">Switch tool</label>
          <select id="tool-switcher"></select>
        </div>
      </div>
      <div class="actions">
        <button class="browser" type="button" aria-label="Open Notebook in browser" hidden>
          <span class="browser-long">Open in browser</span><span class="browser-short">Browser</span>
        </button>
        <button class="practice" type="button">Practice</button>
      </div>
    </header>
    <p class="error" role="alert" hidden></p>
    <p class="message" role="status" hidden></p>
    <dialog aria-labelledby="leave-heading">
      <h2 id="leave-heading">Leave this tool?</h2>
      <p>Changes in this tool may be lost. Export any results you want to keep before leaving.</p>
      <div class="dialog-actions">
        <button class="stay" type="button">Keep working</button>
        <button class="leave" type="button">Leave tool</button>
      </div>
    </dialog>`
  root.querySelector('.tool-icon').src = identity.icon
  shell.setAttribute('aria-label', label)
  const select = root.querySelector('select')
  for (const module of modules) {
    const option = document.createElement('option')
    option.value = module.id
    option.textContent = module.label
    select.append(option)
  }
  select.value = moduleId
  const home = root.querySelector('.home')
  const practiceButton = root.querySelector('.practice')
  practiceButton.hidden = typeof api.startPractice !== 'function'
  practiceButton.addEventListener('click', async () => {
    practiceButton.disabled = true
    practiceButton.textContent = 'Opening practice…'
    error.hidden = true
    try { await api.startPractice(moduleId) }
    catch (reason) { error.textContent = reason.message || 'Practice could not open.'; error.hidden = false }
    finally { practiceButton.disabled = false; practiceButton.textContent = 'Practice' }
  })
  const browserButton = root.querySelector('.browser')
  browserButton.hidden = inWorkspace || moduleId !== 'labnotebook' || typeof api.openNotebookInBrowser !== 'function'
  const dialog = root.querySelector('dialog')
  const error = root.querySelector('.error')
  const message = root.querySelector('.message')
  let edited = false
  let busy = false
  let destination = null
  let trigger = null
  const controller = new AbortController()
  shell.addEventListener('easylab-dispose', () => controller.abort(), { once: true })
  if (inWorkspace) {
    dialog.querySelector('p').textContent = 'EasyLab will save your working draft in the selected folder. Export any finished results you want to keep separately.'
  }
  if (inWorkspace && moduleId === 'qpcr-analysis') {
    // Streamlit writes through its Python process. Do not stop that process
    // while the last pasted value is still travelling through the component.
    const grid = () => document.querySelector('iframe[title*="easylab_paste_grid"]')
      ?.contentDocument?.querySelector('[data-paste-text]')
    const sha = async value => {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    }
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
    let pendingText
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.data?.type !== 'streamlit:setComponentValue') return
      const frame = document.querySelector('iframe[title*="easylab_paste_grid"]')
      if (frame && event.source === frame.contentWindow) pendingText = event.data.value
    }, {signal:controller.signal})
    window.__easyLabFlush = async () => {
      const focused = document.activeElement
      const frame = document.querySelector('iframe[title*="easylab_paste_grid"]')
      const text = frame ? (grid()?.dataset.pasteText ?? pendingText) : undefined
      if (focused?.matches('input,textarea,[contenteditable=true]')) focused.blur()
      const wanted = typeof text === 'string' ? await sha(text) : null
      const deadline = Date.now() + 8000
      // Give a just-blurred native widget time to dispatch its change.
      if (focused?.matches('input,textarea,[contenteditable=true]')) await wait(180)
      let reason = 'The working draft is still saving. Wait a moment, then try again.'
      do {
        const node = document.querySelector('[data-easylab-draft-protocol="1"]')
        const failed = node?.hasAttribute('data-easylab-draft-error')
        const offered = node?.hasAttribute('data-easylab-draft-offer')
        const saved = node?.dataset.easylabDraftSha256 || node?.dataset.easylabDraftOfferSha256
        if (failed) {
          if (node.dataset.easylabDraftErrorCode === 'write-blocked' && !text) return true
          reason = 'The draft could not be saved. Reconnect your workspace and retry the edit before leaving.'
          break
        }
        if (saved && (!wanted || saved === wanted) && !document.querySelector('[data-testid="stStatusWidget"] [data-testid="stSpinner"]')) {
          error.hidden = true
          pendingText = undefined
          return true
        }
        if (offered) {
          reason = 'Choose Recover draft or Start fresh before editing this table.'
          break
        }
        if (!node && !text && !document.querySelector('[data-testid="stApp"]')) return true
        await wait(80)
      } while (Date.now() < deadline)
      error.textContent = reason
      error.hidden = false
      return false
    }
    controller.signal.addEventListener('abort', () => { delete window.__easyLabFlush }, {once:true})
  }
  if (moduleId === 'qpcr-planner' || moduleId === 'elisa-analysis') {
    // Older module themes override the data-driven inline well colours with !important.
    // Preserve the module's own colour, including later React updates, above those rules.
    const restoreWellColor = node => {
      if (!(node instanceof HTMLElement)) return
      if (node.matches('.well-square') && node.style.backgroundColor && node.style.getPropertyPriority('background-color') !== 'important') {
        node.style.setProperty('background-color', node.style.backgroundColor, 'important')
      }
      if (node.matches('.well-square')) {
        const rgb = getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.slice(0, 3).map(Number)
        if (rgb?.length === 3) {
          const linear = rgb.map(value => { const s = value / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4 })
          const luminance = linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722
          const text = luminance > .179 ? '#000' : '#fff'
          if (node.style.getPropertyValue('--easylab-well-text') !== text) node.style.setProperty('--easylab-well-text', text)
        }
      }
      node.querySelectorAll('.well-square').forEach(restoreWellColor)
    }
    restoreWellColor(document.body)
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes') restoreWellColor(record.target)
        else record.addedNodes.forEach(restoreWellColor)
      }
    })
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })
    shell.addEventListener('easylab-dispose', () => observer.disconnect(), { once: true })
  }
  const markEdited = event => {
    if (event.composedPath().includes(shell)) return
    // Example-data and calculate buttons can create work without emitting an input event.
    if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable="true"],button')) edited = true
  }
  for (const event of ['input', 'change', 'click']) document.addEventListener(event, markEdited, { signal: controller.signal })
  const setBusy = value => {
    busy = value
    select.disabled = value
    home.disabled = value
    browserButton.disabled = value
  }
  browserButton.addEventListener('click', async () => {
    if (busy) return
    setBusy(true)
    error.hidden = true
    message.hidden = true
    try {
      await api.openNotebookInBrowser()
      message.textContent = 'Notebook opened in your browser. Keep Easylab Suite Next open while you work.'
      message.hidden = false
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : 'The browser could not open. Please try again.'
      error.hidden = false
    } finally { setBusy(false) }
  })
  const navigate = async target => {
    if (busy) return
    setBusy(true)
    error.hidden = true
    message.hidden = true
    try {
      if (target === 'home') await api.returnToSuite()
      else await api.openModuleInSuite(target)
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : 'This tool could not open. Please try again.'
      error.hidden = false
    } finally {
      setBusy(false)
      select.value = moduleId
    }
  }
  const requestNavigation = target => {
    if (busy || target === moduleId) return
    trigger = root.activeElement
    select.value = moduleId
    if (edited) { destination = target; dialog.showModal(); root.querySelector('.stay').focus() }
    else void navigate(target)
  }
  home.addEventListener('click', () => requestNavigation('home'))
  select.addEventListener('change', () => requestNavigation(select.value))
  root.querySelector('.stay').addEventListener('click', () => dialog.close())
  root.querySelector('.leave').addEventListener('click', () => { dialog.close(); void navigate(destination) })
  dialog.addEventListener('close', () => trigger?.focus())
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return
    const buttons = [...dialog.querySelectorAll('button')]
    const next = (buttons.indexOf(root.activeElement) + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length
    event.preventDefault()
    buttons[next].focus()
  })
  document.body.append(shell)
}

function buildModuleShellOverlayScript(moduleId, label, modules, inWorkspace = false) {
  const shellCss = fs.readFileSync(path.join(__dirname, 'module-shell.css'), 'utf8')
  const flask = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, '../../web/src/assets/ui/easylab-flask.svg')).toString('base64')
  const theme = fs.readFileSync(path.join(__dirname, 'module-theme.css'), 'utf8')
  return `;(${mountModuleShell.toString()})(${JSON.stringify({ inWorkspace, moduleId, label, modules, theme, shellCss, flask, identity: toolIdentity(moduleId) })});`
}
module.exports = { buildModuleShellOverlayScript }
