import { loadImageBlob, validateAnnotations } from './project'
import { MAX_IMAGE_FILE_BYTES, type GelAnnotation, type GelImageCredit, type GelProject, type GelSourceImage } from './types'

const DATABASE_NAME = 'easylab.gel-labeler.local-drafts'
const DATABASE_VERSION = 1
const STORE_NAME = 'drafts'
const CURRENT_DRAFT_ID = 'current'

type StoredGelDraft = {
  id: typeof CURRENT_DRAFT_ID
  savedAt: number
  source: {
    fileName: string
    mimeType: string
    width: number
    height: number
    blob: Blob
    credit?: GelImageCredit
  }
  annotations: unknown
}

function openDraftDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('This browser does not support local Gel Labeler drafts.'))
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('The local draft store could not be opened.'))
    request.onblocked = () => reject(new Error('The local draft store is busy in another EasyLab window.'))
  })
}

function finishTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('The local draft could not be saved.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('The local draft save was canceled.'))
  })
}

export async function saveGelDraft(source: GelSourceImage, annotations: GelAnnotation[]): Promise<void> {
  if (source.blob.size > MAX_IMAGE_FILE_BYTES) throw new Error('This image is too large for a local draft. Download an editable project instead.')
  const checkedAnnotations = validateAnnotations(annotations)
  const database = await openDraftDatabase()
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const stored: StoredGelDraft = {
      id: CURRENT_DRAFT_ID,
      savedAt: Date.now(),
      source: {
        fileName: source.fileName,
        mimeType: source.mimeType,
        width: source.width,
        height: source.height,
        blob: source.blob,
        ...(source.credit ? { credit: source.credit } : {}),
      },
      annotations: checkedAnnotations,
    }
    transaction.objectStore(STORE_NAME).put(stored)
    await finishTransaction(transaction)
  } finally {
    database.close()
  }
}
export async function readGelDraft(): Promise<{ project: GelProject; savedAt: number } | null> {
  const database = await openDraftDatabase()
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const stored = await new Promise<StoredGelDraft | undefined>((resolve, reject) => {
      const request = transaction.objectStore(STORE_NAME).get(CURRENT_DRAFT_ID)
      request.onsuccess = () => resolve(request.result as StoredGelDraft | undefined)
      request.onerror = () => reject(request.error ?? new Error('The saved Gel Labeler draft could not be read.'))
    })
    if (!stored) return null
    if (!Number.isFinite(stored.savedAt) || !stored.source || !(stored.source.blob instanceof Blob)) {
      throw new Error('The saved Gel Labeler draft is incomplete. Open an editable project file instead.')
    }
    const source = await loadImageBlob(stored.source.blob, stored.source.fileName, stored.source.mimeType, stored.source.credit)
    try {
      if (source.width !== stored.source.width || source.height !== stored.source.height) {
        throw new Error('The saved Gel Labeler draft image dimensions do not match.')
      }
      return { project: { source, annotations: validateAnnotations(stored.annotations) }, savedAt: stored.savedAt }
    } catch (error) {
      URL.revokeObjectURL(source.url)
      throw error
    }
  } finally {
    database.close()
  }
}

export async function inspectGelDraft(): Promise<{ savedAt: number; fileName: string; labelCount: number } | null> {
  const database = await openDraftDatabase()
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const stored = await new Promise<StoredGelDraft | undefined>((resolve, reject) => {
      const request = transaction.objectStore(STORE_NAME).get(CURRENT_DRAFT_ID)
      request.onsuccess = () => resolve(request.result as StoredGelDraft | undefined)
      request.onerror = () => reject(request.error ?? new Error('The saved Gel Labeler draft could not be read.'))
    })
    if (!stored) return null
    if (!Number.isFinite(stored.savedAt) || typeof stored.source?.fileName !== 'string' || !Array.isArray(stored.annotations)) {
      throw new Error('The saved Gel Labeler draft is incomplete. Open an editable project file instead.')
    }
    return { savedAt: stored.savedAt, fileName: stored.source.fileName, labelCount: stored.annotations.length }
  } finally {
    database.close()
  }
}

export async function clearGelDraft(): Promise<void> {
  const database = await openDraftDatabase()
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).delete(CURRENT_DRAFT_ID)
    await finishTransaction(transaction)
  } finally {
    database.close()
  }
}
