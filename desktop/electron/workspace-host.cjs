const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const { Workspace, inspectFolder, preferences } = require('./workspace.cjs')

function createFolderHost({ ipcMain, dialog, openLink, BrowserWindow, session, home, runtime, forbidden, modules, moduleRoot, restart, onSession, practice, settle }) {
  const prefs = preferences(runtime.runtimeRoot)
  const pending = new WeakMap()
  let folder = null, remembered = null, missing = '', partition = null, switching = false
  let readyToQuit = false
  function newSession() {
    partition = folder ? session.fromPartition('folder-' + randomUUID(), {cache:false}) : session.defaultSession
    onSession(partition)
  }
  function start() {
    if (!practice) {
      try {
        remembered = prefs.load()
        if (remembered) folder = new Workspace(remembered,forbidden,prefs.identity())
      } catch (issue) { missing = 'Could not reopen the saved folder. Reconnect it and retry, or choose another workspace. ' + issue.message }
    }
    newSession()
  }
  function scope(event) {
    if (practice) return null
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || event.sender.session !== partition) throw Error('Open the workspace from the main EasyLab window.')
    const url = new URL(event.senderFrame.url)
    url.hash = ''
    if (url.href === home) return 'suite'
    const id = url.searchParams.get('easylabModule')
    if (!Object.hasOwn(modules,id)) throw Error('Unrecognised tool.')
    const expected = modules[id].webPort ? 'http://127.0.0.1:' + modules[id].webPort + '/' : pathToFileURL(path.join(moduleRoot(id),'web','index.html')).href
    url.search = ''
    if (url.href !== expected) throw Error('This page cannot access workspace files.')
    return id
  }
  function launcher(event) {
    if (scope(event) !== 'suite') throw Error('Choose a workspace from the tool library.')
  }
  const status = () => ({folder:folder?.location || null, remember:!!remembered, missing, previous:remembered?.directory || ''})
  function check() {
    if (missing) throw Error(missing)
    return folder?.verify() || runtime.runtimeRoot
  }
  ipcMain.handle('folder-status', event => { launcher(event); return status() })
  ipcMain.handle('folder-pick',async event=>{
    launcher(event)
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender),{
      title:'Choose a workspace folder',properties:['openDirectory','createDirectory'],
      ...(folder ? {defaultPath:folder.directory} : {}),
    })
    if (result.canceled || !result.filePaths.length) return null
    const location = inspectFolder(result.filePaths[0],forbidden)
    pending.set(event.sender,location)
    return location
  })
  ipcMain.handle('folder-use',async (event,mode,remember)=>{
    launcher(event)
    if(switching) throw Error('A workspace is already opening.')
    switching = true
    let next = null
    try {
      const current = BrowserWindow.fromWebContents(event.sender)
      if (BrowserWindow.getAllWindows().some(win=>win!==current && win.webContents.session===partition)) throw Error('Close the other EasyLab tool windows first.')
      const choice = mode==='selected' ? pending.get(event.sender) : mode==='retry' ? remembered : mode==='current' ? folder?.location : null
      if (mode!=='default' && !choice) throw Error('Choose the workspace again.')
      if (!await flush(current)) throw Error('Save the current changes before switching folders.')
      await settle()
      const same = choice && folder && choice.id===folder.id && choice.base===folder.base
      if (same) folder.verify()
      next = choice ? (same ? folder : new Workspace(choice,forbidden,prefs.identity())) : null
      const location = remember && next ? next.location : null
      prefs.save(location)
      remembered = location
      pending.delete(event.sender)
      missing = ''
      if (next !== folder) {
        const previous = folder
        folder = next
        newSession()
        restart(current)
        previous?.release()
      }
      return status()
    } catch (error) {
      if(next && next!==folder) next.release()
      throw error
    } finally { switching=false }
  })
  ipcMain.handle('folder-read',event=>{
    if(!folder) return null
    const tool=scope(event)
    return {scope:tool,...folder.load(tool)}
  })
  ipcMain.handle('folder-save',(event,version,data)=>{
    const tool=scope(event)
    if (!folder || !tool) throw Error('No active folder.')
    return folder.save(tool,version,data)
  })
  ipcMain.handle('folder-asset',(event,key)=>{ if(!scope(event) || !folder) throw Error('No active folder.'); return folder.asset(key) })
  ipcMain.handle('folder-store-asset',(event,bytes)=>{ if(!scope(event) || !folder) throw Error('No active folder.'); return folder.putAsset(bytes) })
  async function flush(win) {
    if (!folder || !win || win.isDestroyed() || win.webContents.session!==partition) return true
    return win.webContents.executeJavaScript('window.__easyLabFlush ? window.__easyLabFlush(true) : true')
  }
  // The preload sends only trusted clicks on reference links. Never launch
  // a browser in response to a script calling window.open on pasted content.
  ipcMain.on('open-reference-link', (event, href) => {
    try {
      if (!scope(event)) return
      const target = new URL(href)
      if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) return
      if (['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)) return
      void openLink(target.href).catch(error => console.warn('Could not open this link', error.message))
    } catch { /* Invalid URL or inactive workspace. */ }
  })
  function guard(win) {
    if (!practice) win.webContents.setWindowOpenHandler(({url}) => {
      let target
      try { target = new URL(url) } catch { return {action:'deny'} }
      if (['blob:', 'file:', 'about:'].includes(target.protocol)) return {action:'allow'}
      if (['http:', 'https:'].includes(target.protocol) && ['127.0.0.1','localhost','[::1]'].includes(target.hostname)) return {action:'allow'}
      return {action:'deny'}
    })
    let allowed=false, saving=false
    win.on('close',event=>{
      if(!folder || readyToQuit || allowed || win.webContents.session!==partition) return
      event.preventDefault()
      if (saving) return
      saving=true
      flush(win).then(ok=>{
        if(ok && !win.isDestroyed()){
          allowed=true
          win.close()
          allowed=false
        }
      }).catch(console.error).finally(()=>{ saving=false })
    })
  }
  return {
    start, check, flush, guard,
    get readyToQuit(){return readyToQuit},
    get switching(){return switching},
    async prepareQuit(){
      const saved = await Promise.all(BrowserWindow.getAllWindows().map(flush))
      readyToQuit = saved.every(Boolean)
      return readyToQuit
    },
    get session(){return partition},
    get current(){return folder},
    release(){folder?.release()},
    get layout(){return folder ? {...runtime,dataRoot:path.join(check(),'data')} : runtime},
  }
}
module.exports = { createFolderHost }
