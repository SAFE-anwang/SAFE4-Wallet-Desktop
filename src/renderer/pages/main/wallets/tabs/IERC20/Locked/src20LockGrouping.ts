import { SRC20LockRecord } from '../../../../../../structs/SRC20Locked';

export const SECONDS_PER_BLOCK = 30;
export const BEYOND_YEARS = 3;
export const UNLOCKED_GROUP_KEY = 'unlocked';
export const BEYOND_GROUP_KEY = 'beyond';
export const SRC20_GROUP_PAGE_SIZE = 16;

export type SRC20LockGroupKind = 'unlocked' | 'month' | 'beyond';

export interface SRC20LockGroup {
  key: string;
  title?: string;
  kind: SRC20LockGroupKind;
  records: SRC20LockRecord[];
}

const unlockTimestampMs = (
  record: SRC20LockRecord,
  blockNumber: number,
  timestamp: number,
) =>
  (record.unlockHeight - blockNumber) * SECONDS_PER_BLOCK * 1000 +
  timestamp * 1000;

const monthKey = (timestampMs: number) => {
  const date = new Date(timestampMs);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

const threeYearsLater = (timestamp: number) => {
  const cutoff = new Date(timestamp * 1000);
  cutoff.setFullYear(cutoff.getFullYear() + BEYOND_YEARS);
  return cutoff.getTime();
};

export function groupSRC20LockRecords(
  records: SRC20LockRecord[],
  blockNumber: number,
  timestamp: number,
): SRC20LockGroup[] {
  const unlocked: SRC20LockRecord[] = [];
  const months = new Map<string, SRC20LockRecord[]>();
  const beyond: SRC20LockRecord[] = [];
  const cutoffMs = threeYearsLater(timestamp);

  [...records]
    .sort((left, right) => {
      const distance = left.unlockHeight - right.unlockHeight;
      return distance !== 0 ? distance : right.id - left.id;
    })
    .forEach((record) => {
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
      if (bucket) {
        bucket.push(record);
      } else {
        months.set(key, [record]);
      }
    });

  unlocked.sort((left, right) => right.id - left.id);
  const groups: SRC20LockGroup[] = [];
  if (unlocked.length > 0) {
    groups.push({
      key: UNLOCKED_GROUP_KEY,
      kind: 'unlocked',
      records: unlocked,
    });
  }
  groups.push(
    ...[...months.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, groupRecords]) => ({
        key,
        title: key,
        kind: 'month' as const,
        records: groupRecords,
      })),
  );
  if (beyond.length > 0) {
    groups.push({
      key: BEYOND_GROUP_KEY,
      kind: 'beyond',
      records: beyond,
    });
  }
  return groups;
}
