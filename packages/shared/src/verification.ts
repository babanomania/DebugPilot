/**
 * Product defaults for the fix-verification loop (CLAUDE.md §6): fix_pending
 * -> verified_fixed once >= N sessions on appVersion >= fixVersion have been
 * observed over >= H hours with zero recurrences. Both apps/agent's env-var
 * fallback (the cron's actual decision) and apps/studio's progress display
 * read these same numbers, so the UI can't silently show different targets
 * than what the cron is really enforcing.
 */
export const DEFAULT_VERIFICATION_MIN_SESSIONS = 50;
export const DEFAULT_VERIFICATION_MIN_HOURS = 72;
