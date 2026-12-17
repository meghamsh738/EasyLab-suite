#!/usr/bin/env node
'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const suiteRoot = path.resolve(__dirname, '..')
const playwrightPath = path.join(suiteRoot, 'web', 'node_modules', 'playwright')
const STORAGE_KEY = 'easylab.next.lab-inventory-view.v1'

const failUsage = (message) => {
  if (message) process.stderr.write(`${message}\n\n`)
  process.stderr.write('Usage: node scripts/verify-workspace-mac.cjs --bundle "/absolute/path/Easylab Suite Next (Dev).app"\n')
  process.exitCode = 2
  return null
}

const bundleArgument = () => {
  const args = process.argv.slice(2)
  const equals = args.find(arg => arg.startsWith('--bundle='))
  const index = args.indexOf('--bundle')
  const value = equals ? equals.slice('--bundle='.length) : index >= 0 ? args[index + 1] : ''
  const expectedLength = equals ? 1 : 2
  if (!value || args.length !== expectedLength) return failUsage('An explicit packaged Mac test bundle is required.')
  if (process.platform !== 'darwin') return failUsage('This verification runs only on macOS.')
  const resolved = path.resolve(value)
  if (path.extname(resolved) !== '.app' || !fs.statSync(resolved, { throwIfNoEntry: false })?.isDirectory()) {
    return failUsage(`The supplied bundle is not an app directory: ${resolved}`)
  }
  return fs.realpathSync(resolved)
}

const executableFor = (bundle) => {
  const macOS = path.join(bundle, 'Contents', 'MacOS')
  const candidates = fs.readdirSync(macOS, { withFileTypes: true })
    .filter(entry => entry.isFile() && (fs.statSync(path.join(macOS, entry.name)).mode & 0o111))
    .map(entry => path.join(macOS, entry.name))
  assert.equal(candidates.length, 1, `Expected one executable in ${macOS}; found ${candidates.length}.`)
  return candidates[0]
}

const guardNativeDialogs = async (app) => {
  await app.evaluate(({ dialog }) => {
    globalThis.__easylabBlockedDialogs = []
    const record = (kind, args) => globalThis.__easylabBlockedDialogs.push({
      kind,
      title: args.find(value => value && typeof value === 'object' && typeof value.title === 'string')?.title || '',
    })
    dialog.showMessageBox = async (...args) => { record('showMessageBox', args); return { response: 1, checkboxChecked: false } }
    dialog.showMessageBoxSync = (...args) => { record('showMessageBoxSync', args); return 1 }
    dialog.showOpenDialog = async (...args) => { record('showOpenDialog', args); return { canceled: true, filePaths: [] } }
    dialog.showSaveDialog = async (...args) => { record('showSaveDialog', args); return { canceled: true, filePath: undefined } }
    dialog.showErrorBox = (...args) => { record('showErrorBox', args) }
  })
}

const assertHiddenAndUnfocused = async (app, stage) => {
  const state = await app.evaluate(({ app, BrowserWindow }) => ({
    dockVisible: Boolean(app.dock?.isVisible()),
    focusedWindow: Boolean(BrowserWindow.getFocusedWindow()),
    windows: BrowserWindow.getAllWindows().map(window => ({
      visible: window.isVisible(),
      focused: window.isFocused(),
    })),
  }))
  assert.equal(state.dockVisible, false, `${stage}: the packaged app became visible in the Dock.`)
  assert.equal(state.focusedWindow, false, `${stage}: Electron acquired native window focus.`)
  assert.ok(state.windows.length > 0, `${stage}: no Electron window was available for the hidden test.`)
  assert.ok(state.windows.every(window => !window.visible && !window.focused), `${stage}: a native window became visible or focused.`)
}

const ready = async (app, page, rendererDialogs, stage) => {
  page.on('dialog', dialog => {
    rendererDialogs.push({ type: dialog.type(), message: dialog.message() })
    void dialog.dismiss().catch(() => {})
  })
  await page.getByTestId('suite-root').waitFor({ timeout: 18_000 })
  await assertHiddenAndUnfocused(app, stage)
  return page
}

