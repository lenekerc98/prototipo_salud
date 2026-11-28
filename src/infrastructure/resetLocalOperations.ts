import { createSeedDatabase } from '@/domain/seedData'
import type { AppDatabase } from '@/domain/types'

export const DB_STORAGE_KEY = 'salud123.db.v3'
export const SESSION_STORAGE_KEY = 'salud123.session.v1'
export const BOOT_ID_KEY = 'salud123.dev_boot_id'
export const AUTO_RESET_PREF_KEY = 'salud123.auto_reset_on_boot'

export function getAutoResetOnBoot(storage: Storage = localStorage): boolean {
  const raw = storage.getItem(AUTO_RESET_PREF_KEY)
  // Por defecto desactivado para conservar empresas, nóminas y pruebas entre reinicios y commits.
  return raw === null ? false : raw === 'true'
}

export function setAutoResetOnBoot(enabled: boolean, storage: Storage = localStorage): void {
  storage.setItem(AUTO_RESET_PREF_KEY, String(enabled))
}

export function syncBootReset(storage: Storage = localStorage): {
  wasReset: boolean
  bootId: string
} {
  const bootId = typeof __SERVER_BOOT_ID__ !== 'undefined' ? __SERVER_BOOT_ID__ : 'prod'
  if (!import.meta.env.DEV) {
    return { wasReset: false, bootId }
  }

  const lastBootId = storage.getItem(BOOT_ID_KEY)
  const shouldAutoReset = getAutoResetOnBoot(storage)

  if (shouldAutoReset && lastBootId !== bootId) {
    storage.removeItem(DB_STORAGE_KEY)
    storage.removeItem(SESSION_STORAGE_KEY)
    storage.setItem(BOOT_ID_KEY, bootId)
    return { wasReset: true, bootId }
  }

  if (!lastBootId) {
    storage.setItem(BOOT_ID_KEY, bootId)
  }

  return { wasReset: false, bootId }
}

export function loadDatabase(storage: Storage = localStorage): AppDatabase {
  try {
    const raw = storage.getItem(DB_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppDatabase
      if (parsed && Array.isArray(parsed.companies) && Array.isArray(parsed.users)) {
        return parsed
      }
    }
  } catch {
    // Fallback to clean seed database
  }
  const seed = createSeedDatabase()
  saveDatabase(seed, storage)
  return seed
}

export function saveDatabase(db: AppDatabase, storage: Storage = localStorage): void {
  try {
    storage.setItem(DB_STORAGE_KEY, JSON.stringify(db))
  } catch {
    // Ignore quota errors in prototype mode
  }
}

export function resetDatabaseToSeed(storage: Storage = localStorage): AppDatabase {
  const seed = createSeedDatabase()
  saveDatabase(seed, storage)
  return seed
}

export function clearOperationalRecords(
  current: AppDatabase,
  storage: Storage = localStorage,
): AppDatabase {
  const cleaned: AppDatabase = {
    ...current,
    collaborators: [],
    examOrders: [],
    evaluations: [],
    certificates: [],
    auditLogs: [
      {
        id: `aud-clean-${Date.now()}`,
        timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
        userName: 'Sistema',
        userRole: 'Operaciones',
        module: 'SISTEMA',
        action: 'LIMPIEZA_OPERATIVA',
        detail:
          'Se eliminaron nóminas, órdenes, fichas FEMO y certificados de prueba. Empresas, usuarios y catálogos conservados.',
        severity: 'WARN',
      },
    ],
  }
  saveDatabase(cleaned, storage)
  return cleaned
}
