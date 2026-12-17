/** A workspace is data, never an Electron profile, executable code or a Python environment. */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { assertIsolatedFilePath, assertNoSymlinkPathComponents, isPathInside } = require('../../scripts/runtime-isolation.cjs')
const folderName = 'EasyLab Next'
const marker = 'workspace.json'
const lease = '.writer.json'
const digest = value => createHash('sha256').update(value).digest('hex')
const file = (root, ...parts) => {
  const name = path.join(root, ...parts)
  assertIsolatedFilePath(root, name)
  return name
}
const read = (root, name) => JSON.parse(fs.readFileSync(file(root, name), 'utf8'))
function atomic(root, name, contents) {
  const target = file(root, name)
  const tmp = file(root, name + '.' + randomUUID() + '.tmp')
  const fd = fs.openSync(tmp, 'wx', 0o600)
  try {
    try { fs.writeFileSync(fd, contents); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
    fs.renameSync(tmp, target)
  } finally { try { fs.unlinkSync(tmp) } catch { /* Already renamed */ } }
}
function inspectFolder(directory, forbiddenRoots = []) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) throw Error('Choose a folder in Finder.')
  const resolved = fs.realpathSync(directory)
  if (resolved !== path.resolve(directory) || !fs.statSync(resolved).isDirectory()) throw Error('Choose a real folder, outside any symbolic links.')
  const base = path.basename(resolved) === folderName ? resolved : path.join(resolved, folderName)
  if (forbiddenRoots.some(root => root && (root === base || isPathInside(root, base) || isPathInside(base, root)))) throw Error('Choose a folder outside the app and its private files.')
  assertNoSymlinkPathComponents(resolved, base)
  const exists = fs.existsSync(base)
  const location = exists ? base : resolved
  fs.accessSync(location, fs.constants.W_OK | fs.constants.R_OK)
  if (exists && fs.readdirSync(base).some(name => name !== '.DS_Store')) {
    if (!fs.existsSync(file(base, marker))) throw Error('The EasyLab Next folder contains other files. Choose a different folder.')
    const meta = read(base, marker)
    if (meta.format !== 'easylab.workspace' || meta.version !== 1 || !/^[a-f0-9-]{36}$/.test(meta.id)) throw Error('This workspace cannot be opened by this version of EasyLab.')
    return { directory: resolved, base, id: meta.id }
  }
  return { directory: resolved, base, id: null }
}
function claimWriter(base, owner) {
  const lock = file(base, lease)
  const busy = () => Error('Another EasyLab session holds this folder. Close that session first or choose another folder.')
  const create = target => {
    try { fs.writeFileSync(target, JSON.stringify(owner), { flag: 'wx', mode: 0o600 }) }
    catch (error) { if (error.code === 'EEXIST') throw busy(); throw error }
  }
  if (!fs.existsSync(lock)) return create(lock)
  const current = read(base, lease)
  let abandoned = false
  if (current.host === owner.host && current.token && Number.isSafeInteger(current.pid) && current.pid > 0) {
    try { process.kill(current.pid, 0) } catch (err) { abandoned = err.code === 'ESRCH' }
  }
  if (!abandoned) throw busy()
  // Serialize contenders for this specific abandoned lease. A delayed contender
  // must recheck the token before it can replace the old writer atomically.
  const recovery = file(base, '.recover-' + digest(String(current.token)))
  create(recovery)
  try {
    if (read(base, lease).token !== current.token) throw busy()
    fs.renameSync(recovery, lock)
  } catch (error) {
    try { fs.unlinkSync(recovery) } catch { /* Leave an unavailable drive alone. */ }
    throw error
  }
}
class Workspace {
  constructor(candidate, forbidden = [], profile = '') {
    const checked = inspectFolder(candidate.directory, forbidden)
    if (candidate.id !== checked.id || checked.base !== candidate.base) throw Error('This folder changed. Reconnect the original drive or choose the folder again.')
    const { directory, base } = checked
    this.base = base
    this.directory = directory
    this.token = randomUUID()
    this.id = checked.id || randomUUID()
    if (!fs.existsSync(base)) fs.mkdirSync(base, { mode: 0o700 })
    if (!checked.id) {
      fs.writeFileSync(file(base, marker), JSON.stringify({format:'easylab.workspace',version:1,id:this.id}, null, 2), {flag:'wx',mode:0o600})
    }
    claimWriter(base, { token: this.token, pid: process.pid, host: digest(JSON.stringify([profile, os.hostname(), this.id])) })
    try {
      for (const dir of ['data','records','assets']) {
        const name = path.join(base,dir)
        assertNoSymlinkPathComponents(base, name)
        if (!fs.existsSync(name)) {
          if (checked.id) throw Error('A workspace directory is missing. Check the original folder before reopening.')
          fs.mkdirSync(name, {mode:0o700})
        }
        if (!fs.statSync(name).isDirectory()) throw Error('Workspace directory is invalid.')
      }
    } catch (err) { this.release(); throw err }
  }
  get location() { return { directory:this.directory, base:this.base, id:this.id } }
  verify() {
    try {
      this.verifyOwner()
      for (const dir of ['records', 'assets', 'data']) {
        if (!fs.lstatSync(path.join(this.base,dir)).isDirectory()) throw Error('Missing workspace directory')
      }
    } catch { throw Error('The workspace is unavailable. Reconnect the original drive and retry.') }
    return this.base
  }
  verifyOwner() {
    if (fs.realpathSync(this.base) !== this.base || read(this.base,marker).id !== this.id || read(this.base,lease).token !== this.token) throw Error('Changed location')
  }
  release() {
    try { this.verifyOwner(); fs.unlinkSync(file(this.base,lease)) } catch { /* A missing drive or another owner must never be replaced. */ }
  }
  recordName(scope) {
    if (!/^[a-z][a-z-]{1,39}$/.test(scope)) throw Error('Invalid tool name.')
    return 'records/' + scope + '.json'
  }
  load(scope) {
    const name = file(this.verify(), this.recordName(scope))
    let source
    try { source = fs.readFileSync(name,'utf8') } catch (err) {
      if (err.code === 'ENOENT') return { version:null, data:null }
      throw err
    }
    const record = JSON.parse(source)
    if (record.format !== 1 || record.tool !== scope || record.workspace !== this.id || !Array.isArray(record.data?.storage) || !Array.isArray(record.data?.databases)) throw Error('Damaged workspace data. The original file has been kept.')
    return { version:digest(source), data:record.data }
  }
  save(scope, version, data) {
    if (!Array.isArray(data?.storage) || !Array.isArray(data?.databases)) throw Error('Invalid tool data.')
    if (this.load(scope).version !== version) throw Error('The file has changed since you opened it. EasyLab kept the other copy. Export your edits before reloading.')
    const contents = JSON.stringify({format:1,tool:scope,workspace:this.id,data})
    atomic(this.verify(),this.recordName(scope),contents)
    return digest(contents)
  }
  putAsset(bytes) {
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > 256 * 1024 * 1024) throw Error('Invalid attachment or attachment over 256 MB.')
    const buffer = Buffer.from(bytes)
    const key = digest(buffer)
    const name = 'assets/' + key
    const target = file(this.verify(),name)
    if (!fs.existsSync(target) || digest(fs.readFileSync(target)) !== key) atomic(this.base,name,buffer)
    return key
  }
  asset(key) {
    if (!/^[a-f0-9]{64}$/.test(key)) throw Error('Invalid attachment ID.')
    const bytes = fs.readFileSync(file(this.verify(),'assets',key))
    if (digest(bytes) !== key) throw Error('The saved attachment is damaged.')
    return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  }
}
function preferences(root) {
  const name = 'workspace-location.json'
  return {
    // A hostname alone cannot distinguish two lab Macs named alike.
    identity() {
      const target = file(root, 'workspace-profile-id')
      if (!fs.existsSync(target)) {
        try { fs.writeFileSync(target, randomUUID(), {flag:'wx',mode:0o600}) }
        catch (error) { if (error.code !== 'EEXIST') throw error }
      }
      const id = fs.readFileSync(target, 'utf8')
      if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Cannot identify this EasyLab profile.')
      return id
    },
    load() {
      if (!fs.existsSync(file(root,name))) return null
      return read(root,name)
    },
    save(location) {
      atomic(root,name,JSON.stringify(location))
    },
  }
}
module.exports = { Workspace, inspectFolder, preferences }
