import { BACKUP_FORMAT, MAX_BACKUP_BYTES, makeId, parseSnapshot, snapshotVersion, type InventorySnapshot } from './model'

// Only the immutable key travels with stock edits. Keep the two image sizes
// outside localStorage so a few phone pictures cannot fill its small quota.
export type StockPhoto = { id: string; image: Blob; thumbnail: Blob }
const STORE = 'photos'
export const MAX_PHOTO_BACKUP_BYTES = 192 * 1024 * 1024
const MAX_BYTES = 20 * 1024 * 1024
const MAX_STORED = 384 * 1024
const WEBP = 'data:image/webp;base64,'

let connection: Promise<IDBDatabase> | undefined
function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('easylab.inventory.photos', 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); connection = undefined }
        db.onclose = () => { connection = undefined }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch(error => { connection = undefined; throw error })
  }
  return connection
}

export async function readPhoto(id: string): Promise<StockPhoto> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const query = db.transaction(STORE).objectStore(STORE).get(id)
    query.onsuccess = () => query.result ? resolve(query.result) : reject(new Error('Photo unavailable on this device.'))
    query.onerror = () => reject(query.error)
  })
}

async function changePhotos(add: StockPhoto[], remove: string[]) {
  if (!add.length && !remove.length) return
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    const photos = tx.objectStore(STORE)
    for (const photo of add) photos.add(photo)
    for (const id of remove) photos.delete(id)
  })
}

// Run under the existing stock write lock. Commit new keys first, re-check
// the stock revision inside write(), then retire replaced photos. A failed
// write must leave the last committed photo intact and the draft retryable.
export async function saveWithPhotos(previous: InventorySnapshot, next: InventorySnapshot, added: StockPhoto[], write: () => string) {
  const keys = new Set(next.items.map(item => item.photoId))
  const fresh = added.filter(photo => keys.has(photo.id))
  const retired = previous.items.flatMap(item => item.photoId && !keys.has(item.photoId) ? [item.photoId] : [])
  if (fresh.length) await changePhotos(fresh, [])
  let serialized: string
  try {
    serialized = write()
  } catch (error) {
    if (fresh.length) await changePhotos([], fresh.map(photo => photo.id)).catch(() => undefined)
    throw error
  }
  // Old blobs cannot undo a successful stock write if local cleanup fails.
  if (retired.length) await changePhotos([], retired).catch(() => undefined)
  return serialized
}

async function render(bitmap: ImageBitmap, edge: number, quality: number) {
  const ratio = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  const context = canvas.getContext('2d')
  if (!context) throw Error('Could not prepare this picture.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.type === 'image/webp') resolve(blob)
    else reject(Error('Could not prepare this picture. Try another image.'))
  }, 'image/webp', quality))
}

async function preparePhoto(file: Blob, restoring = false): Promise<StockPhoto> {
  if (file.size > MAX_BYTES) throw Error('Choose a photo up to 20 MB.')
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const sig = String.fromCharCode(...header)
  const webp = sig.startsWith('RIFF') && sig.slice(8) === 'WEBP'
  const raster = sig.startsWith('\x89PNG\r\n\x1a\n') || sig.startsWith('\xff\xd8\xff') || webp
  if (!raster || (restoring && !webp)) throw Error('Choose a JPEG, PNG or WebP image.')
  const bitmap = await createImageBitmap(file).catch(() => { throw Error('Could not read this photo. Try another image.') })
  try {
    if (bitmap.width * bitmap.height > 64_000_000) throw Error('Choose a smaller photo, up to 64 megapixels.')
    if (restoring && Math.max(bitmap.width, bitmap.height) > 1440) throw Error('Invalid inventory picture dimensions.')
    // Re-encoding a new upload strips incidental file metadata, including GPS.
    let image = restoring ? file : await render(bitmap, 1440, .84)
    if (image.size > MAX_STORED) image = await render(bitmap, 1024, .76)
    if (image.size > MAX_STORED) image = await render(bitmap, 768, .7)
    if (image.size > MAX_STORED) throw Error('Choose a smaller or less detailed photo.')
    return { id: makeId(), image, thumbnail: await render(bitmap, 144, .8) }
  } finally { bitmap.close() }
}

export const photoFromFile = (file: File) => preparePhoto(file)

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function portableBackup(snapshot: InventorySnapshot): Promise<string> {
  const data = { format: BACKUP_FORMAT, version: snapshotVersion(snapshot), exportedAt: new Date().toISOString(), ...snapshot }
  if (data.version === 2) return JSON.stringify(data, null, 2)
  const photos: Record<string, string> = {}
  let bytes = 0
  for (const item of data.items) {
    if (!item.photoId || photos[item.photoId]) continue
    const photo = await readPhoto(item.photoId).catch(() => {
      throw Error('Backup stopped. Replace or remove the missing photo for ' + item.name + ' and try again.')
    })
    const encoded = await dataUrl(photo.image)
    bytes += encoded.length
    if (bytes > MAX_PHOTO_BACKUP_BYTES) throw Error('The photo backup exceeds 192 MB. Reduce the size of the photos before exporting.')
    photos[item.photoId] = encoded
  }
  const output = JSON.stringify({ ...data, photos })
  if (new Blob([output]).size > MAX_PHOTO_BACKUP_BYTES) throw Error('The photo backup exceeds 192 MB.')
  return output
}

export async function parseBackup(file: File) {
  if (file.size > MAX_PHOTO_BACKUP_BYTES) throw Error('Choose a backup under 192 MB.')
  const data = JSON.parse(await file.text())
  const snapshot = parseSnapshot(data)
  if (file.size > MAX_BACKUP_BYTES && data.version !== 3) throw Error('Choose a stock backup up to 20 MB.')
  const photos: StockPhoto[] = []
  for (const item of snapshot.items) {
    if (!item.photoId) continue
    const encoded = data.photos?.[item.photoId]
    if (typeof encoded !== 'string' || !encoded.startsWith(WEBP) || encoded.length > MAX_STORED * 4 / 3 + WEBP.length) {
      throw Error('Missing or invalid photo for ' + item.name + '. Choose a complete inventory backup.')
    }
    try {
      const bytes = Uint8Array.from(atob(encoded.slice(WEBP.length)), char => char.charCodeAt(0))
      const photo = await preparePhoto(new Blob([bytes], { type: 'image/webp' }), true)
      // Imported IDs never grant access to photos already on this device.
      item.photoId = photo.id
      photos.push(photo)
    } catch { throw Error('Could not read the backup photo for ' + item.name + '.') }
  }
  return { snapshot, photos }
}
