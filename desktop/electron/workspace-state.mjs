// Loaded before the tool entry point. Folder sessions are isolated from the
// default browser profile, even when the tools share a file:// origin.
const request = operation => new Promise((resolve, reject) => {
  operation.onsuccess = () => resolve(operation.result)
  operation.onerror = () => reject(operation.error)
})
const complete = tx => new Promise((resolve,reject) => {
  tx.oncomplete = resolve
  tx.onabort = () => reject(tx.error || Error('Storage update cancelled.'))
})
export function allowed(scope) {
  if (scope === 'suite') return {
    key: name => name.startsWith('easylab.next.lab-inventory') || [
      'easylab.suite.library-view', 'easylab.next.library-category',
      'easylab.next.practice.completed', 'easylab.next.practice-choice-seen',
    ].includes(name),
    db: name => ['easylab.inventory.photos', 'easylab.gel-labeler.local-drafts'].includes(name),
  }
  if (scope === 'labnotebook') return {
    key: name => /^(labnote\.|easylab[.:-])/.test(name) && !/token|credential|secret|password|migration/i.test(name)
      && (!name.includes('.connected.') || /[.]connected[.](device|fileBox|transfers|conflicts|tombstones)$/.test(name)),
    db: name => /^(easylab-journal-core|labnote-cache)(--(account-)?local-primary-v1)?$/.test(name),
  }
  const prefix = 'easylab-next:' + (scope === 'elisa-analysis' ? 'elisa' : scope) + ':'
  return {key:name=>name.startsWith(prefix), db:()=>false}
}
async function mapTree(value, visit) {
  if (!value || typeof value !== 'object') return value
  const leaf = await visit(value)
  if (leaf !== undefined) return leaf
  if (Array.isArray(value)) return Promise.all(value.map(item=>mapTree(item,visit)))
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw Error('Unsupported attachment format. The existing workspace has been kept.')
  }
  return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([name,item]) => [name, await mapTree(item,visit)])))
}
async function exportDatabase(name, api) {
  const db = await request(indexedDB.open(name))
  try {
    const names = Array.from(db.objectStoreNames)
    const tx = db.transaction(names, 'readonly')
    const stores = await Promise.all(names.map(async id => {
      const store = tx.objectStore(id)
      const [keys, records] = await Promise.all([request(store.getAllKeys()), request(store.getAll())])
      const rows = await mapTree(records, async item => {
        if (!(item instanceof Blob)) return
        const hash = await api.putAsset(await item.arrayBuffer())
        return {__easyAsset:hash, mime:item.type, ...(item instanceof File ? {file:item.name,mtime:item.lastModified} : {})}
      })
      return {id, keyPath: store.keyPath, keys, rows}
    }))
    return {name, version:db.version, stores}
  } finally { db.close() }
}
async function restoreDatabase(source, api) {
  const stores = await mapTree(source.stores, async item => {
    if (!Object.hasOwn(item,'__easyAsset')) return
    const bytes = await api.asset(item.__easyAsset)
    return item.file === undefined ? new Blob([bytes],{type:item.mime}) : new File([bytes],item.file,{type:item.mime,lastModified:item.mtime})
  })
  const open = indexedDB.open(source.name,source.version)
  open.onupgradeneeded = () => {
    for (const store of stores) if (!open.result.objectStoreNames.contains(store.id)) {
      open.result.createObjectStore(store.id,store.keyPath == null ? {} : {keyPath:store.keyPath})
    }
  }
  const db = await request(open)
  try {
    const tx = db.transaction(stores.map(s=>s.id),'readwrite')
    const finished = complete(tx)
    for (const store of stores) {
      const target = tx.objectStore(store.id)
      target.clear()
      store.rows.forEach((value,i) => store.keyPath == null ? target.put(value,store.keys[i]) : target.put(value))
    }
    await finished
  } finally { db.close() }
}

