import { createContext, useCallback, useContext } from 'react'
import { en, zh } from './catalog'
const errorCodes: Record<string, string> = {
  CONSTRAINT:
    'This record is referenced or violates a data constraint. Unlink related records and check the fields.',
  CONFLICT: 'This record has changed. Refresh and try again.',
  VALIDATION:
    'Invalid field or URL. Check required fields, lengths and allowed values; URLs must not contain credentials, queries or fragments.',
  BUSY: 'The database is busy. Try again shortly.',
  CORRUPT: 'The database is damaged. Originals are preserved; restore a verified backup.',
  DATA_LOCK: 'Another NEXUS instance is using this database. Close it first.',
  DATA_PATH: 'Cannot access the app data directory.',
  DATA_INVALID: 'Stored data failed validation.',
  DATABASE: 'Database operation failed. Check disk space and permissions.',
  DISK_FULL: 'Disk space is insufficient. The transaction did not complete.',
  DATABASE_MISSING: 'Database is missing but backups exist. Choose a backup to restore.',
  INTEGRITY: 'Database integrity or foreign key checks failed.',
  SCHEMA_VERSION: 'This database comes from a newer app. Downgrading is not allowed.',
  SCHEMA_UNKNOWN: 'Unknown database structure. It was not overwritten.',
  SCHEMA_CHANGED: 'Database structure differs from migration history.',
  MIGRATION_CHECKSUM: 'Migration checksums do not match. Access stopped.',
  RECOVERY_PENDING:
    'A previous restore was interrupted. Choose a verified backup in the recovery panel.',
  RECOVERY_REQUIRED:
    'Data access stopped after a restore failure. Restart and use the recovery panel.',
  RESTORE_ROLLBACK:
    'Restore and rollback failed. Protection backups are retained; do not overwrite the database.',
  RECOVERY_ROLLBACK: 'Recovery rollback failed. Original files are preserved.',
  BACKUP_INVALID: 'Invalid backup. No data was replaced.',
  BACKUP_IO: 'Backup failed. Check permissions and free disk space.',
  BACKUP_PATH: 'The backup path is not allowed.',
  BACKUP_MISSING: 'The selected backup is missing.',
  BACKUP_TIMEOUT: 'Backup timed out and was not completed.',
  BACKUP_STEP: 'SQLite backup operation failed.',
  CONFIRMATION_REQUIRED: 'Type RESTORE to confirm.',
  IMPORT_BACKUP: 'Legacy import protection failed; original data is preserved.',
  IMPORT: 'Legacy import failed; original data is preserved.',
  MODEL_RECORD_FAILED:
    'The call ended but its record could not be saved. Check before retrying to avoid duplicate charges.',
}
export type Locale = 'zh-CN' | 'en-US'
export const LanguageContext = createContext<Locale>('zh-CN')
export function translate(text: string, locale: Locale, values: readonly unknown[] = []): string {
  if (locale === 'en-US' && !en[text]) {
    const code = text.match(/^([A-Z_]+):/)
    if (code && errorCodes[code[1]]) return `${code[1]}: ${errorCodes[code[1]]}`
    const status = text.match(/^模型服务返回 HTTP (\d{3})。/)
    if (status)
      return translate('模型服务返回 HTTP {0}。请检查权限、模型标识和服务配额。', locale, [
        status[1],
      ])
  }
  const copy = locale === 'zh-CN' ? (zh[text] ?? text) : (en[text] ?? text)
  return copy.replace(/\{(\d+)\}/g, (placeholder, index: string) =>
    Number(index) < values.length ? String(values[Number(index)] ?? '') : placeholder,
  )
}
export function useI18n() {
  const locale = useContext(LanguageContext)
  return useCallback(
    (text: string, values?: readonly unknown[]) => translate(text, locale, values),
    [locale],
  )
}
export function useLocale() {
  return useContext(LanguageContext)
}
