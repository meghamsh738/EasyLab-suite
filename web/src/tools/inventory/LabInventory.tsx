import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import './LabInventory.css'
import { PhotoEditor, ItemPhoto } from './ItemPhoto'
import { parseBackup, portableBackup, saveWithPhotos, type StockPhoto } from './photos'
import { ItemIllustration, ShortcutIllustration } from './StockIllustrations'
import easyLabFlask from '../../assets/ui/easylab-flask.svg'
import {
  BACKUP_VERSION,
  INVENTORY_ICONS,
  MAX_EVENTS,
  MAX_ITEMS,
  STORAGE_KEY,
  createDefaultSnapshot,
  itemKey,
  makeEvent,
  makeId,
  parseSnapshot,
  serializeSnapshot,
} from './model'
import type { InventoryBookmark, InventoryItem, InventorySnapshot, EventAction } from './model'
import { createInventoryWorkbook } from './spreadsheet'
import { InventoryGroupField } from './InventoryGroupField'

const EXPIRING_DAYS = 30
const VIEW_STORAGE_KEY = 'easylab.next.lab-inventory-view.v1'
type StorageStatus = 'loading' | 'saving' | 'ready' | 'read-error' | 'corrupt' | 'write-error' | 'conflict'
type FilterKey = 'all' | 'low' | 'expiring' | 'expired' | 'archived'
type InventoryView = 'cards' | 'sheet'
type SelectedBookmark = { kind: 'category' | 'room'; id: string }
type DialogState =
  | { type: 'item'; item: InventoryItem | null }
  | { type: 'adjust'; itemId: string; action: 'received' | 'used' }
  | { type: 'archive'; itemId: string }
  | { type: 'import'; fileName: string; snapshot: InventorySnapshot; photos: StockPhoto[] }
  | { type: 'manage' }
  | null

type ItemDraft = {
  name: string
  category: string
  room: string
  location: string
  lot: string
  catalogNumber: string
  casNumber: string
  supplier: string
  sdsUrl: string
  unit: string
  amount: string
  reorderPoint: string
  expiry: string
  notes: string
}

type ImportMode = 'merge' | 'replace'
type InlineField = 'name' | 'category' | 'room' | 'location' | 'lot' | 'unit' | 'reorderPoint' | 'expiry' | 'supplier'
type DownloadOutcome = 'completed' | 'started' | 'unconfirmed'
type SnapshotSaveOptions = {
  feedbackItemId?: string
  closeDialogOnSuccess?: boolean
  allowCorruptRecovery?: boolean
  retry?: boolean
  photos?: StockPhoto[]
}
type FailedSnapshotSave = { snapshot: InventorySnapshot; options: Omit<SnapshotSaveOptions, 'retry'> }
type PracticeDownloadAPI = {
  onPracticeDownload?: (callback: (fileName: string) => void) => () => void
}

const EMPTY_SNAPSHOT: InventorySnapshot = createDefaultSnapshot()
const PRACTICE_PBS_ID = 'practice-pbs-1x'
const filterPaths: Record<FilterKey, string> = {
  all: 'M12 2 2 7v10l10 5 10-5V7L12 2Zm0 10L2 7m10 5L22 7M12 12v10',
  low: 'M12 3 2 21h20L12 3Zm0 6v5m0 3v.5',
  expiring: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  expired: 'M12 21a9 9 0 1 0 0-18 9 9 0 1 0 0 18ZM12 7v5l4 2',
  archived: 'M3 4h18v4H3zM5 8v12h14V8m-9 5h4',
}

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All items' },
  { key: 'low', label: 'Low stock' },
  { key: 'expiring', label: 'Expiring soon' },
  { key: 'expired', label: 'Expired' },
  { key: 'archived', label: 'Archived' },
]

function initialInventoryView(practice: boolean): { view: InventoryView; selectedBookmark: SelectedBookmark | null } {
  if (practice) return { view: 'cards', selectedBookmark: null }
  try {
    const saved = localStorage.getItem(VIEW_STORAGE_KEY)
    if (!saved) return { view: 'cards', selectedBookmark: null }
    const value = JSON.parse(saved) as { view?: unknown; selectedBookmark?: unknown }
    const view: InventoryView = value.view === 'sheet' ? 'sheet' : 'cards'
    if (typeof value.selectedBookmark === 'object' && value.selectedBookmark !== null) {
      const selected = value.selectedBookmark as { kind?: unknown; id?: unknown }
      if ((selected.kind === 'category' || selected.kind === 'room') && typeof selected.id === 'string') {
        return { view, selectedBookmark: { kind: selected.kind, id: selected.id } }
      }
    }
    return { view, selectedBookmark: null }
  } catch {
    return { view: 'cards', selectedBookmark: null }
  }
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function escapeCsv(value: string | number): string {
  const raw = String(value)
  const safe = /^[\t\r\n ]*[=+\-@]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}

function beginDownload(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type })
  beginBlobDownload(name, blob)
}

function beginBlobDownload(name: string, blob: Blob): void {
  const href = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(href), 1000)
}

function practiceDownloadNameMatches(requestedName: string, completedName: string): boolean {
  const completedLeaf = completedName.split(/[\\/]/).pop() ?? ''
  const expectedNames = /^practice[-_ ]/i.test(requestedName) ? [requestedName] : [requestedName, `Practice-${requestedName}`]
  return expectedNames.some(expectedName => {
    const expectedExtensionStart = expectedName.lastIndexOf('.')
    const completedExtensionStart = completedLeaf.lastIndexOf('.')
    const expectedExtension = expectedExtensionStart > 0 ? expectedName.slice(expectedExtensionStart) : ''
    const completedExtension = completedExtensionStart > 0 ? completedLeaf.slice(completedExtensionStart) : ''
    if (expectedExtension.toLocaleLowerCase() !== completedExtension.toLocaleLowerCase()) return false

    const expectedStem = expectedExtensionStart > 0 ? expectedName.slice(0, expectedExtensionStart) : expectedName
    const completedStem = completedExtensionStart > 0 ? completedLeaf.slice(0, completedExtensionStart) : completedLeaf
    if (completedStem.toLocaleLowerCase() === expectedStem.toLocaleLowerCase()) return true
    if (!completedStem.toLocaleLowerCase().startsWith(`${expectedStem} (`.toLocaleLowerCase())) return false
    return /^ \(\d+\)$/i.test(completedStem.slice(expectedStem.length))
  })
}

function downloadFile(
  name: string,
  content: string,
  type: string,
  practice = false,
  onPracticeDownload?: PracticeDownloadAPI['onPracticeDownload'],
): Promise<DownloadOutcome> {
  if (!practice) {
    beginDownload(name, content, type)
    return Promise.resolve('started')
  }

  if (!onPracticeDownload) {
    beginDownload(name, content, type)
    return Promise.resolve('started')
  }

  return new Promise(resolve => {
    let unsubscribe = () => {}
    let settled = false
    let timeout: number | null = null
    const finish = (outcome: DownloadOutcome) => {
      if (settled) return
      settled = true
      if (timeout !== null) window.clearTimeout(timeout)
      unsubscribe()
      resolve(outcome)
    }
    timeout = window.setTimeout(() => finish('unconfirmed'), 60_000)
    try {
      unsubscribe = onPracticeDownload(file => {
        if (practiceDownloadNameMatches(name, file)) finish('completed')
      })
      beginDownload(name, content, type)
    } catch {
      finish('unconfirmed')
    }
  })
}

function todayIso(): string {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

function daysUntil(date: string): number | null {
  if (!date || !isValidIsoDate(date)) return null
  const today = new Date(`${todayIso()}T00:00:00.000Z`).getTime()
  const target = new Date(`${date}T00:00:00.000Z`).getTime()
  return Math.round((target - today) / 86_400_000)
}

function isLow(item: InventoryItem): boolean {
  return item.amount <= item.reorderPoint
}

function isExpired(item: InventoryItem): boolean {
  const remaining = daysUntil(item.expiry)
  return remaining !== null && remaining < 0
}

function isExpiring(item: InventoryItem): boolean {
  const remaining = daysUntil(item.expiry)
  return remaining !== null && remaining >= 0 && remaining <= EXPIRING_DAYS
}

function makeDraft(item: InventoryItem | null): ItemDraft {
  if (!item) return {
    name: '', category: 'Chemicals', room: 'Lab', location: '', lot: '', catalogNumber: '', casNumber: '', supplier: '', sdsUrl: '',
    unit: '', amount: '0', reorderPoint: '0', expiry: '', notes: '',
  }
  return {
    name: item.name,
    category: item.category,
    room: item.room,
    location: item.location,
    lot: item.lot,
    catalogNumber: item.catalogNumber,
    casNumber: item.casNumber,
    supplier: item.supplier,
    sdsUrl: item.sdsUrl,
    unit: item.unit,
    amount: String(item.amount),
    reorderPoint: String(item.reorderPoint),
    expiry: item.expiry,
    notes: item.notes,
  }
}

function actionLabel(action: EventAction): string {
  const labels: Record<EventAction, string> = {
    created: 'Added item',
    edited: 'Edited item',
    received: 'Received stock',
    used: 'Used stock',
    archived: 'Archived item',
    restored: 'Restored item',
    imported: 'Imported backup',
  }
  return labels[action]
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 }).format(value)
}

