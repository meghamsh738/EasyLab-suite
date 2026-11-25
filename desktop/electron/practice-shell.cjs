const fs = require('node:fs')
const path = require('node:path')
const { toolIdentity } = require('./tool-identity.cjs')

function mountPractice(id, lesson, styles, identity) {
  if (document.getElementById('easylab-practice-guide')) return
  const host = document.createElement('aside')
  host.id = 'easylab-practice-guide'
  host.setAttribute('aria-label', 'Practice guide')
  host.style.setProperty('--tool-accent', identity.accent)
  document.documentElement.dataset.easylabPracticing = id
  const layout = document.createElement('style')
  layout.textContent = styles.layout
  document.head.append(layout)
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = '<style></style><section><header><span class="guide-label"><img alt="">Guided practice</span><button class="exit">Exit practice</button></header><div class="body"><h2></h2><p class="count"></p><progress></progress><div aria-live="polite" aria-atomic="true"><h3></h3><p class="hint"></p></div><button class="locate">Show me where</button><button class="again">Restart lesson</button><p class="feedback" role="status"></p></div><footer>Practice files are cleared when you leave.</footer></section>'
  const find = selector => root.querySelector(selector)
  find('style').textContent = styles.panel
  find('header img').src = identity.icon
  find('h2').textContent = lesson.title
  document.body.prepend(host)
  let index = 0
  let prepared = false
  let finishing = false
  let timer
  const events = window.__easyPracticeEvents = []
  window.__easyPracticeDownloads = []
  window.electronAPI.onPracticeDownload?.(name => window.__easyPracticeDownloads.push(name))
  for (const type of ['click', 'change', 'input']) document.addEventListener(type, event => {
    if (event.composedPath().includes(host)) return
    const element = event.target.closest?.('button, a, input, select, textarea, label, [role="button"], [role="tab"], tr, img') || event.target
    const text = String(element.innerText || element.textContent || '').trim().slice(0, 220)
    const label = element.getAttribute?.('aria-label') || element.labels?.[0]?.textContent?.trim() || element.title || ''
    events.push({ type, text, value: String(element.value ?? ''), label })
    if (events.length > 100) events.shift()
  }, true)
  const render = () => {
    const step = lesson.steps[index]
    const loading = index === 0 && step?.setup && !prepared
    find('.count').textContent = step ? 'Step ' + (index + 1) + ' of ' + lesson.steps.length : 'Finished'
    find('progress').max = lesson.steps.length
    find('progress').value = index
    find('progress').setAttribute('aria-label', 'Completed steps')
    find('h3').textContent = loading ? 'Preparing the example…' : step?.instruction || 'Lesson complete'
    find('.hint').textContent = loading ? '' : step?.hint || 'You can repeat this lesson with a fresh example at any time.'
    find('.locate').hidden = !step || loading
    find('.again').textContent = step ? 'Restart lesson' : 'Practice again'
    find('.feedback').textContent = ''
    if (index && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      find('[aria-live="polite"]').animate([{ opacity: 0.6, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 150 })
    }
  }
  const tick = async () => {
    if (!host.isConnected) { clearInterval(timer); return }
    if (finishing) return
    const step = lesson.steps[index]
    try {
      if (!step) {
        finishing = true
        try { await window.electronAPI.completePractice(); clearInterval(timer); render() }
        catch { finishing = false; find('.feedback').textContent = 'Could not save completion. Retrying…' }
        return
      }
      if (!prepared) {
        if (step.setup?.() === false) return
        prepared = true
        if (index === 0 && step.setup) render()
      }
      if (step.done()) {
        index++
        prepared = false
        if (index < lesson.steps.length) render()
      }
    } catch (error) { console.debug('Practice controls are loading', error.message) }
  }
  find('.locate').onclick = () => {
    const target = lesson.steps[index]?.target()
    if (!target) { find('.feedback').textContent = 'Finish the action above to reveal this control.'; return }
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
    target.classList.add('easylab-practice-target')
    setTimeout(() => target.classList.remove('easylab-practice-target'), 1700)
  }
  find('.exit').onclick = () => window.electronAPI.exitPractice()
  find('.again').onclick = () => window.electronAPI.startPractice(id).catch(error => { find('.feedback').textContent = error.message })
  render()
  timer = setInterval(tick, 350)
  void tick()
}

function buildPracticeShell(id) {
  const lessons = id === 'labnotebook' ? require('./practice-notebook.cjs')
    : ['animal-pairing', 'breeding', 'ymaze'].includes(id) ? require('./practice-animal.cjs') : require('./practice-assays.cjs')
  const lesson = lessons[id]
  if (!lesson?.steps?.length) throw new Error('Missing lesson for ' + id)
  const serialize = fn => {
    const source = fn.toString()
    // Object method syntax needs a function keyword outside its object literal.
    return /^\w+\s*\(/.test(source) && !source.startsWith('function') ? 'function ' + source : source
  }
  const steps = lesson.steps.map(step => {
    const fields = Object.entries(step).map(([key, val]) => JSON.stringify(key) + ':' + (typeof val === 'function' ? serialize(val) : JSON.stringify(val)))
    return '{' + fields.join(',') + '}'
  })
  const styles = {
    panel: fs.readFileSync(path.join(__dirname, 'practice-panel.css'), 'utf8'),
    layout: fs.readFileSync(path.join(__dirname, 'practice-layout.css'), 'utf8'),
  }
  return ';(' + mountPractice.toString() + ')(' + JSON.stringify(id) + ',{title:' + JSON.stringify(lesson.title) + ',steps:[' + steps.join(',') + ']},' + JSON.stringify(styles) + ',' + JSON.stringify(toolIdentity(id)) + ');'
}

module.exports = { buildPracticeShell }