const readStorage = (page) => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)
const writeStorage = (page, value) => page.evaluate(([key, next]) => localStorage.setItem(key, next), [STORAGE_KEY, value])

const chooseWorkspace = async (app, page, target, rendererDialogs) => {
  await page.getByRole('button', { name: 'Workspace folder' }).click()
  if (target) {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
    }, target)
    await page.locator('.folder-dialog section button').click()
    await page.locator('.folder-location small').waitFor({ timeout: 3_000 })
  }
  const opened = app.waitForEvent('window', { timeout: 9_000 })
  await page.locator(target ? '.folder-dialog .primary' : '.folder-reset').click()
  return ready(app, await opened, rendererDialogs, target ? `opened ${path.basename(target)}` : 'returned to private workspace')
}

const run = async (bundle) => {
  assert.ok(fs.existsSync(playwrightPath), `Install Suite web dependencies first; Playwright was not found at ${playwrightPath}.`)
  const { _electron } = require(playwrightPath)
  const sandbox = fs.realpathSync(fs.mkdtempSync(path.join(path.dirname(suiteRoot), 'easylab-workspace-mac-')))
  const isolatedHome = path.join(sandbox, 'home')
  const isolatedTmp = path.join(sandbox, 'tmp')
  const runtimeRoot = path.join(isolatedHome, 'Library', 'Application Support', 'Easylab Suite Next Dev', 'workspace-test')
  const blueLab = path.join(sandbox, 'Blue Lab')
  const orangeLab = path.join(sandbox, 'Orange Lab')
  for (const directory of [isolatedHome, isolatedTmp, runtimeRoot, blueLab, orangeLab]) fs.mkdirSync(directory, { recursive: true })

  let app = null
  let page = null
  const rendererDialogs = []
  const mainErrors = []
  let simulatingDisconnect = false
  const launch = async () => {
    const next = await _electron.launch({
      executablePath: executableFor(bundle),
      args: [],
      env: {
        ...process.env,
        CFFIXED_USER_HOME: isolatedHome,
        TMPDIR: isolatedTmp,
        EASYLAB_RUNTIME_ROOT: runtimeRoot,
        EASYLAB_BACKGROUND_CHECK: '1',
        PYTHONDONTWRITEBYTECODE: '1',
      },
    })
    next.process().stderr?.on('data', chunk => {
      // The isolated Mac profile can log an optional GPU resources check.
      // IPC also reports the exact save failure intentionally induced below.
      const text = String(chunk).split('\n').filter(line => {
        if (/^sandbox_extension_issue_file failed for .*Helper \(GPU\)\.app\/Contents\/Resources: 1 \(Operation not permitted\)$/.test(line)) return false
        return !(simulatingDisconnect && line === "Error occurred in handler for 'folder-save': Error: The workspace is unavailable. Reconnect the original drive and retry.")
      }).join('\n')
      if (/\b(error|failed|fatal)\b/i.test(text)) mainErrors.push(text.trim())
    })
    await guardNativeDialogs(next)
    const first = await ready(next, await next.firstWindow(), rendererDialogs, 'initial launch')
    return [next, first]
  }

  try {
    ;[app, page] = await launch()
    await writeStorage(page, 'private')

    page = await chooseWorkspace(app, page, blueLab, rendererDialogs)
    assert.equal(await readStorage(page), null, 'A new workspace inherited private-profile state.')
    await writeStorage(page, '001')
    await page.evaluate(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('easylab.inventory.photos', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' })
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const transaction = database.transaction('photos', 'readwrite')
      transaction.objectStore('photos').put({ id: '001', image: new Blob(['demo'], { type: 'image/png' }) })
      database.close()
      if (!await window.__easyLabFlush()) throw Error(document.querySelector('#easylab-folder-alert')?.textContent || 'Workspace flush failed.')
    })

    page = await chooseWorkspace(app, page, orangeLab, rendererDialogs)
    assert.equal(await readStorage(page), null, 'The second workspace inherited the first workspace state.')
    await writeStorage(page, 'Orange')

    page = await chooseWorkspace(app, page, blueLab, rendererDialogs)
    assert.equal(await readStorage(page), '001', 'The first workspace did not restore its saved state.')
    assert.equal(await page.evaluate(() => new Promise((resolve, reject) => {
      const request = indexedDB.open('easylab.inventory.photos')
      request.onsuccess = () => {
        const query = request.result.transaction('photos').objectStore('photos').get('001')
        query.onsuccess = () => resolve(query.result.image.text())
        query.onerror = () => reject(query.error)
      }
      request.onerror = () => reject(request.error)
    })), 'demo', 'The binary workspace asset did not round-trip.')

    fs.renameSync(blueLab, `${blueLab}-unavailable`)
    simulatingDisconnect = true
    await writeStorage(page, '002')
    await page.locator('#easylab-folder-alert').waitFor({ timeout: 4_000 })
    assert.equal(fs.existsSync(blueLab), false, 'A missing workspace folder was recreated.')
    fs.renameSync(`${blueLab}-unavailable`, blueLab)
    await page.locator('#easylab-folder-alert button').click()
    await page.locator('#easylab-folder-alert').waitFor({ state: 'hidden', timeout: 3_000 })
    const savedRecord = JSON.parse(fs.readFileSync(path.join(blueLab, 'EasyLab Next', 'records', 'suite.json'), 'utf8'))
    assert.equal(savedRecord.data.storage.find(pair => pair[0] === STORAGE_KEY)?.[1], '002', 'Retry did not save the pending edit.')
    simulatingDisconnect = false
    await assertHiddenAndUnfocused(app, 'after retry')

    await app.close()
    app = null
    ;[app, page] = await launch()
    assert.equal(await readStorage(page), '002', 'The selected workspace did not survive an app restart.')

    await app.close()
    app = null
    fs.renameSync(blueLab, `${blueLab}-unavailable`)
    ;[app, page] = await launch()
    await page.locator('.folder-dialog[open] .folder-problem').waitFor({ timeout: 5_000 })
    assert.equal(fs.existsSync(blueLab), false, 'Startup recovery recreated the missing workspace.')
    fs.renameSync(`${blueLab}-unavailable`, blueLab)
    const recovered = app.waitForEvent('window', { timeout: 9_000 })
    await page.locator('.folder-dialog .primary').click()
    page = await ready(app, await recovered, rendererDialogs, 'recovered unavailable workspace')
    assert.equal(await readStorage(page), '002', 'Recovered workspace state was not restored.')

    page = await chooseWorkspace(app, page, null, rendererDialogs)
    assert.equal(await readStorage(page), 'private', 'Private-profile state was not restored after leaving folder mode.')
    await assertHiddenAndUnfocused(app, 'completed verification')

    const blockedNativeDialogs = await app.evaluate(() => globalThis.__easylabBlockedDialogs)
    assert.deepEqual(blockedNativeDialogs, [], `Unexpected native dialogs were blocked: ${JSON.stringify(blockedNativeDialogs)}`)
    assert.deepEqual(rendererDialogs, [], `Unexpected renderer dialogs were blocked: ${JSON.stringify(rendererDialogs)}`)
    assert.deepEqual(mainErrors, [], `The packaged app reported errors: ${mainErrors.join('\n')}`)
    process.stdout.write(`PASS packaged macOS workspace isolation: ${bundle}\n`)
  } finally {
    if (app) await app.close().catch(() => {})
    fs.rmSync(sandbox, { recursive: true, force: true })
  }
}

const bundle = bundleArgument()
if (bundle) run(bundle).catch(error => {
  console.error(error)
  process.exitCode = 1
})