function formatInventoryDate(value: string): string {
  if (!isValidIsoDate(value)) return value
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`))
}

function formatMovementDate(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
    : ''
}

function stepAmount(value: string, direction: -1 | 1): string {
  const current = Number(value)
  return String(Number(Math.max(0, (Number.isFinite(current) ? current : 0) + direction).toPrecision(10)))
}

function canApplyInline(item: InventoryItem, action: 'received' | 'used', rawAmount: string): boolean {
  const amount = Number(rawAmount)
  if (!rawAmount.trim() || !Number.isFinite(amount) || amount <= 0) return false
  if (action === 'used' && amount > item.amount) return false
  const after = action === 'received' ? item.amount + amount : item.amount - amount
  return Number.isFinite(after) && after >= 0
}

function inlinePreviewMessage(item: InventoryItem, action: 'received' | 'used', rawAmount: string, error: string): ReactNode {
  if (error) return error
  const amount = Number(rawAmount)
  if (!rawAmount.trim() || !Number.isFinite(amount) || amount <= 0) return 'Enter an amount above zero.'
  if (action === 'used' && amount > item.amount) return `Only ${formatQuantity(item.amount)} ${item.unit} is in stock.`
  const after = Number((action === 'received' ? item.amount + amount : item.amount - amount).toPrecision(12))
  if (!Number.isFinite(after) || after < 0) return 'That change would create an invalid stock amount.'
  return <>{action === 'received' ? 'After receipt' : 'After use'} <strong>{formatQuantity(after)} {item.unit}</strong>{after <= item.reorderPoint ? <span> · Low stock</span> : null}</>
}

function sortedBookmarks(bookmarks: InventoryBookmark[]): InventoryBookmark[] {
  return [...bookmarks].sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name))
}

function ensureBookmark(bookmarks: InventoryBookmark[], name: string, kind: 'category' | 'room'): InventoryBookmark[] {
  if (bookmarks.some(bookmark => bookmark.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase())) return bookmarks
  const icon = kind === 'category' ? 'folder' : 'room'
  return [...bookmarks, { id: `${kind}-${makeId()}`, name, icon, pinned: false }]
}

function mergeBookmarks(current: InventoryBookmark[], imported: InventoryBookmark[]): InventoryBookmark[] {
  const result = [...current]
  const names = new Set(current.map(bookmark => bookmark.name.trim().toLocaleLowerCase()))
  const ids = new Set(current.map(bookmark => bookmark.id))
  for (const bookmark of imported) {
    const name = bookmark.name.trim()
    const normalized = name.toLocaleLowerCase()
    if (names.has(normalized)) continue
    result.push({
      ...bookmark,
      id: ids.has(bookmark.id) ? `${bookmark.id}-${makeId()}` : bookmark.id,
      name,
    })
    names.add(normalized)
    ids.add(result[result.length - 1].id)
  }
  return result
}

function iconLabel(icon: string): string {
  return icon.split('-').map(part => `${part.slice(0, 1).toLocaleUpperCase()}${part.slice(1)}`).join(' ')
}

function makePracticeSnapshot(): InventorySnapshot {
  const now = new Date().toISOString()
  const item: InventoryItem = {
    id: PRACTICE_PBS_ID,
    name: 'Practice PBS (1×)',
    category: 'Reagent',
    room: 'Lab',
    location: 'Practice · demo shelf',
    lot: 'DEMO-001',
    catalogNumber: '',
    casNumber: '',
    supplier: '',
    sdsUrl: '',
    unit: 'mL',
    amount: 50,
    reorderPoint: 10,
    expiry: '2027-10-01',
    notes: 'Fictional training item only.',
    archived: false,
    createdAt: now,
    updatedAt: now,
  }
  return createDefaultSnapshot([item], [makeEvent(item, 'created', item.amount, 'Fictional practice item loaded.', now)])
}

function localTimestamp(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

type LabInventoryProps = { onBack: () => void; onStartPractice?: () => void; practice?: boolean }

export default function LabInventory({ onBack, onStartPractice, practice = false }: LabInventoryProps) {
  const [snapshot, setSnapshot] = useState<InventorySnapshot>(() => practice ? makePracticeSnapshot() : EMPTY_SNAPSHOT)
  const [storageStatus, setStorageStatus] = useState<StorageStatus>(() => practice ? 'ready' : 'loading')
  const [storageMessage, setStorageMessage] = useState('')
  const [recoveryText, setRecoveryText] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [shortcutQuery, setShortcutQuery] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [inlineAction, setInlineAction] = useState<'received' | 'used'>('used')
  const [inlineAmount, setInlineAmount] = useState('1')
  const [inlineError, setInlineError] = useState('')
  const [inlineSaving, setInlineSaving] = useState(false)
  const [viewPreference] = useState(() => initialInventoryView(practice))
  const [view, setView] = useState<InventoryView>(() => viewPreference.view)
  const [selectedBookmark, setSelectedBookmark] = useState<SelectedBookmark | null>(() => viewPreference.selectedBookmark)
  const [sheetMessage, setSheetMessage] = useState('')
  const [dialog, setDialog] = useState<DialogState>(null)
  const [draft, setDraft] = useState<ItemDraft>(() => makeDraft(null))
  // undefined keeps the existing photo, null explicitly removes it.
  const [photo, setPhoto] = useState<StockPhoto | null>()
  const [photoPending, setPhotoPending] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [readingBackup, setReadingBackup] = useState(false)
  const [formError, setFormError] = useState('')
  const [adjustAmount, setAdjustAmount] = useState('')
  const [adjustError, setAdjustError] = useState('')
  const [importMode, setImportMode] = useState<ImportMode>('merge')
  const [recoveryAcknowledged, setRecoveryAcknowledged] = useState(false)
  const [importError, setImportError] = useState('')
  const [practiceExportNotice, setPracticeExportNotice] = useState('')
  const [showAllHistory, setShowAllHistory] = useState(false)
  const [stockFeedback, setStockFeedback] = useState<{ itemId: string } | null>(null)
  const [managedCategories, setManagedCategories] = useState<InventoryBookmark[]>([])
  const [managedRooms, setManagedRooms] = useState<InventoryBookmark[]>([])
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newRoomName, setNewRoomName] = useState('')
  const [newCategoryIcon, setNewCategoryIcon] = useState('chemicals')
  const [newRoomIcon, setNewRoomIcon] = useState('room')
  const [manageError, setManageError] = useState('')
  const lastSavedRef = useRef<InventorySnapshot>(EMPTY_SNAPSHOT)
  const lastSavedRawRef = useRef<string | null | undefined>(undefined)
  const pendingWriteRef = useRef<Promise<boolean> | null>(null)
  const failedSaveRef = useRef<FailedSnapshotSave | null>(null)
  const modalRef = useRef<HTMLDialogElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const inlineSavePendingRef = useRef(false)
  const practiceMilestonesRef = useRef(new Set<number>())
  const lastPracticeStepRef = useRef(-1)

  const showStockFeedback = useCallback((itemId: string) => {
    setStockFeedback({ itemId })
  }, [])

  const persistSnapshot = useCallback((nextSnapshot: InventorySnapshot, options: SnapshotSaveOptions = {}): Promise<boolean> => {
    if (practice) {
      setSnapshot(nextSnapshot)
      if (options.feedbackItemId) showStockFeedback(options.feedbackItemId)
      if (options.closeDialogOnSuccess) setDialog(null)
      return Promise.resolve(true)
    }
    const retrying = options.retry === true && storageStatus === 'write-error'
      && failedSaveRef.current?.snapshot === nextSnapshot
    const recovering = options.allowCorruptRecovery === true && storageStatus === 'corrupt'
    if (pendingWriteRef.current || (storageStatus !== 'ready' && !retrying && !recovering)) return Promise.resolve(false)

    const expectedRaw = lastSavedRawRef.current
    if (expectedRaw === undefined) {
      setStorageMessage('The browser could not check the saved inventory before writing. Reload the latest inventory to continue.')
      setStorageStatus('read-error')
      return Promise.resolve(false)
    }

    const retryOptions: FailedSnapshotSave['options'] = {
      feedbackItemId: options.feedbackItemId,
      closeDialogOnSuccess: options.closeDialogOnSuccess,
      allowCorruptRecovery: options.allowCorruptRecovery,
      photos: options.photos,
    }
    let conflictDetected = false
    const write = (): string => {
      if (localStorage.getItem(STORAGE_KEY) !== expectedRaw) {
        conflictDetected = true
        throw new Error('The saved inventory changed in another window.')
      }
      const serialized = serializeSnapshot(nextSnapshot)
      localStorage.setItem(STORAGE_KEY, serialized)
      return serialized
    }

    setStockFeedback(null)
    setStorageMessage('')
    setStorageStatus('saving')
    const pending = Promise.resolve().then(async () => {
      try {
        const commit = () => saveWithPhotos(lastSavedRef.current, nextSnapshot, options.photos ?? [], write)
        const serialized = navigator.locks
          ? await navigator.locks.request(`${STORAGE_KEY}:write`, { mode: 'exclusive' }, commit)
          : await commit()
        lastSavedRef.current = nextSnapshot
        lastSavedRawRef.current = serialized
        failedSaveRef.current = null
        setSnapshot(nextSnapshot)
        setStorageMessage('')
        setStorageStatus('ready')
        if (options.feedbackItemId) showStockFeedback(options.feedbackItemId)
        if (options.closeDialogOnSuccess) setDialog(null)
        return true
      } catch {
        setSnapshot(lastSavedRef.current)
        if (conflictDetected) {
          failedSaveRef.current = null
          setStorageMessage('Inventory changed in another Suite window. Your change was not saved over it. Reload the latest saved inventory to continue.')
          setStorageStatus('conflict')
        } else {
          failedSaveRef.current = { snapshot: nextSnapshot, options: retryOptions }
          setStorageMessage(options.photos?.length
            ? 'Could not save the photo and item together. Your last saved stock is unchanged. Check available device storage and retry.'
            : 'The browser could not save this change. Retry the save or reload the last saved inventory.')
          setStorageStatus('write-error')
        }
        return false
      } finally {
        if (pendingWriteRef.current === pending) pendingWriteRef.current = null
      }
    })
    pendingWriteRef.current = pending
    return pending
  }, [practice, showStockFeedback, storageStatus])

  function retryFailedSave(): void {
    const failed = failedSaveRef.current
    if (!failed) return
    void persistSnapshot(failed.snapshot, { ...failed.options, retry: true })
  }

  async function leaveInventory(): Promise<void> {
    const pending = pendingWriteRef.current
    if (pending) {
      if (!await pending) return
      if (failedSaveRef.current) return
      onBack()
      return
    }
    if (failedSaveRef.current) {
      setStorageMessage('This inventory change is still waiting to save. Retry or reload the latest inventory before leaving.')
      return
    }
    if (storageStatus === 'saving') return
    onBack()
  }

  const completePracticeMilestone = useCallback((milestone: 0 | 1 | 2 | 3) => {
    if (!practice) return
    practiceMilestonesRef.current.add(milestone)
    while (practiceMilestonesRef.current.has(lastPracticeStepRef.current + 1)) {
      const step = lastPracticeStepRef.current + 1
      lastPracticeStepRef.current = step
      window.dispatchEvent(new CustomEvent('easylab-practice-progress', { detail: { id: 'lab-inventory', step } }))
    }
  }, [practice])

  const readInventory = useCallback(async () => {
    if (practice) {
      setSnapshot(makePracticeSnapshot())
      setRecoveryText(null)
      setStorageMessage('')
      setStorageStatus('ready')
      return
    }
    if (pendingWriteRef.current) return
    failedSaveRef.current = null
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === null) {
        lastSavedRawRef.current = null
        setSnapshot(EMPTY_SNAPSHOT)
        lastSavedRef.current = EMPTY_SNAPSHOT
        setRecoveryText(null)
        setStorageMessage('')
        setStorageStatus('ready')
        return
      }
      try {
        const source = JSON.parse(saved) as unknown
        const parsed = parseSnapshot(source)
        let currentSnapshot = parsed
        let currentRaw = saved
        if (typeof source === 'object' && source !== null && 'version' in source && source.version === 1) {
          const migrate = () => {
            const latest = localStorage.getItem(STORAGE_KEY)
            if (latest !== saved) {
              try {
                const latestValue = latest ? JSON.parse(latest) as unknown : null
                if (typeof latestValue === 'object' && latestValue !== null && 'version' in latestValue && (latestValue.version === BACKUP_VERSION || latestValue.version === 3)) {
                  return { conflict: false, raw: latest, snapshot: parseSnapshot(latestValue) }
                }
              } catch {
                // Keep the conflict path below for unreadable competing data.
              }
              return { conflict: true, raw: latest, snapshot: parsed }
            }
            const serialized = serializeSnapshot(parsed)
            localStorage.setItem(STORAGE_KEY, serialized)
            return { conflict: false, raw: serialized, snapshot: parsed }
          }
          let result: ReturnType<typeof migrate>
          try {
            result = navigator.locks
              ? await navigator.locks.request(`${STORAGE_KEY}:write`, { mode: 'exclusive' }, migrate)
              : migrate()
          } catch {
            lastSavedRawRef.current = saved
            setStorageMessage('The browser could not safely update the saved inventory format. Your current stock is still available in the original data.')
            setStorageStatus('write-error')
            return
          }
          if (result.conflict) {
            lastSavedRawRef.current = result.raw
            setStorageMessage('Inventory changed in another Suite window while it was being updated. Reload the latest saved inventory to continue.')
            setStorageStatus('conflict')
            return
          }
          currentRaw = result.raw ?? saved
          currentSnapshot = result.snapshot
        }
        lastSavedRawRef.current = currentRaw
        setSnapshot(currentSnapshot)
        lastSavedRef.current = currentSnapshot
        setRecoveryText(null)
        setStorageMessage('')
        setStorageStatus('ready')
      } catch (error) {
        lastSavedRawRef.current = saved
        setRecoveryText(saved)
        setStorageMessage(error instanceof Error ? error.message : 'Saved inventory data could not be read.')
        setStorageStatus('corrupt')
      }
    } catch {
      lastSavedRawRef.current = undefined
      setStorageMessage('This browser could not read local storage. Your saved inventory has not been changed.')
      setStorageStatus('read-error')
    }
  }, [practice])

  useEffect(() => { void readInventory() }, [readInventory])

  useEffect(() => {
    if (practice) return
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify({ view, selectedBookmark }))
    } catch {
      // Remembering the last view is optional when storage is unavailable.
    }
  }, [practice, selectedBookmark, view])

  useEffect(() => {
    if (practice) return
    const detectOtherWindowChange = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return
      failedSaveRef.current = null
      setStorageMessage('Inventory changed in another Suite window. This window has stopped editing so it does not overwrite newer stock. Reload the latest saved inventory to continue.')
      setStorageStatus('conflict')
    }
    window.addEventListener('storage', detectOtherWindowChange)
    return () => window.removeEventListener('storage', detectOtherWindowChange)
  }, [practice])

  useEffect(() => {
    if (!stockFeedback) return
    const timeout = window.setTimeout(() => setStockFeedback(null), 1_600)
    return () => window.clearTimeout(timeout)
  }, [stockFeedback])

  useEffect(() => {
    const modal = modalRef.current
    if (dialog && modal && !modal.open) {
      modal.showModal()
      modal.querySelector<HTMLElement>('[autofocus]')?.focus()
    } else if (!dialog && modal?.open) {
      modal.close()
    }
  }, [dialog])

  const activeItems = useMemo(() => snapshot.items.filter(item => !item.archived), [snapshot.items])
  useEffect(() => {
    if (storageStatus !== 'ready' || !selectedBookmark) return
    const bookmarks = selectedBookmark.kind === 'category' ? snapshot.categories : snapshot.rooms
    if (!bookmarks.some(bookmark => bookmark.id === selectedBookmark.id)) setSelectedBookmark(null)
  }, [selectedBookmark, snapshot.categories, snapshot.rooms, storageStatus])
  const stats = useMemo(() => ({
    total: activeItems.length,
    low: activeItems.filter(isLow).length,
    expired: activeItems.filter(isExpired).length,
    expiring: activeItems.filter(isExpiring).length,
  }), [activeItems])

  const shelf = selectedBookmark
    ? (selectedBookmark.kind === 'category' ? snapshot.categories : snapshot.rooms).find(entry => entry.id === selectedBookmark.id)
    : undefined
  const visibleItems = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return snapshot.items
      .filter(item => {
        if (filter === 'archived' ? !item.archived : item.archived) return false
        if (filter === 'low' && !isLow(item)) return false
        if (filter === 'expired' && !isExpired(item)) return false
        if (filter === 'expiring' && !isExpiring(item)) return false
        if (selectedBookmark) {
          const bookmarks = selectedBookmark.kind === 'category' ? snapshot.categories : snapshot.rooms
          const bookmark = bookmarks.find(value => value.id === selectedBookmark.id)
          if (bookmark && (selectedBookmark.kind === 'category' ? item.category : item.room).toLocaleLowerCase() !== bookmark.name.toLocaleLowerCase()) return false
        }
        if (!needle) return true
        return [item.name, item.category, item.room, item.location, item.lot, item.catalogNumber, item.casNumber,
          item.supplier, item.sdsUrl, item.unit, item.notes]
          .some(value => value.toLocaleLowerCase().includes(needle))
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [filter, query, selectedBookmark, snapshot.categories, snapshot.items, snapshot.rooms])

  useEffect(() => {
    if (!visibleItems.some(item => item.id === selectedItemId)) {
      const next = visibleItems[0] ?? null
      setSelectedItemId(next?.id ?? null)
      setInlineAction(next && next.amount <= 0 ? 'received' : 'used')
      setInlineAmount('1')
      setInlineError('')
    }
  }, [selectedItemId, visibleItems])

  useEffect(() => {
    if (practice && lastPracticeStepRef.current >= 0 && filter === 'low'
      && visibleItems.some(item => item.id === PRACTICE_PBS_ID)) {
      completePracticeMilestone(1)
    }
  }, [practice, filter, visibleItems, completePracticeMilestone])

  const currentDialogItem = dialog?.type === 'adjust' || dialog?.type === 'archive'
    ? snapshot.items.find(item => item.id === dialog.itemId) ?? null
    : null
  const selectedItem = visibleItems.find(item => item.id === selectedItemId) ?? null

  function chooseItem(item: InventoryItem): void {
    setSelectedItemId(item.id)
    setInlineAction(item.amount <= 0 ? 'received' : 'used')
    setInlineAmount('1')
    setInlineError('')
  }

  async function applyInlineAdjustment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (inlineSavePendingRef.current || !selectedItem || selectedItem.archived || storageStatus !== 'ready') return
    const amount = Number(Number(inlineAmount).toPrecision(12))
    if (inlineAmount.trim() === '' || !Number.isFinite(amount) || amount <= 0) {
      setInlineError('Enter an amount greater than zero.')
      return
    }
    if (inlineAction === 'used' && amount > selectedItem.amount) {
      setInlineError(`Only ${formatQuantity(selectedItem.amount)} ${selectedItem.unit} is in stock.`)
      return
    }
    const updatedAmount = inlineAction === 'received' ? selectedItem.amount + amount : selectedItem.amount - amount
    const resultingAmount = Number(updatedAmount.toPrecision(12))
    if (!Number.isFinite(resultingAmount) || resultingAmount < 0) {
      setInlineError('That change would create an invalid stock amount.')
      return
    }
    const now = new Date().toISOString()
    const updated = { ...selectedItem, amount: resultingAmount, updatedAt: now }
    const change = makeEvent(updated, inlineAction, resultingAmount,
      `${inlineAction === 'received' ? '+' : '−'}${formatQuantity(amount)} ${updated.unit} (now ${formatQuantity(resultingAmount)} ${updated.unit})`, now)
    inlineSavePendingRef.current = true
    setInlineSaving(true)
    try {
      const saved = await persistSnapshot({
        items: snapshot.items.map(item => item.id === updated.id ? updated : item),
        history: [change, ...snapshot.history].slice(0, MAX_EVENTS),
        categories: snapshot.categories,
        rooms: snapshot.rooms,
      }, { feedbackItemId: updated.id })
      if (!saved) return
      setInlineAmount('1')
      setInlineError('')
      if (practice && inlineAction === 'used' && updated.id === PRACTICE_PBS_ID
        && Math.abs(resultingAmount - selectedItem.reorderPoint) < 1e-9) completePracticeMilestone(0)
    } finally {
      inlineSavePendingRef.current = false
      setInlineSaving(false)
    }
  }

  function openNewItem(): void {
    setPhoto(undefined)
    setPhotoPending(false)
    const draft = makeDraft(null)
    if (shelf && selectedBookmark) draft[selectedBookmark.kind] = shelf.name
    setDraft(draft)
    setFormError('')
    setDialog({ type: 'item', item: null })
  }

  function openEditItem(item: InventoryItem): void {
    setPhoto(undefined)
    setPhotoPending(false)
    setDraft(makeDraft(item))
    setFormError('')
    setDialog({ type: 'item', item })
  }

  function openBookmark(kind: SelectedBookmark['kind'], bookmark: InventoryBookmark): void {
    setSelectedBookmark({ kind, id: bookmark.id })
    setFilter('all')
    setQuery('')
    setView('sheet')
    setSheetMessage('')
  }

  function openInventoryHome(): void {
    setShortcutQuery('')
    setSelectedBookmark(null)
    setFilter('all')
    setQuery('')
    setView('cards')
    setSheetMessage('')
  }

  function toggleBookmarkPin(kind: SelectedBookmark['kind'], id: string): void {
    if (storageStatus !== 'ready') return
    void persistSnapshot({
      ...snapshot,
      [kind === 'category' ? 'categories' : 'rooms']:
        (kind === 'category' ? snapshot.categories : snapshot.rooms).map(bookmark =>
          bookmark.id === id ? { ...bookmark, pinned: !bookmark.pinned } : bookmark),
    })
  }

  function openManageShortcuts(): void {
    setManagedCategories(snapshot.categories.map(bookmark => ({ ...bookmark })))
    setManagedRooms(snapshot.rooms.map(bookmark => ({ ...bookmark })))
    setNewCategoryName('')
    setNewRoomName('')
    setManageError('')
    setDialog({ type: 'manage' })
  }

  function addManagedBookmark(event: FormEvent<HTMLFormElement>, kind: 'category' | 'room'): void {
    event.preventDefault()
    const name = (kind === 'category' ? newCategoryName : newRoomName).trim()
    const existing = kind === 'category' ? managedCategories : managedRooms
    if (!name) {
      setManageError(`Enter a ${kind} name first.`)
      return
    }
    if (name.length > 120 || existing.some(bookmark => bookmark.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setManageError(`That ${kind} name is already in use, or is too long.`)
      return
    }
    const newBookmark: InventoryBookmark = {
      id: `${kind}-${makeId()}`,
      name,
      icon: kind === 'category' ? newCategoryIcon : newRoomIcon,
      pinned: false,
    }
    if (kind === 'category') {
      setManagedCategories(previous => [...previous, newBookmark])
      setNewCategoryName('')
    } else {
      setManagedRooms(previous => [...previous, newBookmark])
      setNewRoomName('')
    }
    setManageError('')
  }

  function updateManagedBookmark(kind: 'category' | 'room', id: string, patch: Partial<InventoryBookmark>): void {
    const update = (bookmarks: InventoryBookmark[]) => bookmarks.map(bookmark => bookmark.id === id ? { ...bookmark, ...patch } : bookmark)
    if (kind === 'category') setManagedCategories(previous => update(previous))
    else setManagedRooms(previous => update(previous))
    setManageError('')
  }

  async function saveManagedShortcuts(): Promise<void> {
    const allLists = [managedCategories, managedRooms]
    for (const [index, list] of allLists.entries()) {
      const kind = index === 0 ? 'category' : 'room'
      const normalized = list.map(bookmark => bookmark.name.trim().toLocaleLowerCase())
      if (list.some(bookmark => !bookmark.name.trim() || bookmark.name.length > 120)) {
        setManageError(`Every ${kind} needs a name of 120 characters or fewer.`)
        return
      }
      if (new Set(normalized).size !== normalized.length) {
        setManageError(`Each ${kind} needs a different name.`)
        return
      }
      if (list.some(bookmark => !INVENTORY_ICONS.includes(bookmark.icon as typeof INVENTORY_ICONS[number]))) {
        setManageError('Choose an icon from the list for each shortcut.')
        return
      }
    }
    if (storageStatus !== 'ready') return

    const categoryRenames = new Map<string, string>()
    const roomRenames = new Map<string, string>()
    for (const [before, after] of [
      [snapshot.categories, managedCategories],
      [snapshot.rooms, managedRooms],
    ] as const) {
      const renameMap = before === snapshot.categories ? categoryRenames : roomRenames
      for (const oldBookmark of before) {
        const nextBookmark = after.find(bookmark => bookmark.id === oldBookmark.id)
        if (nextBookmark && oldBookmark.name.trim() !== nextBookmark.name.trim()) {
          renameMap.set(oldBookmark.name.toLocaleLowerCase(), nextBookmark.name.trim())
        }
      }
    }
    const now = new Date().toISOString()
    const updatedItems = snapshot.items.map(item => {
      const category = categoryRenames.get(item.category.toLocaleLowerCase()) ?? item.category
      const room = roomRenames.get(item.room.toLocaleLowerCase()) ?? item.room
      return category === item.category && room === item.room ? item : { ...item, category, room, updatedAt: now }
    })
    const changedItems = updatedItems.filter((item, index) => item !== snapshot.items[index])
    const renameEvents = changedItems.map(item => makeEvent(
      item,
      'edited',
      item.amount,
      'Category or room shortcut renamed.',
      now,
    ))
    const nextSnapshot: InventorySnapshot = {
      ...snapshot,
      items: updatedItems,
      categories: managedCategories.map(bookmark => ({ ...bookmark, name: bookmark.name.trim() })),
      rooms: managedRooms.map(bookmark => ({ ...bookmark, name: bookmark.name.trim() })),
      history: [...renameEvents, ...snapshot.history].slice(0, MAX_EVENTS),
    }
    await persistSnapshot(nextSnapshot, { closeDialogOnSuccess: true })
  }

  function commitInlineField(item: InventoryItem, field: InlineField, rawValue: string): void {
    if (storageStatus !== 'ready') return
    const value = rawValue.trim()
    const stringRequired: InlineField[] = ['name', 'category', 'room', 'location', 'unit']
    if (stringRequired.includes(field) && !value) {
      setSheetMessage(`${field === 'name' ? 'Item name' : field === 'category' ? 'Category' : field === 'room' ? 'Room' : field === 'unit' ? 'Unit' : 'Storage location'} cannot be blank.`)
      return
    }
    if (field === 'reorderPoint' && (rawValue.trim() === '' || !Number.isFinite(Number(rawValue)) || Number(rawValue) < 0)) {
      setSheetMessage('Reorder point must be zero or more.')
      return
    }
    if (field === 'expiry' && value && !isValidIsoDate(value)) {
      setSheetMessage('Enter a real expiry date, or leave the date blank.')
      return
    }
    const patch: Partial<InventoryItem> = field === 'reorderPoint'
      ? { [field]: Number(Number(rawValue).toPrecision(12)) }
      : { [field]: value }
    const updated = { ...item, ...patch, updatedAt: new Date().toISOString() }
    if (itemKey(updated) !== itemKey(item) && snapshot.items.some(other => other.id !== item.id && !other.archived && itemKey(other) === itemKey(updated))) {
      setSheetMessage('This would duplicate an active item with the same name, lot, room, and location.')
      return
    }
    if (Object.entries(patch).every(([key, next]) => item[key as keyof InventoryItem] === next)) return

    const now = updated.updatedAt
    const event = makeEvent(updated, 'edited', updated.amount, `Updated ${field}.`, now)
    const nextSnapshot: InventorySnapshot = {
      ...snapshot,
      items: snapshot.items.map(current => current.id === item.id ? updated : current),
      history: [event, ...snapshot.history].slice(0, MAX_EVENTS),
      categories: field === 'category' ? ensureBookmark(snapshot.categories, value, 'category') : snapshot.categories,
      rooms: field === 'room' ? ensureBookmark(snapshot.rooms, value, 'room') : snapshot.rooms,
    }
    setSheetMessage('')
    void persistSnapshot(nextSnapshot, { feedbackItemId: item.id })
  }

  function updateDraft<K extends keyof ItemDraft>(key: K, value: ItemDraft[K]): void {
    setDraft(previous => ({ ...previous, [key]: value }))
    setFormError('')
  }

  async function saveItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (photoPending || storageStatus !== 'ready') return
    const editing = dialog?.type === 'item' ? dialog.item : null
    if (dialog?.type === 'item' && !dialog.item && snapshot.items.length >= MAX_ITEMS) {
      setFormError(`This inventory can hold up to ${MAX_ITEMS.toLocaleString()} items.`)
      return
    }
    const name = draft.name.trim()
    const category = draft.category.trim()
    const room = draft.room.trim()
    const location = draft.location.trim()
    const unit = draft.unit.trim()
    const amount = editing ? editing.amount : Number(Number(draft.amount).toPrecision(12))
    const reorderPoint = Number(Number(draft.reorderPoint).toPrecision(12))
    if (!name || !category || !room || !location || !unit) {
      setFormError('Enter an item name, category, room, storage location, and unit.')
      return
    }
    if (!editing && (draft.amount.trim() === '' || !Number.isFinite(amount) || amount < 0)) {
      setFormError('In-stock amount must be a number at or above zero.')
      return
    }
    if (draft.reorderPoint.trim() === '' || !Number.isFinite(reorderPoint) || reorderPoint < 0) {
      setFormError('Reorder point must be a number at or above zero.')
      return
    }
    if (draft.expiry && !isValidIsoDate(draft.expiry)) {
      setFormError('Enter a real expiry date, or leave the date blank.')
      return
    }
    if (draft.sdsUrl.trim()) {
      try {
        const url = new URL(draft.sdsUrl.trim())
        if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error()
      } catch {
        setFormError('Enter a full HTTPS or HTTP SDS link.')
        return
      }
    }
    const candidateKey = itemKey({ name, lot: draft.lot, room, location })
    const duplicate = snapshot.items.find(item => item.id !== (dialog?.type === 'item' ? dialog.item?.id : undefined)
      && !item.archived && itemKey(item) === candidateKey)
    if (duplicate) {
      setFormError('An active item with the same name, lot, room, and location already exists.')
      return
    }
    const now = new Date().toISOString()
    const next: InventoryItem = {
      id: editing?.id ?? makeId(),
      photoId: photo === undefined ? editing?.photoId : photo?.id,
      name,
      category,
      room,
      location,
      lot: draft.lot.trim(),
      catalogNumber: draft.catalogNumber.trim(),
      casNumber: draft.casNumber.trim(),
      supplier: draft.supplier.trim(),
      sdsUrl: draft.sdsUrl.trim(),
      unit,
      amount,
      reorderPoint,
      expiry: draft.expiry,
      notes: draft.notes.trim(),
      archived: editing?.archived ?? false,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    }
    const historyEvent = makeEvent(next, editing ? 'edited' : 'created', next.amount,
      editing ? `Item details updated. In stock: ${formatQuantity(next.amount)} ${next.unit}.` : `Starting stock: ${formatQuantity(next.amount)} ${next.unit}.`, now)
    const nextSnapshot: InventorySnapshot = {
      items: editing ? snapshot.items.map(item => item.id === next.id ? next : item) : [next, ...snapshot.items],
      history: [historyEvent, ...snapshot.history].slice(0, MAX_EVENTS),
      categories: ensureBookmark(snapshot.categories, category, 'category'),
      rooms: ensureBookmark(snapshot.rooms, room, 'room'),
    }
    await persistSnapshot(nextSnapshot, { closeDialogOnSuccess: true, photos: photo ? [photo] : undefined })
  }

  async function applyAdjustment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (storageStatus !== 'ready' || dialog?.type !== 'adjust' || !currentDialogItem) return
    const amount = Number(Number(adjustAmount).toPrecision(12))
    if (adjustAmount.trim() === '' || !Number.isFinite(amount) || amount <= 0) {
      setAdjustError('Enter an amount greater than zero.')
      return
    }
    if (dialog.action === 'used' && amount > currentDialogItem.amount) {
      setAdjustError(`Only ${formatQuantity(currentDialogItem.amount)} ${currentDialogItem.unit} is in stock.`)
      return
    }
    const updatedAmount = dialog.action === 'received'
      ? currentDialogItem.amount + amount
      : currentDialogItem.amount - amount
    const resultingAmount = Number(updatedAmount.toPrecision(12))
    if (!Number.isFinite(resultingAmount) || resultingAmount < 0) {
      setAdjustError('That change would create an invalid stock amount.')
      return
    }
    const now = new Date().toISOString()
    const updated = { ...currentDialogItem, amount: resultingAmount, updatedAt: now }
    const change = makeEvent(updated, dialog.action, resultingAmount,
      `${dialog.action === 'received' ? '+' : '−'}${formatQuantity(amount)} ${updated.unit} (now ${formatQuantity(resultingAmount)} ${updated.unit})`, now)
    const nextSnapshot: InventorySnapshot = {
      items: snapshot.items.map(item => item.id === updated.id ? updated : item),
      history: [change, ...snapshot.history].slice(0, MAX_EVENTS),
      categories: snapshot.categories,
      rooms: snapshot.rooms,
    }
    const saved = await persistSnapshot(nextSnapshot, { feedbackItemId: updated.id, closeDialogOnSuccess: true })
    if (!saved) return
    setAdjustAmount('')
    setAdjustError('')
    if (practice && dialog.action === 'used' && currentDialogItem.id === PRACTICE_PBS_ID
      && Math.abs(resultingAmount - currentDialogItem.reorderPoint) < 1e-9) {
      completePracticeMilestone(0)
    }
  }

  async function setArchived(archived: boolean): Promise<void> {
    if (storageStatus !== 'ready' || dialog?.type !== 'archive' || !currentDialogItem) return
    const now = new Date().toISOString()
    const updated = { ...currentDialogItem, archived, updatedAt: now }
    const change = makeEvent(updated, archived ? 'archived' : 'restored', updated.amount,
      archived ? 'Archived from active inventory.' : 'Restored to active inventory.', now)
    const nextSnapshot: InventorySnapshot = {
      items: snapshot.items.map(item => item.id === updated.id ? updated : item),
      history: [change, ...snapshot.history].slice(0, MAX_EVENTS),
      categories: snapshot.categories,
      rooms: snapshot.rooms,
    }
    if (await persistSnapshot(nextSnapshot, { closeDialogOnSuccess: true })) setFilter('all')
  }

  async function exportJson(): Promise<void> {
    if (backingUp) return
    setImportError('')
    setBackingUp(true)
    let data: string
    try { data = await portableBackup(snapshot) }
    catch (error) {
      setImportError(error instanceof Error ? error.message : 'Backup failed. Please try again.')
      return
    } finally { setBackingUp(false) }
    const fileName = practice ? 'easylab-inventory-practice-backup.json' : 'easylab-inventory-backup.json'
    setPracticeExportNotice(practice ? 'Waiting for the practice backup download to finish…' : '')
    const electronApi = (window as Window & { electronAPI?: PracticeDownloadAPI }).electronAPI
    const downloadOutcome = await downloadFile(fileName, data, 'application/json;charset=utf-8', practice, electronApi?.onPracticeDownload)
    const practiceSample = snapshot.items.find(item => item.id === PRACTICE_PBS_ID)
    const readyForLessonCompletion = Boolean(practiceSample && practiceSample.amount <= practiceSample.reorderPoint
      && filter === 'low' && visibleItems.some(item => item.id === PRACTICE_PBS_ID))
    if (practice) {
      if (downloadOutcome === 'unconfirmed') {
        setPracticeExportNotice('The backup download was not confirmed. Try again in this desktop practice window.')
        return
      }
      setPracticeExportNotice(downloadOutcome === 'completed'
        ? 'Practice backup saved in this practice window.'
        : 'Practice backup download started. Check your browser downloads to keep the example.')
      if (readyForLessonCompletion) completePracticeMilestone(2)
    }
  }

  function exportCsv(): void {
    const headers = ['ID', 'Name', 'Category', 'Room', 'Storage location', 'Lot', 'Catalog number', 'CAS number',
      'Supplier', 'SDS link', 'Unit', 'Amount', 'Reorder point', 'Expiry', 'Notes', 'Archived']
    const rows = visibleItems.map(item => [
      item.id, item.name, item.category, item.room, item.location, item.lot, item.catalogNumber, item.casNumber,
      item.supplier, item.sdsUrl, item.unit, item.amount, item.reorderPoint, item.expiry, item.notes,
      item.archived ? 'Yes' : 'No',
    ])
    const csv = [headers, ...rows].map(row => row.map(escapeCsv).join(',')).join('\r\n')
    downloadFile(`${practice ? 'easylab-inventory-practice' : 'easylab-inventory'}-${exportSelectionSlug()}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8')
  }

  function exportExcel(): void {
    if (practice || storageStatus !== 'ready' || visibleItems.length === 0) return
    beginBlobDownload(`easylab-inventory-${exportSelectionSlug()}.xlsx`, createInventoryWorkbook(visibleItems))
  }

  function exportSelectionSlug(): string {
    const bookmark = selectedBookmark
      ? (selectedBookmark.kind === 'category' ? snapshot.categories : snapshot.rooms).find(value => value.id === selectedBookmark.id)
      : null
    const label = bookmark?.name ?? (filter === 'all' ? 'all-items' : filter)
    return label.normalize('NFKD').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'inventory'
  }

  function downloadRecoveryCopy(): void {
    if (recoveryText === null) return
    downloadFile('easylab-inventory-recovery-copy.txt', recoveryText, 'text/plain;charset=utf-8')
  }

  async function readImportFile(file: File | undefined): Promise<void> {
    if (practice) return
    setImportError('')
    if (!file) return
    setReadingBackup(true)
    try {
      const { snapshot: parsed, photos } = await parseBackup(file)
      setImportMode(storageStatus === 'corrupt' ? 'replace' : 'merge')
      setRecoveryAcknowledged(false)
      setDialog({ type: 'import', fileName: file.name, snapshot: parsed, photos })
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'This backup could not be read.')
    } finally {
      setReadingBackup(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const matchingImportCount = useMemo(() => {
    if (dialog?.type !== 'import') return 0
    const ids = new Set(snapshot.items.map(item => item.id))
    const keys = new Set(snapshot.items.map(itemKey))
    return dialog.snapshot.items.filter(item => ids.has(item.id) || keys.has(itemKey(item))).length
  }, [dialog, snapshot.items])

  async function confirmImport(): Promise<void> {
    if (practice || dialog?.type !== 'import') return
    const imported = dialog.snapshot
    if (storageStatus === 'read-error' || storageStatus === 'write-error' || storageStatus === 'conflict') return
    if (storageStatus === 'corrupt' && !recoveryAcknowledged) return
    const importedEvent = makeEvent(
      { id: 'inventory', name: 'Inventory backup' },
      'imported',
      null,
      importMode === 'replace'
        ? `Restored ${imported.items.length} item${imported.items.length === 1 ? '' : 's'} from ${dialog.fileName}.`
        : `Added items from ${dialog.fileName}.`,
    )
    let nextSnapshot: InventorySnapshot
    if (importMode === 'replace' || storageStatus === 'corrupt') {
      nextSnapshot = { ...imported, history: [importedEvent, ...imported.history].slice(0, MAX_EVENTS) }
    } else {
      const ids = new Set(snapshot.items.map(item => item.id))
      const keys = new Set(snapshot.items.map(itemKey))
      const accepted = imported.items.filter(item => !ids.has(item.id) && !keys.has(itemKey(item)))
      if (snapshot.items.length + accepted.length > MAX_ITEMS) {
        setImportError(`The combined inventory would exceed ${MAX_ITEMS.toLocaleString()} items.`)
        return
      }
      const acceptedIds = new Set(accepted.map(item => item.id))
      const acceptedHistory = imported.history.filter(event => acceptedIds.has(event.itemId))
      nextSnapshot = {
        items: [...accepted, ...snapshot.items],
        history: [importedEvent, ...acceptedHistory, ...snapshot.history].slice(0, MAX_EVENTS),
        categories: mergeBookmarks(snapshot.categories, imported.categories),
        rooms: mergeBookmarks(snapshot.rooms, imported.rooms),
      }
    }
    const saved = await persistSnapshot(nextSnapshot, {
      closeDialogOnSuccess: true,
      allowCorruptRecovery: storageStatus === 'corrupt',
      photos: dialog.photos,
    })
    if (!saved) return
    setRecoveryText(null)
    setFilter('all')
  }

  const matchShortcut = (bookmark: InventoryBookmark) => bookmark.name.toLocaleLowerCase().includes(shortcutQuery.trim().toLocaleLowerCase())
  const homeCategories = snapshot.categories.filter(matchShortcut)
  const homeRooms = snapshot.rooms.filter(matchShortcut)
  const displayedHistory = showAllHistory ? snapshot.history : snapshot.history.slice(0, 8)

  function renderBookmarks(kind: SelectedBookmark['kind'], bookmarks: InventoryBookmark[]): ReactNode {
    return sortedBookmarks(bookmarks).map(bookmark => {
      const count = activeItems.filter(item => (kind === 'category' ? item.category : item.room).toLocaleLowerCase() === bookmark.name.toLocaleLowerCase()).length
      return <div key={bookmark.id} className="li-bookmark">
        <button
          type="button"
          className={`li-bookmark-open ${selectedBookmark?.kind === kind && selectedBookmark.id === bookmark.id ? 'li-bookmark-selected' : ''}`}
          aria-pressed={selectedBookmark?.kind === kind && selectedBookmark.id === bookmark.id}
          aria-label={`Open ${bookmark.name} stock sheet`}
          data-testid={`inventory-bookmark-${kind}-${bookmark.id.replace(/^(category|room)-/, '')}`}
          onClick={() => openBookmark(kind, bookmark)}
        >
          <span className="li-bookmark-art"><ShortcutIllustration icon={bookmark.icon} kind={kind} /></span>
          <span className="li-bookmark-copy"><strong>{bookmark.name}</strong><small>{count} {count === 1 ? 'item' : 'items'}</small></span>
        </button>
        <button type="button" className={`li-bookmark-pin ${bookmark.pinned ? 'is-pinned' : ''}`} aria-label={`${bookmark.pinned ? 'Unpin' : 'Pin'} ${bookmark.name}`} title={`${bookmark.pinned ? 'Unpin' : 'Pin'} favorite`} onClick={() => toggleBookmarkPin(kind, bookmark.id)}>{bookmark.pinned ? '★' : '☆'}</button>
      </div>
    })
  }

  function renderManagedBookmarks(kind: 'category' | 'room', bookmarks: InventoryBookmark[]): ReactNode {
    return bookmarks.map(bookmark => <div className="li-manage-bookmark" key={bookmark.id}>
      <label><span>{kind === 'category' ? 'Category' : 'Room'} name</span><input aria-label={`${kind === 'category' ? 'Category' : 'Room'} shortcut ${bookmark.name}`} value={bookmark.name} maxLength={120} onChange={event => updateManagedBookmark(kind, bookmark.id, { name: event.currentTarget.value })} /></label>
      <label><span>Illustration</span><select aria-label={`Icon for ${bookmark.name}`} value={bookmark.icon} onChange={event => updateManagedBookmark(kind, bookmark.id, { icon: event.currentTarget.value })}>{INVENTORY_ICONS.map(icon => <option key={icon} value={icon}>{iconLabel(icon)}</option>)}</select></label>
      <button type="button" className={`li-pin-button ${bookmark.pinned ? 'is-pinned' : ''}`} aria-label={`${bookmark.pinned ? 'Unpin' : 'Pin'} ${bookmark.name}`} onClick={() => updateManagedBookmark(kind, bookmark.id, { pinned: !bookmark.pinned })}>{bookmark.pinned ? '★ Pinned' : '☆ Pin favorite'}</button>
    </div>)
  }

  return (
    <main className="lab-inventory" data-practice-mode={practice ? 'true' : undefined}>
      <header className="li-chrome">
        <button className="li-wordmark" onClick={() => void leaveInventory()} type="button" aria-label="Back to tools" title="Back to tools"><img src={easyLabFlask} alt="" /><span>EasyLab</span></button>
        <h1>Lab Inventory</h1>
        <span className={`li-local-label ${practice ? 'li-practice-label' : ''}`} data-saved={!practice && storageStatus === 'ready' ? '' : undefined} role={storageStatus === 'saving' ? 'status' : undefined} aria-live={storageStatus === 'saving' ? 'polite' : undefined}><span className="li-local-dot" />{practice ? 'Practice data · not saved' : storageStatus === 'saving' ? 'Saving changes…' : storageStatus === 'ready' ? 'Saved on this device' : storageStatus === 'loading' ? 'Checking device storage' : storageStatus === 'conflict' ? 'Newer data found' : 'Local data needs attention'}</span>
          <div className="li-header-actions">
          {!practice && <>
            {onStartPractice && <button className="li-button li-button-subtle" type="button" data-practice-anchor="inventory-start-practice" onClick={onStartPractice} aria-label="Try practice lesson">Practice</button>}
            <input ref={fileInputRef} className="li-hidden-input" type="file" accept="application/json,.json" aria-label="Choose a Lab Inventory backup" onChange={event => void readImportFile(event.currentTarget.files?.[0])} />
            <button className="li-button li-button-subtle" type="button" data-testid="inventory-import" aria-label="Import backup" title="Import backup" disabled={readingBackup || storageStatus === 'loading' || storageStatus === 'read-error' || storageStatus === 'write-error' || storageStatus === 'conflict'} onClick={() => fileInputRef.current?.click()}>
              <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M8 10V2m-3 3 3-3 3 3M3 9.5v3h10v-3" /></svg><span>{readingBackup ? 'Checking…' : 'Import'}</span>
            </button>
          </>}
          <button className="li-button li-button-subtle" type="button" data-testid="inventory-export-json" aria-label="Back up inventory" title="Back up inventory" data-practice-anchor={practice ? 'inventory-export-backup' : undefined} onClick={() => void exportJson()} disabled={backingUp || storageStatus !== 'ready' || snapshot.items.length === 0}>
            <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M8 2v8m-3-3 3 3 3-3M3 12.5h10" /></svg><span>{backingUp ? 'Preparing…' : 'Back up'}</span>
          </button>
          {!practice && <button className="li-button li-button-subtle" type="button" data-testid="inventory-export-xlsx" aria-label="Export Excel" title="Export Excel" onClick={exportExcel} disabled={storageStatus !== 'ready' || visibleItems.length === 0}>
            <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M2 2.5h12v11H2zM5 5l6 6m0-6-6 6M2 6h12M6 2.5v3.5m4-3.5v3.5" /></svg><span>Excel</span>
          </button>}
          <button className="li-button li-button-subtle" type="button" data-testid="inventory-export-csv" aria-label="Export CSV" title="Export CSV" onClick={exportCsv} disabled={storageStatus !== 'ready' || visibleItems.length === 0}>
            <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M3 1.5h6l4 4v9H3v-13Z"/><path d="M9 1.5v4h4m-7 3h4m-4 2h4m-4 2h3"/></svg><span>CSV</span>
          </button>
          <button className="li-button li-button-primary" type="button" onClick={openNewItem} disabled={storageStatus !== 'ready'} data-testid="inventory-add">
            <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M8 3v10M3 8h10" /></svg> Add item
          </button>
          </div>
      </header>

      {practice && <div className="li-practice-banner" role="status"><strong>Practice mode</strong><span>Fictional sample only. Nothing is read from or saved to your regular inventory.</span></div>}

      {practice && practiceExportNotice && <div className="li-message li-message-neutral" role="status">{practiceExportNotice}</div>}

      {storageStatus === 'loading' && <div className="li-message li-message-neutral" role="status">Loading saved inventory…</div>}
      {(storageStatus === 'read-error' || storageStatus === 'write-error' || storageStatus === 'conflict') && (
        <div className="li-message li-message-error" role="alert">
          <div><strong>Inventory is read-only right now.</strong><p>{storageMessage}</p></div>
          {storageStatus === 'write-error' && failedSaveRef.current && <button type="button" className="li-button li-button-subtle" onClick={retryFailedSave}>Retry save</button>}
          <button type="button" className="li-button li-button-subtle" onClick={readInventory}>Reload latest inventory</button>
        </div>
      )}
      {storageStatus === 'corrupt' && (
        <div className="li-message li-message-error" role="alert">
          <div><strong>Saved inventory needs recovery.</strong><p>{storageMessage} Editing is paused so the saved data is not overwritten.</p>
            <p>Download a copy first. Then choose a valid backup to restore it.</p></div>
          <button type="button" className="li-button li-button-subtle" onClick={downloadRecoveryCopy}>Download recovery copy</button>
        </div>
      )}
      {importError && <div className="li-message li-message-error" role="alert"><p>{importError}</p><button type="button" aria-label="Dismiss import error" onClick={() => setImportError('')}>×</button></div>}

      {storageStatus === 'ready' && <>
        <div className={`li-workspace-grid ${view === 'sheet' ? 'li-workspace-sheet' : ''}`}>
        <nav className="li-shelves" aria-label="Inventory shortcuts">
          <div className="li-filter-row" role="group" aria-label="Filter inventory">
            {FILTERS.map(option => {
              const count = option.key === 'all' ? stats.total
                : option.key === 'low' ? stats.low
                  : option.key === 'expired' ? stats.expired
                    : option.key === 'expiring' ? stats.expiring
                      : snapshot.items.filter(item => item.archived).length
              return <button key={option.key} type="button" data-practice-anchor={practice && option.key === 'low' ? 'inventory-low-filter' : undefined} aria-pressed={!selectedBookmark && filter === option.key} onClick={() => { setSelectedBookmark(null); setFilter(option.key); setQuery(''); setSheetMessage('') }}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d={filterPaths[option.key]} /></svg>{option.label}<span>{count}</span></button>
            })}
          </div>

          {!practice && <>
            <h2 className="li-visually-hidden" id="li-shortcut-home-title">Start with a category or room</h2>
            <label className="li-search li-shelf-search"><span aria-hidden="true" /><input type="search" aria-label="Find a category or room" placeholder="Find a shelf" value={shortcutQuery} onChange={event => setShortcutQuery(event.currentTarget.value)} /></label>
            <div className="li-shelf-strip">
              {homeCategories.length > 0 && <section><h3>Categories</h3>{renderBookmarks('category', homeCategories)}</section>}
              {homeRooms.length > 0 && <section><h3>Rooms</h3>{renderBookmarks('room', homeRooms)}</section>}
              {!homeCategories.length && !homeRooms.length && <p role="status">No matching categories or rooms.</p>}
            </div>
            <button className="li-configure" type="button" data-testid="inventory-manage-shortcuts" onClick={openManageShortcuts}>
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h4m4 0h8M4 12h10m4 0h2M4 18h3m4 0h9M8 4h4v4H8zM14 10h4v4h-4zM7 16h4v4H7z" /></svg>
              Manage shortcuts
            </button>
          </>}
        </nav>
        <section className="li-inventory-panel" aria-labelledby="li-list-title">
          <div className="li-panel-heading">
            <h2 id="li-list-title">{shelf?.name ?? (filter === 'all' ? 'All stock' : FILTERS.find(option => option.key === filter)?.label)}</h2>
            {!practice && <div className="li-view-switch" role="group" aria-label="Stock view">
              {view === 'sheet' && <button type="button" className="li-text-button" onClick={openInventoryHome}>Inventory home</button>}
              <button type="button" title="Item list" aria-label="Item list" aria-pressed={view === 'cards'} onClick={() => setView('cards')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h1m4 0h11M4 12h1m4 0h11M4 19h1m4 0h11" /></svg></button>
              <button type="button" title="Edit stock sheet" aria-label="Stock sheet" data-testid="inventory-toggle-sheet" aria-pressed={view === 'sheet'} onClick={() => setView('sheet')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16" /></svg></button>
            </div>}
          </div>
          <label className="li-search"><span aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.currentTarget.value)} placeholder="Find an item, lot or location" aria-label="Search inventory" /></label>

          {view === 'sheet' && !practice ? <>
            {sheetMessage && <div className="li-sheet-message" role="alert">{sheetMessage}<button type="button" aria-label="Dismiss spreadsheet message" onClick={() => setSheetMessage('')}>×</button></div>}
            <div className="li-sheet-wrap" data-testid="inventory-stock-sheet" role="region" aria-label="Editable inventory stock sheet" tabIndex={0}>
              <table className="li-stock-sheet">
                <thead><tr><th scope="col">Item</th><th scope="col">Category</th><th scope="col">Room</th><th scope="col">Storage location</th><th scope="col">Lot</th><th scope="col">In stock</th><th scope="col">Unit</th><th scope="col">Reorder at</th><th scope="col">Expiry</th><th scope="col">Supplier</th><th scope="col">SDS</th><th scope="col">Actions</th></tr></thead>
                <tbody>{visibleItems.map(item => <tr key={item.id} data-testid="inventory-sheet-row" data-item-id={item.id}>
                  <td><div className="li-cell-name-photo">
                    <ItemPhoto key={item.photoId} item={item} size="sheet" onEdit={openEditItem} />
                    <InlineCell value={item.name} label={`Item name for ${item.name}`} field="name" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'name', value)} />
                  </div></td>
                  <td><InlineCell value={item.category} label={`Category for ${item.name}`} field="category" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'category', value)} /></td>
                  <td><InlineCell value={item.room} label={`Room for ${item.name}`} field="room" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'room', value)} /></td>
                  <td><InlineCell value={item.location} label={`Storage location for ${item.name}`} field="location" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'location', value)} /></td>
                  <td><InlineCell value={item.lot} label={`Lot for ${item.name}`} field="lot" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'lot', value)} /></td>
                  <td><output className="li-stock-readonly" aria-label={`In stock for ${item.name}`} aria-readonly="true">{formatQuantity(item.amount)}</output></td>
                  <td><InlineCell value={item.unit} label={`Unit for ${item.name}`} field="unit" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'unit', value)} /></td>
                  <td><InlineCell value={String(item.reorderPoint)} label={`Reorder point for ${item.name}`} field="reorderPoint" inputType="number" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'reorderPoint', value)} /></td>
                  <td><InlineCell value={item.expiry} label={`Expiry for ${item.name}`} field="expiry" inputType="date" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'expiry', value)} /></td>
                  <td><InlineCell value={item.supplier} label={`Supplier for ${item.name}`} field="supplier" disabled={storageStatus !== 'ready'} onCommit={value => commitInlineField(item, 'supplier', value)} /></td>
                  <td>{item.sdsUrl ? <a className="li-sds-link" href={item.sdsUrl} target="_blank" rel="noreferrer">Open SDS<span className="li-visually-hidden"> for {item.name}</span></a> : <button type="button" className="li-text-button" onClick={() => openEditItem(item)} disabled={storageStatus !== 'ready'}>Add link</button>}</td>
                  <td><div className="li-sheet-actions">
                    {!item.archived && <><button type="button" className="li-small-button" onClick={() => { setAdjustAmount(''); setAdjustError(''); setDialog({ type: 'adjust', itemId: item.id, action: 'received' }) }} disabled={storageStatus !== 'ready'}>Receive</button><button type="button" className="li-small-button" onClick={() => { setAdjustAmount(''); setAdjustError(''); setDialog({ type: 'adjust', itemId: item.id, action: 'used' }) }} disabled={storageStatus !== 'ready' || item.amount <= 0}>Use</button></>}
                    <button type="button" className="li-menu-button" aria-label={`Edit ${item.name}`} onClick={() => openEditItem(item)} disabled={storageStatus !== 'ready'}>Edit</button>
                    <button type="button" className="li-menu-button" aria-label={`${item.archived ? 'Restore' : 'Archive'} ${item.name}`} onClick={() => setDialog({ type: 'archive', itemId: item.id })} disabled={storageStatus !== 'ready'}>{item.archived ? 'Restore' : 'Archive'}</button>
                  </div></td>
                </tr>)}</tbody>
              </table>
              {visibleItems.length === 0 && <div className="li-empty li-sheet-empty"><span className="li-empty-icon" aria-hidden="true"><ShortcutIllustration icon={shelf?.icon ?? 'shelf'} kind={selectedBookmark?.kind ?? 'category'} /></span><h3>{query ? 'No matching items' : selectedBookmark ? 'This shelf is ready for stock' : 'Your stock sheet is empty'}</h3><p>{query ? 'Try another item name, room, supplier, or lot.' : 'Add an item here, then filter it by category or room any time.'}</p><button type="button" className="li-button li-button-primary" onClick={openNewItem}>Add to this shelf</button></div>}
            </div>
            <div className="li-list-footer">Showing {visibleItems.length} {visibleItems.length === 1 ? 'item' : 'items'} · Inline edits save when you press Enter, Tab, or leave a cell.</div>
          </> : <div className="li-item-list" aria-live="polite">
            {visibleItems.length > 0 && <div className="li-columns" aria-hidden="true">
              <span>Item &amp; lot</span><span>Location</span><span>In stock</span>
              <span className="li-col-optional">Expiry</span><span className="li-col-optional">Status</span>
            </div>}
            {visibleItems.length === 0 ? <div className="li-empty">
              <span className="li-empty-icon" aria-hidden="true"><ShortcutIllustration icon={shelf?.icon ?? 'shelf'} kind={selectedBookmark?.kind ?? 'category'} /></span>
              <h3>{query ? 'No matching items' : filter === 'archived' ? 'No archived items' : filter === 'all' ? (shelf ? 'No items on this shelf' : 'Your inventory starts here') : 'Nothing to review'}</h3>
              <p>{query ? 'Try a different name, lot, or location.' : filter === 'all' ? 'Add the reagents and supplies your lab uses.' : 'There are no items in this group right now.'}</p>
              {filter === 'all' && !query && <button type="button" className="li-button li-button-primary" onClick={openNewItem}>Add your first item</button>}
            </div> : visibleItems.map(item => <InventoryRow
              key={item.id}
              item={item}
              practice={practice}
              disabled={storageStatus !== 'ready'}
              updated={stockFeedback?.itemId === item.id}
              selected={selectedItemId === item.id}
              onSelect={chooseItem}
              onEdit={openEditItem}
              onAdjust={(target, action) => { setAdjustAmount(''); setAdjustError(''); setDialog({ type: 'adjust', itemId: target.id, action }) }}
              onArchive={target => setDialog({ type: 'archive', itemId: target.id })}
              onRestore={target => setDialog({ type: 'archive', itemId: target.id })}
            />)}
          </div>}
          {view === 'cards' && snapshot.items.length > 0 && <div className="li-list-footer">Showing {visibleItems.length} of {filter === 'archived' ? snapshot.items.filter(item => item.archived).length : activeItems.length} {filter === 'archived' ? 'archived' : 'active'} items</div>}
        </section>

        {view === 'cards' && selectedItem && <aside className="li-item-inspector" aria-label={`Selected item: ${selectedItem.name}`} data-testid="inventory-item-inspector">
          <div className="li-inspector-specimen">
            <div className="li-specimen-art">{practice ? <ItemIllustration item={selectedItem} /> :
              <ItemPhoto key={selectedItem.id + selectedItem.photoId} item={selectedItem} size="inspector" onEdit={openEditItem} />}</div>
            <div className="li-specimen-copy"><span className="li-specimen-lot">{selectedItem.lot ? `${selectedItem.category} · ${selectedItem.lot}` : selectedItem.category}</span><h2>{selectedItem.name}</h2><p><span aria-hidden="true">⌖</span> {selectedItem.room} · {selectedItem.location}</p></div>
            <button type="button" className="li-inspector-edit" aria-label={`Edit selected item: ${selectedItem.name}`} title="Edit item" onClick={() => openEditItem(selectedItem)} disabled={storageStatus !== 'ready'}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4" /></svg></button>
          </div>
          <form className="li-adjust-panel" onSubmit={event => void applyInlineAdjustment(event)}>
            <div className="li-balance-line"><div><span className="li-adjust-caption">In stock</span><strong className="li-adjust-amount">{formatQuantity(selectedItem.amount)} <small>{selectedItem.unit}</small></strong></div><span className={`li-inspector-status ${selectedItem.archived ? 'is-archived' : isExpired(selectedItem) ? 'is-alert' : isLow(selectedItem) || isExpiring(selectedItem) ? 'is-warn' : 'is-good'}`}>{selectedItem.archived ? 'Archived' : isExpired(selectedItem) ? 'Expired' : isLow(selectedItem) ? 'Low stock' : isExpiring(selectedItem) ? 'Expiring soon' : 'In range'}</span></div>
            <div className="li-reorder-line">Reorder at <strong>{formatQuantity(selectedItem.reorderPoint)} {selectedItem.unit}</strong>{selectedItem.expiry && <span> · Expires {formatInventoryDate(selectedItem.expiry)}</span>}</div>
            <div className="li-inline-action-tabs" role="group" aria-label="Stock movement">
              <button type="button" data-testid="inventory-inline-use-mode" aria-label="Use stock from selected item" aria-pressed={inlineAction === 'used'} onClick={() => { setInlineAction('used'); setInlineError('') }} disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving}><span aria-hidden="true">−</span> Use</button>
              <button type="button" data-testid="inventory-inline-receive-mode" aria-label="Receive stock for selected item" aria-pressed={inlineAction === 'received'} onClick={() => { setInlineAction('received'); setInlineError('') }} disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving}><span aria-hidden="true">＋</span> Receive</button>
            </div>
            <div className="li-inline-amount"><button type="button" aria-label="Decrease amount" onClick={() => setInlineAmount(value => stepAmount(value, -1))} disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving}>−</button><span><input data-testid="inventory-inline-amount" aria-label={`Amount to ${inlineAction === 'received' ? 'receive' : 'use'}`} type="number" min="0" step="any" value={inlineAmount} onChange={event => { setInlineAmount(event.currentTarget.value); setInlineError('') }} disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving} /><small>{selectedItem.unit}</small></span><button type="button" aria-label="Increase amount" onClick={() => setInlineAmount(value => stepAmount(value, 1))} disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving}>＋</button></div>
            <p className={`li-inline-preview ${inlineError ? 'has-error' : ''}`} aria-live="polite">{inlinePreviewMessage(selectedItem, inlineAction, inlineAmount, inlineError)}</p>
            <button className="li-record-movement" type="submit" data-testid="inventory-inline-record" disabled={selectedItem.archived || storageStatus !== 'ready' || inlineSaving || Boolean(inlineError) || !canApplyInline(selectedItem, inlineAction, inlineAmount)}>{inlineSaving ? 'Saving…' : inlineAction === 'received' ? 'Record receipt' : 'Record use'} <span aria-hidden="true">→</span></button>
          </form>
          <section className="li-item-movements" aria-labelledby="li-item-movements-title"><div className="li-movement-heading"><h3 id="li-item-movements-title">Recent movements</h3><span>{snapshot.history.filter(event => event.itemId === selectedItem.id).length}</span></div>
            {snapshot.history.filter(event => event.itemId === selectedItem.id).slice(0, 4).length === 0 ? <p className="li-movements-empty">New stock activity will appear here.</p> : <ol>{snapshot.history.filter(event => event.itemId === selectedItem.id).slice(0, 4).map(event => <li key={event.id}><span className={`li-movement-mark li-movement-${event.action}`} aria-hidden="true">{event.action === 'received' ? '+' : event.action === 'used' ? '−' : '·'}</span><span className="li-movement-event"><strong>{actionLabel(event.action)}</strong><small>{event.details || event.itemName}</small></span><time dateTime={event.timestamp}>{formatMovementDate(event.timestamp)}</time></li>)}</ol>}
          </section>
        </aside>}
        </div>

        <details className="li-audit"><summary>Stock summary and full history</summary>
        <section className="li-stat-grid" aria-label="Inventory summary">
          <div className="li-stat"><span>Active items</span><strong>{stats.total}</strong><small>Across all locations</small></div>
          <div className={`li-stat ${stats.low > 0 ? 'li-stat-warn' : ''}`}><span>Low stock</span><strong>{stats.low}</strong><small>At or below reorder point</small></div>
          <div className={`li-stat ${stats.expiring + stats.expired > 0 ? 'li-stat-alert' : ''}`}><span>Expiry attention</span><strong>{stats.expired + stats.expiring}</strong><small>{stats.expired} expired · {stats.expiring} within 30 days</small></div>
        </section>

        <section className="li-history-panel" aria-labelledby="li-history-title">
          <div className="li-history-heading"><div><h2 id="li-history-title">Recent changes</h2></div>
            {snapshot.history.length > 8 && <button type="button" className="li-text-button" onClick={() => setShowAllHistory(value => !value)}>{showAllHistory ? 'Show recent' : 'View all'}</button>}
          </div>
          {displayedHistory.length === 0 ? <p className="li-history-empty">Changes to your inventory will appear here.</p> : <ol className="li-history-list">
            {displayedHistory.map(event => <li key={event.id}>
              <span className={`li-history-mark li-history-${event.action}`} aria-hidden="true">{event.action === 'received' ? '↓' : event.action === 'used' ? '↑' : '·'}</span>
              <div className="li-history-copy"><strong>{actionLabel(event.action)}</strong><span>{event.itemName}{event.details ? ` · ${event.details}` : ''}</span></div>
              <time dateTime={event.timestamp}>{localTimestamp(event.timestamp)}</time>
            </li>)}
          </ol>}
        </section>
        </details>
      </>}

      <dialog ref={modalRef} className="li-dialog" aria-labelledby="li-dialog-title" data-testid="inventory-dialog" onCancel={event => { event.preventDefault(); setDialog(null) }} onClick={event => { if (event.target === event.currentTarget) setDialog(null) }}>
        {dialog && (storageStatus === 'conflict' || storageStatus === 'write-error') && <div className="li-dialog-storage-warning" role="alert">
          <div><strong>{storageStatus === 'conflict' ? 'A newer inventory was saved elsewhere.' : 'This save did not finish.'}</strong><span>{storageMessage}</span></div>
          {storageStatus === 'write-error' && failedSaveRef.current && <button type="button" className="li-button li-button-subtle" onClick={retryFailedSave}>Retry save</button>}
          <button type="button" className="li-button li-button-subtle" onClick={() => { setDialog(null); readInventory() }}>Reload latest inventory</button>
        </div>}
        {dialog?.type === 'item' && <form className="li-dialog-content" onSubmit={saveItem} noValidate>
          <div className="li-dialog-heading"><div><p className="li-eyebrow">INVENTORY ITEM</p><h2 id="li-dialog-title">{dialog.item ? 'Edit item' : 'Add item'}</h2></div><button className="li-icon-button" type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></div>
          {!practice && <PhotoEditor item={dialog.item} draft={photo} busy={photoPending} disabled={storageStatus !== 'ready'} onChange={setPhoto} onPending={setPhotoPending} />}
          <div className="li-form-grid">
            <Field label="Item name" required><input autoFocus required data-testid="inventory-name" value={draft.name} onChange={event => updateDraft('name', event.currentTarget.value)} maxLength={120} placeholder="e.g. PBS, 1×" /></Field>
            <InventoryGroupField label="Category" value={draft.category} options={snapshot.categories} onChange={value => updateDraft('category', value)} />
            <InventoryGroupField label="Room" value={draft.room} options={snapshot.rooms} onChange={value => updateDraft('room', value)} />
            <Field label="Storage location" required><input required value={draft.location} onChange={event => updateDraft('location', event.currentTarget.value)} maxLength={120} placeholder="e.g. Fridge 2 · Shelf B" /></Field>
            <Field label="Lot or reference"><input value={draft.lot} onChange={event => updateDraft('lot', event.currentTarget.value)} maxLength={120} placeholder="Optional" /></Field>
            <Field label="Catalog number"><input value={draft.catalogNumber} onChange={event => updateDraft('catalogNumber', event.currentTarget.value)} maxLength={120} placeholder="Optional" /></Field>
            <Field label="CAS number"><input value={draft.casNumber} onChange={event => updateDraft('casNumber', event.currentTarget.value)} maxLength={80} placeholder="Optional" /></Field>
            <Field label="Supplier"><input value={draft.supplier} onChange={event => updateDraft('supplier', event.currentTarget.value)} maxLength={120} placeholder="Optional" /></Field>
            <Field label="SDS link" help="Use a full HTTPS or HTTP link."><input type="url" value={draft.sdsUrl} onChange={event => updateDraft('sdsUrl', event.currentTarget.value)} maxLength={2000} placeholder="https://…" /></Field>
            <Field label="Unit" required><input required value={draft.unit} onChange={event => updateDraft('unit', event.currentTarget.value)} maxLength={32} placeholder="e.g. mL, tubes, g" /></Field>
            {dialog.item
              ? <Field label="In stock" help="Use Receive or Use to change this count."><output className="li-current-stock" aria-label={`In stock for ${dialog.item.name}`} aria-readonly="true">{formatQuantity(dialog.item.amount)} {dialog.item.unit}</output></Field>
              : <Field label="Amount in stock" required help="This is the starting count. Later changes use Receive or Use."><input required type="number" min="0" step="any" value={draft.amount} onChange={event => updateDraft('amount', event.currentTarget.value)} /></Field>}
            <Field label="Reorder point" required help="Show low stock at or below this amount."><input required type="number" min="0" step="any" value={draft.reorderPoint} onChange={event => updateDraft('reorderPoint', event.currentTarget.value)} /></Field>
            <Field label="Expiry date" help="Leave blank if there is no expiry date."><input type="date" value={draft.expiry} onChange={event => updateDraft('expiry', event.currentTarget.value)} /></Field>
            <Field label="Notes" className="li-field-wide"><textarea rows={3} maxLength={1000} value={draft.notes} onChange={event => updateDraft('notes', event.currentTarget.value)} placeholder="Optional handling or ordering notes" /></Field>
          </div>
          {formError && <p className="li-form-error" role="alert">{formError}</p>}
          <div className="li-dialog-actions"><button className="li-button li-button-subtle" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="li-button li-button-primary" type="submit" data-testid="inventory-save" disabled={photoPending || storageStatus !== 'ready'}>{dialog.item ? 'Save changes' : 'Add to inventory'}</button></div>
        </form>}

        {dialog?.type === 'manage' && <div className="li-dialog-content li-manage-dialog">
          <div className="li-dialog-heading"><div><p className="li-eyebrow">MAKE IT YOURS</p><h2 id="li-dialog-title">Manage shortcuts</h2></div><button className="li-icon-button" type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></div>
          <p className="li-dialog-intro">Rename a category or room, choose its illustration, and pin the places you visit most. Renaming updates the same stock records everywhere.</p>
          <section className="li-manage-section"><h3>Categories</h3><div className="li-manage-list">{renderManagedBookmarks('category', managedCategories)}</div>
            <form className="li-add-shortcut" onSubmit={event => addManagedBookmark(event, 'category')}><label><span>New category</span><input aria-label="New category name" value={newCategoryName} onChange={event => { setNewCategoryName(event.currentTarget.value); setManageError('') }} maxLength={120} placeholder="e.g. Buffers" /></label><label><span>Icon</span><select aria-label="New category icon" value={newCategoryIcon} onChange={event => setNewCategoryIcon(event.currentTarget.value)}>{INVENTORY_ICONS.map(icon => <option key={icon} value={icon}>{iconLabel(icon)}</option>)}</select></label><button className="li-button li-button-subtle" type="submit">Add category</button></form>
          </section>
          <section className="li-manage-section"><h3>Rooms</h3><div className="li-manage-list">{renderManagedBookmarks('room', managedRooms)}</div>
            <form className="li-add-shortcut" onSubmit={event => addManagedBookmark(event, 'room')}><label><span>New room</span><input aria-label="New room name" value={newRoomName} onChange={event => { setNewRoomName(event.currentTarget.value); setManageError('') }} maxLength={120} placeholder="e.g. Cell culture room" /></label><label><span>Icon</span><select aria-label="New room icon" value={newRoomIcon} onChange={event => setNewRoomIcon(event.currentTarget.value)}>{INVENTORY_ICONS.map(icon => <option key={icon} value={icon}>{iconLabel(icon)}</option>)}</select></label><button className="li-button li-button-subtle" type="submit">Add room</button></form>
          </section>
          {manageError && <p className="li-form-error" role="alert">{manageError}</p>}
          <div className="li-dialog-actions"><button className="li-button li-button-subtle" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="li-button li-button-primary" type="button" onClick={saveManagedShortcuts} disabled={storageStatus !== 'ready'}>Save shortcuts</button></div>
        </div>}

        {dialog?.type === 'adjust' && currentDialogItem && <form className="li-dialog-content" onSubmit={applyAdjustment} noValidate>
          <div className="li-dialog-heading"><div><p className="li-eyebrow">STOCK CHANGE</p><h2 id="li-dialog-title">{dialog.action === 'received' ? 'Receive stock' : 'Record use'}</h2></div><button className="li-icon-button" type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></div>
          <p className="li-dialog-intro"><strong>{currentDialogItem.name}</strong><span>In stock: {formatQuantity(currentDialogItem.amount)} {currentDialogItem.unit}</span></p>
          <Field label={`Amount to ${dialog.action === 'received' ? 'receive' : 'use'} (${currentDialogItem.unit})`} required><input autoFocus required data-testid="inventory-adjust-amount" type="number" min="0.0000001" step="any" value={adjustAmount} onChange={event => { setAdjustAmount(event.currentTarget.value); setAdjustError('') }} /></Field>
          {adjustError && <p className="li-form-error" role="alert">{adjustError}</p>}
          <div className="li-dialog-actions"><button className="li-button li-button-subtle" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="li-button li-button-primary" type="submit" data-testid="inventory-adjust-save" disabled={storageStatus !== 'ready'}>Save stock change</button></div>
        </form>}

        {dialog?.type === 'archive' && currentDialogItem && <div className="li-dialog-content">
          <div className="li-dialog-heading"><div><p className="li-eyebrow">{currentDialogItem.archived ? 'RESTORE ITEM' : 'ARCHIVE ITEM'}</p><h2 id="li-dialog-title">{currentDialogItem.archived ? 'Restore to inventory?' : 'Archive this item?'}</h2></div><button className="li-icon-button" type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></div>
          <p className="li-dialog-intro"><strong>{currentDialogItem.name}</strong><span>{currentDialogItem.archived ? 'It will return to active inventory.' : 'It will leave the active list. Its details and change history will be kept.'}</span></p>
          <div className="li-dialog-actions"><button className="li-button li-button-subtle" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="li-button li-button-primary" type="button" disabled={storageStatus !== 'ready'} onClick={() => setArchived(!currentDialogItem.archived)}>{currentDialogItem.archived ? 'Restore item' : 'Archive item'}</button></div>
        </div>}

        {dialog?.type === 'import' && <div className="li-dialog-content">
          <div className="li-dialog-heading"><div><p className="li-eyebrow">BACKUP REVIEW</p><h2 id="li-dialog-title">Import inventory</h2></div><button className="li-icon-button" type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button></div>
          <div className="li-import-file"><span className="li-file-glyph" aria-hidden="true">JSON</span><div><strong>{dialog.fileName}</strong><span>{dialog.snapshot.items.length} items · {dialog.snapshot.history.length} recorded changes</span></div></div>
          {storageStatus === 'corrupt' ? <div className="li-import-warning"><strong>The saved inventory could not be read.</strong><p>Restoring this file replaces it. Download the recovery copy first, then confirm that you have saved it.</p><label className="li-check-row"><input type="checkbox" checked={recoveryAcknowledged} onChange={event => setRecoveryAcknowledged(event.currentTarget.checked)} /> I saved a copy of the current data, or accept replacing it.</label></div> : <>
            <p className="li-dialog-intro">{matchingImportCount > 0 ? `${matchingImportCount} imported item${matchingImportCount === 1 ? ' matches' : 's match'} existing IDs or name, lot, room, and location.` : 'No imported items match what is already saved.'}</p>
            {dialog.photos.length > 0 && <p>{dialog.photos.length} item {dialog.photos.length === 1 ? 'photo' : 'photos'} in backup. Only photos for imported items will be saved.</p>}
            <fieldset className="li-import-options"><legend>Choose what to do</legend>
              <label className="li-import-option"><input type="radio" name="import-mode" value="merge" checked={importMode === 'merge'} onChange={() => setImportMode('merge')} /><span><strong>Add new items</strong><small>Keep current items and skip matches.</small></span></label>
              <label className="li-import-option"><input type="radio" name="import-mode" value="replace" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} /><span><strong>Replace all saved data</strong><small>Use the backup items and change history.</small></span></label>
            </fieldset>
          </>}
          {importError && <p className="li-form-error" role="alert">{importError}</p>}
          <div className="li-dialog-actions"><button className="li-button li-button-subtle" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="li-button li-button-primary" type="button" disabled={(storageStatus !== 'ready' && storageStatus !== 'corrupt') || (storageStatus === 'corrupt' && !recoveryAcknowledged)} onClick={confirmImport}>{storageStatus === 'corrupt' || importMode === 'replace' ? 'Restore backup' : 'Add new items'}</button></div>
        </div>}
      </dialog>
    </main>
  )
}

