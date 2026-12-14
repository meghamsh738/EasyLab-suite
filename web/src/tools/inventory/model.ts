export const STORAGE_KEY = 'easylab.next.lab-inventory.v1'
export const BACKUP_FORMAT = 'easylab-lab-inventory'
export const BACKUP_VERSION = 2
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024
export const MAX_ITEMS = 5_000
export const MAX_EVENTS = 25_000

export type EventAction = 'created' | 'edited' | 'received' | 'used' | 'archived' | 'restored' | 'imported'

export type InventoryItem = {
  photoId?: string
  id: string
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
  amount: number
  reorderPoint: number
  expiry: string
  notes: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export type InventoryEvent = {
  id: string
  itemId: string
  itemName: string
  action: EventAction
  amountAfter: number | null
  details: string
  timestamp: string
}

export type InventoryBookmark = {
  id: string
  name: string
  icon: string
  pinned: boolean
}

export type InventorySnapshot = {
  items: InventoryItem[]
  history: InventoryEvent[]
  categories: InventoryBookmark[]
  rooms: InventoryBookmark[]
}

export const INVENTORY_ICONS = [
  'chemicals', 'supplies', 'surgery-cart', 'freezer', 'room', 'folder', 'shelf', 'clipboard',
] as const

const DEFAULT_CATEGORIES: InventoryBookmark[] = [
  { id: 'category-chemicals', name: 'Chemicals', icon: 'chemicals', pinned: false },
  { id: 'category-consumables', name: 'Consumables', icon: 'supplies', pinned: false },
  { id: 'category-reagent', name: 'Reagent', icon: 'chemicals', pinned: false },
  { id: 'category-antibodies', name: 'Antibodies', icon: 'clipboard', pinned: false },
  { id: 'category-equipment', name: 'Equipment', icon: 'shelf', pinned: false },
  { id: 'category-other', name: 'Other', icon: 'folder', pinned: false },
]

const DEFAULT_ROOMS: InventoryBookmark[] = [
  { id: 'room-lab', name: 'Lab', icon: 'room', pinned: false },
  { id: 'room-surgery', name: 'Surgery room', icon: 'surgery-cart', pinned: false },
  { id: 'room-freezer', name: 'Freezer', icon: 'freezer', pinned: false },
  { id: 'room-storage', name: 'Storage', icon: 'shelf', pinned: false },
]

const ACTIONS: EventAction[] = ['created', 'edited', 'received', 'used', 'archived', 'restored', 'imported']

export function makeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function requiredString(value: unknown, itemIndex: number, key: string, maxLength = 500): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > maxLength) {
    throw new Error(`Item ${itemIndex + 1} is missing a valid ${key}.`)
  }
  return value
}

function optionalString(value: unknown, itemIndex: number, key: string, maxLength = 2_000): string {
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new Error(`Item ${itemIndex + 1} has an invalid ${key}.`)
  }
  return value
}

function validateSdsUrl(value: string, itemIndex: number): void {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error()
  } catch {
    throw new Error(`Item ${itemIndex + 1} has an invalid SDS link.`)
  }
}