function notice(message, retry) {
  let box = document.getElementById('easylab-folder-alert')
  if (!message) { box?.remove(); return }
  if (!box) {
    box = document.createElement('div')
    box.id = 'easylab-folder-alert'
    box.setAttribute('role','alert')
    box.style.cssText = 'background:#fff5da;border:1px solid #d5a242;color:#643704;box-shadow:0 6px 26px #15223825;border-radius:12px;position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:15px 20px;display:flex;align-items:center;gap:14px;width:min(640px,88vw);font:500 14px/1.45 system-ui'
    document.body.append(box)
  }
  const text = document.createElement('span')
  text.textContent = message
  const button = document.createElement('button')
  button.textContent = 'Retry'
  button.style.cssText = 'padding:7px 14px;background:#1a49e8;border:none;color:white;border-radius:7px;font:inherit;cursor:pointer'
  button.onclick = retry
  box.replaceChildren(text,button)
}
export async function connectFolder() {
  const api = window.electronAPI?.folder
  if (!api) return
  const initial = await api.read()
  if (!initial) return
  const {scope, data} = initial
  const permit = allowed(scope)
  let version = initial.version
  const databases = new Map()
  if (data) {
    for (const [key,value] of data.storage) {
      if (!permit.key(key) || typeof value !== 'string') throw Error('Invalid saved field.')
      localStorage.setItem(key,value)
    }
    for (const db of data.databases) {
      if (!permit.db(db.name)) throw Error('Invalid saved database.')
      await restoreDatabase(db,api)
      databases.set(db.name, db)
    }
  }
  const storage = () => Object.keys(localStorage).filter(permit.key).sort().map(key=>[key,localStorage.getItem(key)])
  let previous = JSON.stringify(storage())
  let saving = null, timer, error = false
  const changed = new Set(), pending = new Set()
  async function save() {
    do {
      if (pending.size) await Promise.all([...pending])
      const current = storage()
      const next = JSON.stringify(current)
      if (!changed.size && next === previous) break
      const names = [...changed]
      changed.clear()
      try {
        for (const name of names) databases.set(name,await exportDatabase(name,api))
        version = await api.save(version,{ storage:current,databases:[...databases.values()] })
        previous = next
      } catch (issue) { names.forEach(name => changed.add(name)); throw issue }
    } while (pending.size || changed.size || previous !== JSON.stringify(storage()))
    error = false
    notice(null)
    return true
  }
  function flush() {
    clearTimeout(timer)
    if (!saving) saving = save().catch(issue => {
      error = true
      notice('Saving paused. Keep this window open. ' + issue.message.replace(/^.*?Error: /,''), flush)
      return false
    }).finally(()=>{ saving=null })
    return saving
  }
  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(flush, 270)
  }
  // Existing React clients persist via Storage and IndexedDB. Observe committed
  // transactions, not intermediate edits. A failed operation stays retryable.
  for (const method of ['setItem','removeItem','clear']) {
    const original = Storage.prototype[method]
    Storage.prototype[method] = function(...args) {
      const result = original.apply(this,args)
      if (this === localStorage && (method === 'clear' || permit.key(String(args[0])))) schedule()
      return result
    }
  }
  const transaction = IDBDatabase.prototype.transaction
  IDBDatabase.prototype.transaction = function(...args) {
    const tx = transaction.apply(this,args)
    if (tx.mode === 'readwrite' && permit.db(this.name)) {
      const finish = new Promise(resolve => {
        tx.addEventListener('complete', () => { changed.add(this.name); schedule(); resolve() }, {once:true})
        tx.addEventListener('abort', resolve, {once:true})
      })
      pending.add(finish)
      finish.then(()=>pending.delete(finish))
    }
    return tx
  }
  window.addEventListener('beforeunload',event=>{
    if (error || pending.size || changed.size || saving || previous !== JSON.stringify(storage())) {
      event.preventDefault()
      event.returnValue = false
      void flush()
    }
  })
  window.__easyLabFlush = async leaving => {
    try {
      if (leaving) await window.__easyLabCommitEdits?.()
      return await flush()
    } catch (issue) {
      error = true
      notice('Could not save your edits. ' + issue.message, () => window.__easyLabFlush(true))
      return false
    }
  }
}
export function failedToOpen(error) {
  const main = document.createElement('main')
  main.style.cssText = 'margin:10vh auto;max-width:620px;font:17px/1.55 system-ui;color:#17233b'
  main.textContent = 'Unable to open the saved workspace. The original files have been kept. ' + error.message
  const retry = document.createElement('button')
  retry.textContent='Try again'
  retry.onclick=()=>location.reload()
  main.append(document.createElement('br'),retry)
  if (window.electronAPI?.returnToSuite && new URL(location.href).searchParams.has('easylabModule')) {
    const back = document.createElement('button')
    back.textContent='Back to tools'
    back.onclick=()=>window.electronAPI.returnToSuite()
    main.append(back)
  } else if (window.electronAPI?.folder) {
    const original = document.createElement('button')
    original.textContent = 'Use original storage'
    original.onclick = async () => {
      original.disabled = true
      try { await window.electronAPI.folder.use('default', false) }
      catch (issue) { original.disabled = false; notice(issue.message, original.onclick) }
    }
    main.append(original)
  }
  document.body.replaceChildren(main)
}