function Field({ label, required, help, className = '', children }: { label: string; required?: boolean; help?: string; className?: string; children: ReactNode }) {
  return <label className={`li-field ${className}`}>
    <span className="li-field-label">{label}{required && <span className="li-required" aria-hidden="true">Required</span>}</span>
    {children}
    {help && <small>{help}</small>}
  </label>
}

type InlineCellProps = {
  value: string
  label: string
  field: InlineField
  disabled?: boolean
  inputType?: 'text' | 'number' | 'date'
  onCommit: (value: string) => void
}

function InlineCell(props: InlineCellProps) {
  return <InlineCellInput key={`${props.field}:${props.value}`} {...props} />
}

function InlineCellInput({ value, label, field, inputType = 'text', disabled = false, onCommit }: InlineCellProps) {
  const [draft, setDraft] = useState(value)
  const cancelOnBlurRef = useRef(false)

  return <input
    className={`li-cell-input li-cell-${field}`}
    disabled={disabled}
    type={inputType}
    min={inputType === 'number' ? '0' : undefined}
    step={inputType === 'number' ? 'any' : undefined}
    maxLength={inputType === 'text' ? 120 : undefined}
    aria-label={label}
    title="Press Enter or Tab to save this cell"
    value={draft}
    onChange={event => setDraft(event.currentTarget.value)}
    onBlur={event => {
      if (cancelOnBlurRef.current) {
        cancelOnBlurRef.current = false
        return
      }
      onCommit(event.currentTarget.value)
    }}
    onKeyDown={event => {
      if (event.key === 'Enter') {
        event.preventDefault()
        event.currentTarget.blur()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        cancelOnBlurRef.current = true
        event.currentTarget.value = value
        setDraft(value)
        event.currentTarget.blur()
      }
    }}
  />
}

