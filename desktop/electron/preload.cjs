const { contextBridge, ipcRenderer } = require('electron')

const moduleArg = process.argv.find((arg) => arg.startsWith('--easylab-module='))
const moduleIdFromArg = moduleArg ? moduleArg.split('=')[1] : null
const moduleIdFromUrl = (() => {
  try {
    return new URL(window.location.href).searchParams.get('easylabModule')
  } catch {
    return null
  }
})()
const moduleId = moduleIdFromArg || moduleIdFromUrl

contextBridge.exposeInMainWorld('electronAPI', {
  startPractice: id => ipcRenderer.invoke('start-practice', id),
  getPracticeTool: () => ipcRenderer.invoke('get-practice-tool'),
  getCompletedPractice: () => ipcRenderer.invoke('get-completed-practice'),
  completePractice: () => ipcRenderer.invoke('complete-practice'),
  exitPractice: () => ipcRenderer.invoke('exit-practice'),
  onPracticeDownload: callback => {
    const handler = (_event, name) => callback(name)
    ipcRenderer.on('practice-download', handler)
    return () => ipcRenderer.removeListener('practice-download', handler)
  },
  launchModule: (target) => ipcRenderer.invoke('launch-module', target),
  openModuleInSuite: (target) => ipcRenderer.invoke('open-module-in-suite', target),
  returnToSuite: () => ipcRenderer.invoke('return-to-suite'),
  openNotebookInBrowser: () => ipcRenderer.invoke('open-notebook-in-browser'),
  saveGelProject: (fileName, contents) => ipcRenderer.invoke('save-gel-project', fileName, contents),
  prewarmModule: (target) => ipcRenderer.invoke('prewarm-module', target),
  prepareModuleLaunch: (target) => ipcRenderer.invoke('prepare-module-launch', target),
  getSuiteInfo: () => ipcRenderer.invoke('get-suite-info'),
  selectDirectory: (options) => ipcRenderer.invoke('select-directory', options),
  ensureDirectories: (paths) => ipcRenderer.invoke('ensure-directories', paths),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  getDefaultPaths: (target) => ipcRenderer.invoke('get-default-paths', target || moduleId),
  getPairingLink: () => ipcRenderer.invoke('get-pairing-link', moduleId),
  getZoomFactor: () => ipcRenderer.invoke('get-zoom-factor'),
  setZoomFactor: (value) => ipcRenderer.invoke('set-zoom-factor', value),
})
