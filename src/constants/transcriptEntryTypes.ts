/**
 * Transcript entry type persisted for background-task notifications.
 *
 * Writers always emit the current type. The legacy cc-haha type lives in
 * transcripts persisted by earlier builds (and by upstream cc-haha on the
 * same shared `~/.claude` root), so every reader accepts both dialects.
 */
export const PERSISTED_TASK_NOTIFICATION_ENTRY_TYPE = 'orion-task-notification'

export const LEGACY_PERSISTED_TASK_NOTIFICATION_ENTRY_TYPES = [
  'cc-haha-task-notification',
] as const

export function isPersistedTaskNotificationEntryType(type: unknown): boolean {
  if (type === PERSISTED_TASK_NOTIFICATION_ENTRY_TYPE) return true
  return (LEGACY_PERSISTED_TASK_NOTIFICATION_ENTRY_TYPES as readonly unknown[]).includes(type)
}
