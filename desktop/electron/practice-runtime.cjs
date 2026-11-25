const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const { fileURLToPath } = require('node:url')
const { assertIsolatedFilePath, assertNoSymlinkPathComponents, isPathInside, MODULE_DEV_PORTS } = require('../../scripts/runtime-isolation.cjs')

const practiceIds = [...Object.keys(MODULE_DEV_PORTS), 'gel-labeler', 'lab-inventory']
const isPracticeId = id => practiceIds.includes(id)
const sessionsDir = root => path.join(root, 'practice-sessions')

function createAttempt(root) {
  const directory = sessionsDir(root)
  assertNoSymlinkPathComponents(root, directory)
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const attempt = fs.mkdtempSync(path.join(directory, 'lesson-'))
  fs.writeFileSync(path.join(attempt, 'practice-owner.json'), JSON.stringify({ parentPid: process.pid }), { flag: 'wx', mode: 0o600 })
  return attempt
}

function verifyAttempt(root, attempt) {
  if (path.dirname(attempt) !== sessionsDir(root) || !/^lesson-[a-zA-Z0-9]{6}$/.test(path.basename(attempt))) {
    throw new Error('Invalid practice workspace.')
  }
  assertNoSymlinkPathComponents(root, attempt)
  if (!fs.statSync(attempt).isDirectory()) throw new Error('Missing practice workspace.')
}

function registerPracticeChild(root, attempt) {
  verifyAttempt(root, attempt)
  const marker = path.join(attempt, 'practice-owner.json')
  assertIsolatedFilePath(root, marker)
  const owner = JSON.parse(fs.readFileSync(marker, 'utf8'))
  if (owner.parentPid !== process.ppid) throw new Error('The practice workspace belongs to another launcher.')
  const temporary = path.join(attempt, 'active-owner.tmp')
  fs.writeFileSync(temporary, JSON.stringify({ parentPid: owner.parentPid, childPid: process.pid }), { flag: 'wx', mode: 0o600 })
  fs.renameSync(temporary, marker)
}

function clearAbandonedAttempts(root) {
  const directory = sessionsDir(root)
  assertNoSymlinkPathComponents(root, directory)
  if (!fs.existsSync(directory)) return
  const running = pid => {
    if (!Number.isSafeInteger(pid) || pid <= 0) return true
    try { process.kill(pid, 0); return true } catch (error) { return error.code !== 'ESRCH' }
  }
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^lesson-[a-zA-Z0-9]{6}$/.test(entry.name)) continue
    const attempt = path.join(directory, entry.name)
    try {
      const marker = path.join(attempt, 'practice-owner.json')
      assertIsolatedFilePath(root, marker)
      const { parentPid, childPid } = JSON.parse(fs.readFileSync(marker, 'utf8'))
      // A newly spawned Electron process may still be loading the main entry point.
      if (!childPid && Date.now() - fs.statSync(marker).mtimeMs < 300000) continue
      if (running(parentPid) || (childPid && running(childPid))) continue
      fs.rmSync(attempt, { recursive: true, force: true, maxRetries: 2 })
    } catch { /* Unrecognised or busy folders are never removed. */ }
  }
}

function recordCompletion(root, id) {
  if (!isPracticeId(id)) throw new Error('Unknown practice lesson.')
  const directory = path.join(root, 'completed-lessons')
  assertNoSymlinkPathComponents(root, directory)
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const file = path.join(directory, id)
  assertIsolatedFilePath(root, file)
  try { fs.writeFileSync(file, '', {flag: 'wx', mode: 0o600}) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
}

function completedLessons(root) {
  return practiceIds.filter(id => {
    const file = path.join(root, 'completed-lessons', id)
    assertIsolatedFilePath(root, file)
    return fs.existsSync(file)
  })
}

async function availablePort() {
  const server = net.createServer()
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(error => error ? reject(error) : resolve(port))
    })
  })
}

async function openOnAvailablePort(open, occupiedByAnotherProcess) {
  for (let attempt = 0; ; attempt++) {
    const port = await availablePort()
    try { return await open(port) }
    catch (error) {
      if (attempt >= 2 || !await occupiedByAnotherProcess(port)) throw error
    }
  }
}

function practiceRequest(rawUrl, { id, port, devOrigin, webRoot, suiteDist, ownsPort }) {
  let url
  try { url = new URL(rawUrl) } catch { return { cancel: true } }
  if (['blob:', 'data:', 'about:'].includes(url.protocol)) return {}
  if (url.protocol === 'file:') {
    try {
      const file = fileURLToPath(url)
      return { cancel: ![webRoot, suiteDist].some(root => root && isPathInside(root, file)) }
    } catch { return { cancel: true } }
  }
  if (devOrigin && url.origin === devOrigin) return {}
  if (!['http:', 'ws:'].includes(url.protocol) || !['localhost', '127.0.0.1'].includes(url.hostname)) return { cancel: true }
  if (!port || !ownsPort) return { cancel: true }
  if (url.hostname === '127.0.0.1' && Number(url.port) === port) return {}
  if (Number(url.port) === MODULE_DEV_PORTS[id]) {
    url.hostname = '127.0.0.1'
    url.port = String(port)
    return { redirectURL: url.href }
  }
  return { cancel: true }
}

module.exports = { availablePort, clearAbandonedAttempts, completedLessons, createAttempt, isPracticeId, openOnAvailablePort, practiceIds, practiceRequest, recordCompletion, registerPracticeChild, verifyAttempt }