function validateItem(value: unknown, index: number, version: number): InventoryItem {
  if (!isRecord(value)) throw new Error(`Item ${index + 1} must be an object.`)
  const name = requiredString(value.name, index, 'name', 120)
  const category = requiredString(value.category, index, 'category', 60)
  const room = version === 1 ? 'Lab' : requiredString(value.room, index, 'room', 120)
  const location = requiredString(value.location, index, 'location', 120)
  const unit = requiredString(value.unit, index, 'unit', 32)
  const id = requiredString(value.id, index, 'ID', 200)
  const createdAt = requiredString(value.createdAt, index, 'creation date', 80)
  const updatedAt = requiredString(value.updatedAt, index, 'update date', 80)
  const lot = optionalString(value.lot, index, 'lot', 120)
  const expiry = optionalString(value.expiry, index, 'expiry date', 10)
  const notes = optionalString(value.notes, index, 'notes', 1_000)
  const catalogNumber = version === 1 ? '' : optionalString(value.catalogNumber, index, 'catalog number', 120)
  const casNumber = version === 1 ? '' : optionalString(value.casNumber, index, 'CAS number', 80)
  const supplier = version === 1 ? '' : optionalString(value.supplier, index, 'supplier', 120)
  const sdsUrl = version === 1 ? '' : optionalString(value.sdsUrl, index, 'SDS link', 2_000)

  if (typeof value.amount !== 'number' || !Number.isFinite(value.amount) || value.amount < 0) {
    throw new Error(`Item ${index + 1} has an invalid amount.`)
  }
  if (typeof value.reorderPoint !== 'number' || !Number.isFinite(value.reorderPoint) || value.reorderPoint < 0) {
    throw new Error(`Item ${index + 1} has an invalid reorder point.`)
  }
  if (typeof value.archived !== 'boolean') throw new Error(`Item ${index + 1} has an invalid archive status.`)
  if (expiry !== '' && !isIsoDate(expiry)) throw new Error(`Item ${index + 1} has an invalid expiry date.`)
  if (!Number.isFinite(Date.parse(createdAt))) throw new Error(`Item ${index + 1} has an invalid creation date.`)
  if (!Number.isFinite(Date.parse(updatedAt))) throw new Error(`Item ${index + 1} has an invalid update date.`)
  validateSdsUrl(sdsUrl, index)
  if (value.photoId !== undefined && (version !== 3 || typeof value.photoId !== 'string' || !/^[a-z0-9-]{12,64}$/i.test(value.photoId))) {
    throw new Error(`Item ${index + 1} has an invalid photo reference.`)
  }

  return {
    id, name, category, room, location, lot, catalogNumber, casNumber, supplier, sdsUrl, unit,
    ...(typeof value.photoId === 'string' ? { photoId: value.photoId } : {}),
    amount: value.amount,
    reorderPoint: value.reorderPoint,
    expiry,
    notes,
    archived: value.archived,
    createdAt,
    updatedAt,
  }
}

function validateEvent(value: unknown, index: number): InventoryEvent {
  if (!isRecord(value)) throw new Error(`Change ${index + 1} must be an object.`)
  if (typeof value.id !== 'string' || typeof value.itemId !== 'string' || typeof value.itemName !== 'string') {
    throw new Error(`Change ${index + 1} has invalid item details.`)
  }
  if (typeof value.action !== 'string' || !ACTIONS.includes(value.action as EventAction)) {
    throw new Error(`Change ${index + 1} has an invalid action.`)
  }
  if (value.amountAfter !== null && (typeof value.amountAfter !== 'number' || !Number.isFinite(value.amountAfter) || value.amountAfter < 0)) {
    throw new Error(`Change ${index + 1} has an invalid resulting amount.`)
  }
  if (typeof value.details !== 'string' || typeof value.timestamp !== 'string' || !Number.isFinite(Date.parse(value.timestamp))) {
    throw new Error(`Change ${index + 1} has invalid notes or date.`)
  }
  return {
    id: value.id,
    itemId: value.itemId,
    itemName: value.itemName,
    action: value.action as EventAction,
    amountAfter: value.amountAfter as number | null,
    details: value.details,
    timestamp: value.timestamp,
  }
}

function validateBookmarks(value: unknown, kind: 'category' | 'room'): InventoryBookmark[] {
  if (!Array.isArray(value) || value.length > 500) throw new Error(`The backup has an invalid ${kind} list.`)
  const ids = new Set<string>()
  const names = new Set<string>()
  return value.map((bookmark, index) => {
    if (!isRecord(bookmark)) throw new Error(`${kind} ${index + 1} must be an object.`)
    const id = requiredString(bookmark.id, index, 'shortcut ID', 200)
    const name = requiredString(bookmark.name, index, `${kind} name`, 120)
    if (typeof bookmark.icon !== 'string' || !INVENTORY_ICONS.includes(bookmark.icon as typeof INVENTORY_ICONS[number])) {
      throw new Error(`${kind} ${index + 1} has an unsupported icon.`)
    }
    if (typeof bookmark.pinned !== 'boolean') throw new Error(`${kind} ${index + 1} has an invalid favorite setting.`)
    const normalizedName = name.trim().toLocaleLowerCase()
    if (ids.has(id) || names.has(normalizedName)) throw new Error(`The backup contains duplicate ${kind} shortcuts.`)
    ids.add(id)
    names.add(normalizedName)
    return { id, name: name.trim(), icon: bookmark.icon, pinned: bookmark.pinned }
  })
}

