import { AccountRecord } from '../renderer/structs/AccountManager';
import {
  groupRecordsByUnlock,
  monthKey,
  sortByUnlock,
  unlockTimestampMs,
} from '../renderer/utils/LockTimeline';

const record = (id: number, unlockHeight?: number) =>
  ({ id, unlockHeight }) as AccountRecord;

describe('sortByUnlock', () => {
  test('orders by unlock height and breaks ties with the larger id first', () => {
    const sorted = sortByUnlock([
      record(3, 300),
      record(1, 100),
      record(2, 300),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([1, 3, 2]);
  });

  test('keeps records without a usable height at the end', () => {
    const sorted = sortByUnlock([
      record(1, Number.NaN),
      record(2, 500),
      record(3, undefined),
      record(4, 100),
    ]);
    expect(sorted.map((item) => item.id)).toEqual([4, 2, 3, 1]);
  });
});

describe('unlockTimestampMs', () => {
  test('adds the remaining blocks on top of the chain timestamp', () => {
    expect(unlockTimestampMs(record(1, 110), 100, 1000)).toBe(
      10 * 30 * 1000 + 1000 * 1000,
    );
  });
});

describe('monthKey', () => {
  test('pads the month to two digits', () => {
    expect(monthKey(Date.UTC(2026, 0, 15))).toBe('2026-01');
    expect(monthKey(Date.UTC(2026, 10, 1))).toBe('2026-11');
  });
});

describe('groupRecordsByUnlock', () => {
  test('puts unlocked records first and month groups in calendar order', () => {
    const groups = groupRecordsByUnlock(
      [record(1, 2_000), record(2, 90_000), record(3, 50), record(4, 3_000)],
      100,
      0,
    );
    expect(groups.map((group) => group.key)).toEqual([
      'unlocked',
      '1970-01',
      '1970-02',
    ]);
    expect(groups[0].records.map((item) => item.id)).toEqual([3]);
    expect(groups[1].records.map((item) => item.id)).toEqual([1, 4]);
    expect(groups[2].records.map((item) => item.id)).toEqual([2]);
  });

  test('crosses year boundaries while keeping the chronological order', () => {
    const groups = groupRecordsByUnlock(
      [record(1, 1_100_000), record(2, 100_000)],
      0,
      0,
    );
    expect(groups.map((group) => group.key)).toEqual(['1970-02', '1971-01']);
  });

  test('groups unknown heights with the current month next to the unlocked node', () => {
    const groups = groupRecordsByUnlock([record(1), record(2, 50)], 100, 0);
    expect(groups.map((group) => group.key)).toEqual(['unlocked', '1970-01']);
    expect(groups[0].records.map((item) => item.id)).toEqual([2]);
    expect(groups[1].unlocked).toBe(false);
    expect(groups[1].records.map((item) => item.id)).toEqual([1]);
  });

  test('orders unlocked records by id only, ignoring the unlock height', () => {
    const groups = groupRecordsByUnlock(
      [record(1, 90), record(2, 10), record(3, 50)],
      100,
      0,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('unlocked');
    expect(groups[0].records.map((item) => item.id)).toEqual([3, 2, 1]);
  });

  test('drops the reward record with id 0', () => {
    const groups = groupRecordsByUnlock(
      [record(0, 50), record(1, 2_000)],
      100,
      0,
    );
    expect(groups.map((group) => group.key)).toEqual(['1970-01']);
    expect(groups[0].records.map((item) => item.id)).toEqual([1]);
  });

  test('keeps locks beyond three years in a trailing group', () => {
    const groups = groupRecordsByUnlock(
      [record(1, 4_000_000), record(2, 1_000_000)],
      0,
      0,
    );
    expect(groups.map((group) => group.key)).toEqual(['1970-12', 'beyond']);
    expect(groups[1].title).toBe('三年以后');
    expect(groups[1].beyond).toBe(true);
    expect(groups[1].records.map((item) => item.id)).toEqual([1]);
  });

  test('returns an empty list for no records', () => {
    expect(groupRecordsByUnlock([], 100, 0)).toEqual([]);
  });
});
