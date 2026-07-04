const PII_KEYS = new Set(["email", "name", "phone"]);

export interface PiiGuardResult {
  sanitized: Record<string, unknown>;
  droppedKeys: string[];
}

/**
 * `setUser` guard (CLAUDE.md §4): pseudonymous ids only. Keys named email/name/phone
 * are dropped unless the caller explicitly passes `allowPII: true`. The `allowPII`
 * marker itself is never persisted — it's a directive, not user data.
 */
export function guardUserPII(user: Record<string, unknown>): PiiGuardResult {
  const allowPII = user.allowPII === true;
  const sanitized: Record<string, unknown> = {};
  const droppedKeys: string[] = [];

  for (const [key, value] of Object.entries(user)) {
    if (key === "allowPII") continue;
    if (!allowPII && PII_KEYS.has(key.toLowerCase())) {
      droppedKeys.push(key);
      continue;
    }
    sanitized[key] = value;
  }

  return { sanitized, droppedKeys };
}
