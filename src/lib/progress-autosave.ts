export type ProgressSnapshot = { id: string | null; updatedAt: string | null; note: string };
export type ProgressSaveInput = {
  patientId: string;
  problemId: string;
  requestId: string;
  expectedId: string | null;
  expectedUpdatedAt: string | null;
  note: string;
};
export type ProgressSaveResult =
  | { ok: true; snapshot: ProgressSnapshot }
  | { ok: false; conflict?: boolean; retryable?: boolean; message: string };

// Postgres timestamptz can carry six fractional digits. Date.parse alone
// rounds both versions within the same millisecond to the same number.
function progressVersion(timestamp: string | null): bigint | null {
  const parts = timestamp?.match(/^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}(?::?\d{2})?)$/i);
  if (!parts) return null;
  const [, seconds, fraction = "", rawZone] = parts;
  const zone = /^[+-]\d{2}$/.test(rawZone) ? rawZone + ":00" : rawZone;
  const milliseconds = Date.parse(seconds.replace(" ", "T") + zone.toUpperCase());
  return Number.isFinite(milliseconds)
    ? BigInt(milliseconds) * BigInt(1000) + BigInt(fraction.padEnd(6, "0"))
    : null;
}

// A save acknowledgement can be newer than a delayed route refresh. Once
// versioned, the current note must never regress to an older or absent row.
// Clearing text still writes a dated row; missing is not a deletion signal.
export function isNewerProgressSnapshot(incoming: ProgressSnapshot, base: ProgressSnapshot): boolean {
  if (!incoming.id) return false;
  const proposed = progressVersion(incoming.updatedAt);
  if (proposed === null) return false;
  if (!base.id) return true;
  const current = progressVersion(base.updatedAt);
  return current !== null && proposed > current;
}

export function canEditProgressNote(profile: { role: string; residentWardIds: string[] }, wardId: string | null) {
  if (!wardId) return false;
  return profile.role === "admin" || (profile.role === "resident" && profile.residentWardIds.includes(wardId));
}
