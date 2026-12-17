import { useEffect, useRef, useState } from 'react'
import './WorkspaceFolder.css'

function FolderMark() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 18V6a2 2 0 0 1 2-2H9l2.5 2.5H20a1.5 1.5 0 0 1 1.5 1.5v10a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2Z"/>
    <path d="M2.5 10h19"/>
  </svg>
}

export default function WorkspaceFolder() {
  const api = window.electronAPI?.folder
  const dialog = useRef<HTMLDialogElement>(null)
  const [status, setStatus] = useState<WorkspaceStatus>()
  const [choice, setChoice] = useState<FolderChoice>()
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = choice ?? status?.folder
  const missing = Boolean(status?.missing)
  useEffect(() => {
    if (!api) return
    let cancelled = false
    api.status().then(value => {
      if (cancelled) return
      setStatus(value)
      if (value.missing) dialog.current?.showModal()
    }).catch(issue => { if (!cancelled) setError(String(issue)) })
    return () => { cancelled = true }
  }, [api])
  if (!api) return null

  async function change(action: 'pick' | 'default' | 'apply' | 'retry') {
    if (!api || busy) return
    setBusy(true)
    setError('')
    try {
      if (action === 'pick') {
        const picked = await api.choose()
        if (picked) setChoice(picked)
        return
      }
      const mode = action === 'apply' ? (choice ? 'selected' : 'current') : action
      const result = await api.use(mode, remember)
      setStatus(result)
      setChoice(undefined)
      dialog.current?.close()
    } catch (issue) {
      setError(String(issue).replace(/^.*?Error: (?=[^:]+$)/,''))
    } finally { setBusy(false) }
  }
  return <>
    <button className="workspace-folder-trigger" type="button" aria-label="Workspace folder" aria-haspopup="dialog"
      title={status?.folder?.base ?? 'Workspace folder'} onClick={()=>{
        setRemember(status?.folder ? status.remember : true)
        setChoice(undefined)
        if (status) setError('')
        dialog.current?.showModal()
      }}>
      <FolderMark/><span>Workspace folder</span>{status?.folder && <i aria-label="Connected"/>}
    </button>
    <dialog className="folder-dialog" ref={dialog} aria-labelledby="workspace-title" onCancel={event=>{
      if (missing || busy) event.preventDefault()
    }}>
      <h2 id="workspace-title">Workspace folder</h2>
      <p>Keep notes, files and results together across all ten tools.</p>
      {missing && !choice && <p className="folder-problem" role="alert">{status?.missing}<br/>{status?.previous}</p>}
      <section>
        <div className="folder-location">
          <FolderMark/>
          <div>
            <strong>{current ? current.directory.split('/').filter(Boolean).pop() || 'EasyLab Next' : missing ? 'Folder unavailable' : 'On this Mac'}</strong>
            <p>{current?.base ?? (missing ? 'Reconnect the drive or choose a different folder.' : 'Original storage for this development app')}</p>
          </div>
          {choice && <small>✓ Writable</small>}
        </div>
        <button type="button" disabled={busy} onClick={()=>void change('pick')}>{current || missing ? 'Change folder…' : 'Choose folder…'}</button>
      </section>
      {current && <label><input type="checkbox" checked={remember} disabled={busy} onChange={event=>setRemember(event.target.checked)}/>Open this folder when EasyLab starts</label>}
      <p className="folder-note">{current ? choice && !choice.id ? 'This starts a separate workspace. Your existing records stay where they are.' : 'If the drive disconnects, keep EasyLab open and retry after reconnecting.' : 'Choose a local folder or a mounted network drive. Each workspace keeps its own records.'}</p>
      {error && <p role="alert" className="folder-problem">{error}</p>}
      <footer>
        {(status?.folder || missing) && <button className="folder-reset" type="button" disabled={busy} onClick={()=>void change('default')}>Use original storage</button>}
        {!missing && <button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>}
        {(current || missing) && <button type="button" className="primary" disabled={busy} onClick={()=>void change(missing && !choice ? 'retry' : 'apply')}>{busy ? 'Opening…' : missing && !choice ? 'Retry' : 'Use this folder'}</button>}
      </footer>
    </dialog>
  </>
}
