const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Workspace, inspectFolder, preferences } = require('../desktop/electron/workspace.cjs')
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'easylab-check-')))
  t.after(() => fs.rmSync(root,{force:true,recursive:true}))
  return root
}
const data = {storage:[['sample','007']],databases:[]}
test('records and binary assets round trip separately from the remembered location', t => {
  const parent=fixture(t), prefs=preferences(fixture(t))
  const a=new Workspace(inspectFolder(parent))
  const key=a.putAsset(Uint8Array.from([1,0,254]).buffer)
  a.save('labnotebook',null,data)
  prefs.save(a.location)
  assert.throws(()=>new Workspace(a.location),/session/)
  a.release()
  const b=new Workspace(prefs.load())
  assert.deepEqual(b.load('labnotebook').data,data)
  assert.deepEqual(Array.from(new Uint8Array(b.asset(key))),[1,0,254])
  assert.equal(b.load('cdna').data,null)
  assert.throws(()=>b.save('labnotebook',null,{storage:[],databases:[]}),/changed/)
  assert.deepEqual(b.load('labnotebook').data,data)
  b.release()
  prefs.save(null)
  assert.equal(prefs.load(),null)
})
test('disconnect and swapped mount cannot recreate or replace the original folder',t=>{
  const base=fixture(t), drive=path.join(base,'network')
  fs.mkdirSync(drive)
  const a=new Workspace(inspectFolder(drive))
  const version=a.save('cdna',null,data)
  fs.renameSync(drive,drive+'-absent')
  assert.throws(()=>a.save('cdna',version,data),/unavailable/)
  assert.ok(!fs.existsSync(drive))
  fs.mkdirSync(drive)
  assert.throws(()=>new Workspace(a.location),/changed/)
  assert.throws(()=>a.save('cdna',version,data),/unavailable/)
  fs.rmdirSync(drive)
  fs.renameSync(drive+'-absent',drive)
  assert.ok(a.save('cdna',version,data))
  a.release()
})
test('unrelated files, invalid records, forbidden and linked paths are preserved',t=>{
  const parent=fixture(t)
  assert.throws(()=>inspectFolder(parent,[parent]),/outside/)
  const a=new Workspace(inspectFolder(parent))
  fs.writeFileSync(path.join(a.base,'records/cdna.json'),'{corrupt')
  assert.throws(()=>a.save('cdna',null,data))
  assert.equal(fs.readFileSync(path.join(a.base,'records/cdna.json'),'utf8'),'{corrupt')
  fs.symlinkSync(parent,path.join(a.base,'records/other.json'))
  assert.throws(()=>a.load('other'),/Symlink/)
  assert.throws(()=>a.load('../secret'))
  assert.throws(()=>a.asset('../secret'))
  a.release()
  fs.unlinkSync(path.join(a.base,'workspace.json'))
  assert.throws(()=>inspectFolder(parent),/other files/)
})
test('a partial mount never replaces a missing record directory with an empty one', t => {
  const parent=fixture(t)
  const workspace=new Workspace(inspectFolder(parent))
  const records=path.join(workspace.base,'records')
  fs.renameSync(records,records+'-unavailable')
  assert.throws(()=>workspace.load('suite'),/unavailable/)
  workspace.release()
  assert.throws(()=>new Workspace(workspace.location),/missing/)
  assert.equal(fs.existsSync(records),false)
  assert.equal(fs.existsSync(path.join(workspace.base,'.writer.json')),false)
})

test('folder records cover launcher preferences, built-in tools and each hosted editor without sharing credentials', async () => {
  const {allowed} = await import('../desktop/electron/workspace-state.mjs')
  const suite = allowed('suite')
  for (const key of ['easylab.next.lab-inventory.v1','easylab.next.lab-inventory-view.v1','easylab.suite.library-view',
    'easylab.next.library-category','easylab.next.practice.completed','easylab.next.practice-choice-seen']) assert.ok(suite.key(key), key)
  for (const db of ['easylab.inventory.photos','easylab.gel-labeler.local-drafts']) assert.ok(suite.db(db))
  const notes = allowed('labnotebook')
  assert.ok(notes.key('labnote.account.local-primary-v1.labnote.entries'))
  assert.ok(notes.db('easylab-journal-core--account-local-primary-v1'))
  assert.ok(notes.db('labnote-cache--local-primary-v1'))
  assert.ok(!notes.key('labnote.account.local-primary-v1.secret'))
  for (const [module, key] of Object.entries({
    cdna:'cdna:experiment', 'qpcr-planner':'qpcr-planner:draft', 'elisa-analysis':'elisa:experiment',
    breeding:'breeding:review', ymaze:'ymaze:draft', 'animal-pairing':'animal-pairing:workspace',
  })) {
    const field = 'easylab-next:' + key + ':v1'
    assert.ok(allowed(module).key(field))
    assert.ok(!suite.key(field))
  }
  // Planner uses the active workspace's own directories. Never import a
  // previous machine's absolute path choices. qPCR Analysis writes in Python.
  assert.ok(!allowed('qpcr-planner').key('easylab:qpcr-planner:paths'))
  assert.ok(!allowed('qpcr-analysis').key('easylab-next:qpcr-planner:draft:v1'))
})

test('only the same local profile may take over its abandoned writer', t => {
  const parent = fixture(t), local = fixture(t)
  const profile = preferences(local).identity()
  const a = new Workspace(inspectFolder(parent), [], profile)
  const lease = path.join(a.base,'.writer.json')
  const owner = JSON.parse(fs.readFileSync(lease))
  // Supply an absent process without probing any actual PID.
  t.mock.method(process, 'kill', () => { throw Object.assign(Error(), {code:'ESRCH'}) })
  assert.throws(() => new Workspace(a.location, [], preferences(fixture(t)).identity()), /session/)
  assert.equal(JSON.parse(fs.readFileSync(lease)).token, owner.token)
  const b = new Workspace(a.location, [], preferences(local).identity())
  a.release()
  assert.equal(b.verify(), a.base)
  b.release()
})

test('a late crash-recovery attempt cannot evict the replacement writer', t => {
  const a = new Workspace(inspectFolder(fixture(t)))
  let replacement
  const mock = t.mock.method(process, 'kill', () => {
    // Another session completed recovery after we read the abandoned owner.
    mock.mock.mockImplementation(() => { throw Object.assign(Error(), {code:'ESRCH'}) })
    replacement = new Workspace(a.location)
    throw Object.assign(Error(), {code:'ESRCH'})
  })
  assert.throws(() => new Workspace(a.location), /session/)
  assert.equal(replacement.verify(), a.base)
  replacement.release()
})
