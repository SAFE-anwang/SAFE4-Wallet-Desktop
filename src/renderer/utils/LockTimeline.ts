import { AccountRecord } from '../structs/AccountManager';

// The chain advances roughly one block every 30 seconds. The value is only
// used to bucket records into calendar months for display; ordering always
// relies on the exact unlock height.
export const SECONDS_PER_BLOCK = 30;

// Records unlocking later than this many years out share a single group.
export const BEYOND_YEARS = 3;

export const UNLOCKED_GROUP_KEY = 'unlocked';
export const UNLOCKED_GROUP_TITLE = '已解锁';
export const BEYOND_GROUP_KEY = 'beyond';
export const BEYOND_GROUP_TITLE = '三年以后';

// The reward record (id 0) never belongs to the lock list.
export const isLockRecord = (record: AccountRecord) => record.id !== 0;

export interface UnlockGroup {
  key: string;
  title: string;
  unlocked: boolean;
  beyond: boolean;
  records: AccountRecord[];
}

const hasUnlockHeight = (record: AccountRecord) =>
  Number.isFinite(record.unlockHeight);

const unlockHeightOf = (record: AccountRecord) =>
  hasUnlockHeight(record) ? record.unlockHeight : Number.MAX_SAFE_INTEGER;

export function sortByUnlock(records: AccountRecord[]): AccountRecord[] {
  return [...records].sort((a, b) => {
    const distance = unlockHeightOf(a) - unlockHeightOf(b);
    // Same unlock height: the newest record (largest id) comes first.
    return distance !== 0 ? distance : b.id - a.id;
  });
}

export function unlockTimestampMs(
  record: AccountRecord,
  blockNumber: number,
  timestamp: number,
): number {
  return (
    (unlockHeightOf(record) - blockNumber) * SECONDS_PER_BLOCK * 1000 +
    timestamp * 1000
  );
}

export function monthKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function threeYearsLater(timestamp: number): number {
  const cutoff = new Date(timestamp * 1000);
  cutoff.setFullYear(cutoff.getFullYear() + BEYOND_YEARS);
  return cutoff.getTime();
}

export function groupRecordsByUnlock(
  records: AccountRecord[],
  blockNumber: number,
  timestamp: number,
): UnlockGroup[] {
  const unlocked: AccountRecord[] = [];
  const months = new Map<string, AccountRecord[]>();
  const beyond: AccountRecord[] = [];
  const cutoffMs = threeYearsLater(timestamp);
  sortByUnlock(records)
    .filter(isLockRecord)
    .forEach((record) => {
      if (!hasUnlockHeight(record)) {
        // Unknown unlock height cannot be placed in a month; it groups with the
        // current time so it never precedes the unlocked records.
        const key = monthKey(timestamp * 1000);
        const bucket = months.get(key);
        if (bucket) bucket.push(record);
        else months.set(key, [record]);
        return;
      }
      if (record.unlockHeight <= blockNumber) {
        unlocked.push(record);
        return;
      }
      if (unlockTimestampMs(record, blockNumber, timestamp) > cutoffMs) {
        beyond.push(record);
        return;
      }
      const key = monthKey(unlockTimestampMs(record, blockNumber, timestamp));
      const bucket = months.get(key);
      if (bucket) bucket.push(record);
      else months.set(key, [record]);
    });
  // Unlocked records are already withdrawable, so their unlock height carries
  // no ordering value: the newest record (largest id) comes first.
  unlocked.sort((a, b) => b.id - a.id);
  const groups: UnlockGroup[] = [];
  if (unlocked.length > 0) {
    groups.push({
      key: UNLOCKED_GROUP_KEY,
      title: UNLOCKED_GROUP_TITLE,
      unlocked: true,
      beyond: false,
      records: unlocked,
    });
  }
  groups.push(
    ...[...months.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, groupRecords]) => ({
        key,
        title: key,
        unlocked: false,
        beyond: false,
        records: groupRecords,
      })),
  );
  if (beyond.length > 0) {
    groups.push({
      key: BEYOND_GROUP_KEY,
      title: BEYOND_GROUP_TITLE,
      unlocked: false,
      beyond: true,
      records: beyond,
    });
  }
  return groups;
}
