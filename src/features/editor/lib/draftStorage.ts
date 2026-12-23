export interface StoredDraft<T = unknown> {
  key: string
  savedAt: number
  value: T
}

const DATABASE_NAME = 'gest-pedagogical-drafts'
const DATABASE_VERSION = 1
const STORE_NAME = 'documents'
let databasePromise: Promise<IDBDatabase> | undefined

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Impossible d’ouvrir le stockage local.'))
    request.onblocked = () => reject(new Error('Le stockage local est occupé par un autre onglet.'))
  })
  return databasePromise
}

export async function saveDraft<T>(key: string, value: T): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put({ key, value, savedAt: Date.now() } satisfies StoredDraft<T>)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('La sauvegarde locale a échoué.'))
    transaction.onabort = () => reject(transaction.error || new Error('La sauvegarde locale a été interrompue.'))
  })
}

export async function readDraft<T>(key: string): Promise<StoredDraft<T> | null> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key)
    request.onsuccess = () => resolve((request.result as StoredDraft<T> | undefined) || null)
    request.onerror = () => reject(request.error || new Error('Impossible de lire le brouillon local.'))
  })
}

export async function removeDraft(key: string): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).delete(key)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error || new Error('Impossible de nettoyer le brouillon local.'))
    transaction.onabort = () => reject(transaction.error || new Error('Le nettoyage du brouillon a été interrompu.'))
  })
}


export async function hasDraft(key: string): Promise<boolean> {
  return (await readDraft(key)) !== null
}
