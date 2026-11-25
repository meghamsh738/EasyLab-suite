const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { clearAbandonedAttempts, completedLessons, createAttempt, openOnAvailablePort, practiceRequest, recordCompletion, verifyAttempt } = require('../desktop/electron/practice-runtime.cjs')

test('replays get independent workspaces and record only completed tool IDs', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-test-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const first = createAttempt(root)
  const replay = createAttempt(root)
  assert.notEqual(first, replay)
  verifyAttempt(root, first)
  assert.throws(() => verifyAttempt(root, root))
  fs.writeFileSync(path.join(first, 'example.json'), 'fictional')
  assert.deepEqual(fs.readdirSync(replay), ['practice-owner.json'])
  assert.deepEqual(completedLessons(root), [])
  recordCompletion(root, 'lab-inventory')
  recordCompletion(root, 'lab-inventory')
  assert.deepEqual(completedLessons(root), ['lab-inventory'])
  assert.throws(() => recordCompletion(root, '../ordinary'))
})

test('practice grants network access only to the selected owned service', () => {
  const target = { id: 'cdna', port: 49225, ownsPort: true, webRoot: '/test/cdna/web', suiteDist: '/test/renderer' }
  const route = (url, overrides) => practiceRequest(url, { ...target, ...overrides })
  assert.deepEqual(route('http://127.0.0.1:18511/run'), { redirectURL: 'http://127.0.0.1:49225/run' })
  assert.deepEqual(route('http://127.0.0.1:49225/run'), {})
  assert.deepEqual(route('file:///test/cdna/web/index.html'), { cancel: false })
  for (const url of ['http://127.0.0.1:18512/run', 'http://remote.invalid:49225/', 'ws://localhost:18530/', 'file:///test/data/private.json']) {
    assert.deepEqual(route(url), { cancel: true })
  }
  assert.deepEqual(route('http://127.0.0.1:18511/run', { ownsPort: false }), { cancel: true })
  assert.deepEqual(route('http://127.0.0.1:49225/run', { ownsPort: false }), { cancel: true })
})

test('startup cleanup preserves live and unrecognised folders', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lesson-cleanup-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const live = createAttempt(root)
  const stopped = require('node:child_process').spawnSync(process.execPath, ['-e', ''])
  assert.equal(stopped.status, 0)
  const abandoned = createAttempt(root)
  fs.writeFileSync(path.join(abandoned, 'practice-owner.json'), JSON.stringify({ parentPid: stopped.pid }))
  const recentlySpawned = createAttempt(root)
  fs.writeFileSync(path.join(recentlySpawned, 'practice-owner.json'), JSON.stringify({ parentPid: stopped.pid }))
  fs.utimesSync(path.join(abandoned, 'practice-owner.json'), 1, 1)
  const unknown = path.join(path.dirname(live), 'lesson-OTHER1')
  fs.mkdirSync(unknown)
  clearAbandonedAttempts(root)
  assert.equal(fs.existsSync(live), true)
  assert.equal(fs.existsSync(unknown), true)
  assert.equal(fs.existsSync(recentlySpawned), true)
  assert.equal(fs.existsSync(abandoned), false)
})

test('every desktop module has a usable guide that can run in the browser', () => {
  const { Script } = require('node:vm')
  const { MODULE_DEV_PORTS } = require('./runtime-isolation.cjs')
  const { buildPracticeShell } = require('../desktop/electron/practice-shell.cjs')
  for (const id of Object.keys(MODULE_DEV_PORTS)) {
    assert.doesNotThrow(() => new Script(buildPracticeShell(id)), id)
  }
})

test('a port claimed between selection and startup is retried without reusing its listener', async t => {
  const net = require('node:net')
  const { isTcpPortOpen } = require('./runtime-isolation.cjs')
  const competing = net.createServer()
  const ports = []
  t.after(() => competing.close())
  const selected = await openOnAvailablePort(async port => {
    ports.push(port)
    if (ports.length > 1) return port
    await new Promise(resolve => competing.listen(port, '127.0.0.1', resolve))
    throw new Error('Port occupied')
  }, isTcpPortOpen)
  assert.equal(ports.length, 2)
  assert.notEqual(selected, competing.address().port)
})