function InventoryRow({
  item,
  practice = false,
  updated = false,
  disabled = false,
  selected = false,
  onSelect,
  onEdit,
  onAdjust,
  onArchive,
  onRestore,
}: {
  item: InventoryItem
  practice?: boolean
  updated?: boolean
  disabled?: boolean
  selected?: boolean
  onSelect: (item: InventoryItem) => void
  onEdit: (item: InventoryItem) => void
  onAdjust: (item: InventoryItem, action: 'received' | 'used') => void
  onArchive: (item: InventoryItem) => void
  onRestore: (item: InventoryItem) => void
}) {
  const badges = item.archived ? [{ label: 'Archived', kind: 'neutral' }]
    : [
      ...(isExpired(item) ? [{ label: 'Expired', kind: 'danger' }] : []),
      ...(isLow(item) ? [{ label: 'Low stock', kind: 'warning' }] : []),
      ...(!isExpired(item) && isExpiring(item) ? [{ label: 'Expiring soon', kind: 'warning' }] : []),
      ...(!isExpired(item) && !isExpiring(item) && !isLow(item) ? [{ label: 'In range', kind: 'good' }] : []),
    ]
  const remainingDays = daysUntil(item.expiry)
  const expiryLabel = !item.expiry ? 'No expiry date' : isExpired(item) ? `Expired ${formatInventoryDate(item.expiry)}` : remainingDays === 0 ? 'Expires today' : formatInventoryDate(item.expiry)
  const isPracticeSample = practice && item.id === PRACTICE_PBS_ID

  return <article className={`li-item-card ${item.archived ? 'li-item-archived' : ''} ${updated ? 'li-item-updated' : ''} ${selected ? 'li-item-selected' : ''}`} aria-label={`${item.name}, ${item.amount} ${item.unit}`} aria-live={updated ? 'polite' : undefined} data-testid="inventory-item-card" data-practice-anchor={isPracticeSample ? 'inventory-practice-item' : undefined}>
    {!practice && <ItemPhoto key={item.photoId} item={item} size="row" onEdit={onEdit} />}
    <button type="button" className="li-stock-row-select" aria-pressed={selected} aria-label={`Select ${item.name}, ${formatQuantity(item.amount)} ${item.unit}`} onClick={() => onSelect(item)}>
      <span className="li-row-item"><span className="li-row-art">{practice && <ItemIllustration item={item} />}</span><span className="li-row-name"><strong>{item.name}</strong><small>{item.lot ? `LOT ${item.lot}` : item.category}{item.supplier ? ` · ${item.supplier}` : ''}</small></span></span>
      <span className="li-row-place"><strong>{item.room}</strong><small>{item.location}</small></span>
      <span className="li-row-stock"><strong className={updated ? 'li-stock-value-updated' : undefined}>{formatQuantity(item.amount)} <small>{item.unit}</small></strong><small>Reorder {formatQuantity(item.reorderPoint)}</small>{updated && <span className="li-stock-feedback" role="status">{practice ? 'Updated' : 'Saved'}</span>}</span>
      <span className={`li-row-expiry ${isExpired(item) ? 'li-expired-text' : ''}`}><strong>{expiryLabel}</strong>{isExpiring(item) && !isExpired(item) && <small>Expiring soon</small>}</span>
      <span className="li-item-status" aria-label="Status">{badges.map(badge => <span key={badge.label} className={`li-badge li-badge-${badge.kind}`}>{badge.label}</span>)}</span>
      <span className="li-row-arrow" aria-hidden="true">›</span>
    </button>
    <div className="li-item-actions">
      {item.archived ? <><button type="button" className="li-small-button" onClick={() => onRestore(item)} disabled={disabled}>Restore</button><button type="button" className="li-small-button" onClick={() => onEdit(item)} disabled={disabled}>Edit</button></> : <>
        <button type="button" className="li-small-button" data-testid="inventory-receive" data-practice-anchor={isPracticeSample ? 'inventory-practice-receive' : undefined} onClick={() => onAdjust(item, 'received')} disabled={disabled}><svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M8 2v8m-3-3 3 3 3-3M3 12.5h10" /></svg>Receive</button>
        <button type="button" className="li-small-button" data-testid="inventory-use" data-practice-anchor={isPracticeSample ? 'inventory-practice-use' : undefined} onClick={() => onAdjust(item, 'used')} disabled={disabled || item.amount <= 0}><svg aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="m5 2 9 9-2 2-9-9 2-2Zm-2 2 4-4m6 14 2-2M3 8l-2 2m7-2-2 2" /></svg>Use</button>
        <button type="button" className="li-menu-button" aria-label={`Edit ${item.name}`} title="Edit item" onClick={() => onEdit(item)} disabled={disabled}>Edit</button>
        <button type="button" className="li-menu-button" aria-label={`Archive ${item.name}`} title="Archive item" onClick={() => onArchive(item)} disabled={disabled}>Archive</button>
      </>}
    </div>
  </article>
}
