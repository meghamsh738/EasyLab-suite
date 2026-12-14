import { useEffect, useRef, useState } from 'react'
import { ItemIllustration } from './StockIllustrations'
import { photoFromFile, readPhoto, type StockPhoto } from './photos'
import type { InventoryItem } from './model'
import './ItemPhoto.css'

function Camera() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11H2V8a1 1 0 0 1 1-1z" /><circle cx="12" cy="12.5" r="3.8" />
  </svg>
}

function usePhoto(id: string | undefined, draft?: StockPhoto) {
  const [stored, setStored] = useState<{id: string; photo?: StockPhoto}>()
  useEffect(() => {
    if (!id || draft) return
    let cancelled = false
    readPhoto(id).then(photo => {
      if (!cancelled) setStored({ id, photo })
    }).catch(() => { if (!cancelled) setStored({ id }) })
    return () => { cancelled = true }
  }, [id, draft])
  const match = id && stored?.id === id ? stored : undefined
  return { photo: draft ?? match?.photo, missing: Boolean(match && !match.photo && !draft) }
}

function Picture({ blob, alt }: { blob: Blob; alt: string }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const img = ref.current
    if (!img) return
    const src = URL.createObjectURL(blob)
    img.src = src
    return () => { URL.revokeObjectURL(src); img.removeAttribute('src') }
  }, [blob])
  return <img ref={ref} alt={alt} />
}

function EnlargedPhoto({ item, photo, close }: { item: InventoryItem; photo: StockPhoto; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog className="li-enlarged" ref={dialog} onClose={close} aria-label={'Photo of ' + item.name}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
    <div className="li-photo-top">
      <div><h2>{item.name}</h2><p>{[item.lot && 'Lot ' + item.lot, item.room, item.location].filter(Boolean).join(' · ')}</p></div>
      <button type="button" className="li-button li-button-subtle" onClick={() => setZoom(value => !value)}>{zoom ? 'Fit' : 'Zoom in'}</button>
      <button type="button" className="li-icon-button" aria-label="Close photo" onClick={() => dialog.current?.close()}>×</button>
    </div>
    <div className={'li-photo-scroll' + (zoom ? ' is-zoomed' : '')}>
      <Picture blob={photo.image} alt={item.name} />
    </div>
  </dialog>
}

type PhotoProps = {
  item: InventoryItem
  size: 'sheet' | 'row' | 'inspector'
  onEdit: (item: InventoryItem) => void
}

export function ItemPhoto({ item, size, onEdit }: PhotoProps) {
  const { photo, missing } = usePhoto(item.photoId)
  const [open, setOpen] = useState(false)
  const loading = Boolean(item.photoId && !photo && !missing)
  const title = (loading ? 'Loading photo of ' : photo ? 'Enlarge photo of ' : missing ? 'Replace missing photo for ' : 'Add photo for ') + item.name
  return <>
    <button className={'li-item-photo li-photo-' + size} type="button" aria-label={title} title={title}
      aria-haspopup="dialog" disabled={loading}
      onClick={() => photo ? setOpen(true) : onEdit(item)}>
      {photo ? <Picture blob={size === 'inspector' ? photo.image : photo.thumbnail} alt="" /> : <ItemIllustration item={item} />}
      {size === 'inspector' && <span className="li-photo-caption">{photo
        ? <><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 8V2h6m4 0h6v6M2 12v6h6m4 0h6v-6"/></svg>Enlarge</>
        : <><Camera />{loading ? 'Loading…' : missing ? 'Photo unavailable · Replace' : 'Add photo'}</>}</span>}
      {size !== 'inspector' && !photo && !loading && <span className="li-photo-plus" aria-hidden="true">+</span>}
    </button>
    {open && photo && <EnlargedPhoto key={photo.id} item={item} photo={photo} close={() => setOpen(false)} />}
  </>
}

type EditorProps = {
  item: InventoryItem | null
  draft: StockPhoto | null | undefined
  onChange: (photo: StockPhoto | null) => void
  onPending: (busy: boolean) => void
  busy: boolean
  disabled: boolean
}

export function PhotoEditor({ item, draft, onChange, onPending, busy, disabled }: EditorProps) {
  const input = useRef<HTMLInputElement>(null)
  const { photo, missing } = usePhoto(draft === undefined ? item?.photoId : undefined, draft ?? undefined)
  const [error, setError] = useState('')
  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [])
  const hasPhoto = Boolean(photo || (draft === undefined && item?.photoId))

  async function pick(file?: File) {
    if (!file || busy || disabled) return
    const current = ++generation.current
    onPending(true)
    setError('')
    try {
      const prepared = await photoFromFile(file)
      if (current === generation.current) onChange(prepared)
    } catch (reason) {
      if (current === generation.current) setError(reason instanceof Error ? reason.message : 'Try a different photo.')
    } finally { if (current === generation.current) onPending(false) }
  }

  return <div className="li-photo-editor" onDragOver={event => event.preventDefault()} onDrop={event => {
    event.preventDefault()
    void pick(event.dataTransfer.files[0])
  }}>
    <div className="li-photo-sample">{photo ? <Picture blob={photo.thumbnail} alt="Item photo preview" /> : <Camera />}</div>
    <div className="li-photo-choices">
      <input type="file" ref={input} hidden accept="image/jpeg,image/png,image/webp" data-testid="inventory-photo-file" aria-label="Choose an item photo"
        onChange={event => { void pick(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
      <div>
        <button type="button" className="li-text-button" disabled={busy || disabled} onClick={() => input.current?.click()}>{busy ? 'Preparing photo…' : hasPhoto ? 'Replace photo' : 'Add photo'}</button>
        {hasPhoto && <button className="li-text-button" type="button" disabled={busy || disabled} onClick={() => { onChange(null); setError('') }}>Remove photo</button>}
      </div>
      <small>{missing ? 'Photo unavailable. Choose a replacement or remove the link.' : 'Drop a JPEG, PNG or WebP here, up to 20 MB. A resized copy stays on this device and in JSON backups.'}</small>
      {error && <p role="alert">{error}</p>}
    </div>
  </div>
}