function slug(value: string): string {
  return value.normalize('NFKD').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom'
}

function addMissingItemGroups(bookmarks: InventoryBookmark[], names: string[], kind: 'category' | 'room'): InventoryBookmark[] {
  const result = [...bookmarks]
  const known = new Set(result.map(bookmark => bookmark.name.trim().toLocaleLowerCase()))
  const usedIds = new Set(result.map(bookmark => bookmark.id))
  for (const rawName of names) {
    const name = rawName.trim()
    const normalized = name.toLocaleLowerCase()
    if (!name || known.has(normalized)) continue
    let id = `${kind}-${slug(name)}`
    let suffix = 2
    while (usedIds.has(id)) id = `${kind}-${slug(name)}-${suffix++}`
    const icon = kind === 'room' ? 'room' : 'folder'
    result.push({ id, name, icon, pinned: false })
    usedIds.add(id)
    known.add(normalized)
  }
  return result
}

export function createDefaultSnapshot(items: InventoryItem[] = [], history: InventoryEvent[] = []): InventorySnapshot {
  const categories = addMissingItemGroups([...DEFAULT_CATEGORIES], items.map(item => item.category), 'category')
  const rooms = addMissingItemGroups([...DEFAULT_ROOMS], items.map(item => item.room), 'room')
  return { items, history, categories, rooms }
}

export function parseSnapshot(value: unknown): InventorySnapshot {
  if (!isRecord(value) || value.format !== BACKUP_FORMAT || (value.version !== 1 && value.version !== BACKUP_VERSION && value.version !== 3)) {
    throw new Error('This file is not a supported Lab Inventory backup.')
  }
  const version = value.version
  if (!Array.isArray(value.items) || value.items.length > MAX_ITEMS) {
    throw new Error(`The backup must contain no more than ${MAX_ITEMS.toLocaleString()} items.`)
  }
  const history = value.history === undefined ? [] : value.history
  if (!Array.isArray(history) || history.length > MAX_EVENTS) {
    throw new Error(`The backup must contain no more than ${MAX_EVENTS.toLocaleString()} changes.`)
  }
  const items = value.items.map((item, index) => validateItem(item, index, version))
  const itemIds = new Set<string>()
  for (const item of items) {
    if (itemIds.has(item.id)) throw new Error(`The backup contains duplicate item IDs (${item.name}).`)
    itemIds.add(item.id)
  }
  const events = history.map(validateEvent)
  if (version === 1) return createDefaultSnapshot(items, events)

  const categories = validateBookmarks(value.categories, 'category')
  const rooms = validateBookmarks(value.rooms, 'room')
  return {
    items,
    history: events,
    categories: addMissingItemGroups(categories, items.map(item => item.category), 'category'),
    rooms: addMissingItemGroups(rooms, items.map(item => item.room), 'room'),
  }
}

// Keep photo-free stock compatible with existing version 2 backups.
export function snapshotVersion(snapshot: InventorySnapshot) {
  return snapshot.items.some(item => item.photoId) ? 3 : BACKUP_VERSION
}

export function serializeSnapshot(snapshot: InventorySnapshot): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: snapshotVersion(snapshot), ...snapshot })
}

export function makeEvent(
  item: Pick<InventoryItem, 'id' | 'name'>,
  action: EventAction,
  amountAfter: number | null,
  details: string,
  timestamp = new Date().toISOString(),
): InventoryEvent {
  return { id: makeId(), itemId: item.id, itemName: item.name, action, amountAfter, details, timestamp }
}

export function itemKey(item: Pick<InventoryItem, 'name' | 'lot' | 'room' | 'location'>): string {
  return [item.name, item.lot, item.room, item.location].map(value => value.trim().toLocaleLowerCase()).join('\u0000')
}
