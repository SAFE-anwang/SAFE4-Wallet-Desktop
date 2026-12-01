import classifyAccountRecordUsage, {
  AccountRecordUsage,
} from '../renderer/pages/main/wallets/tabs/Locked/queryModeViews/classifyAccountRecordUsage';
import { AccountRecord } from '../renderer/structs/AccountManager';
import { EmptyContract } from '../renderer/constants/SystemContracts';

const classify = (frozen: string, voted: string, ready = true) =>
  classifyAccountRecordUsage(
    {
      recordUseInfo: {
        frozenAddr: frozen,
        votedAddr: voted,
        releaseHeight: 1000000,
        unlockHeight: 1000000,
      },
    } as unknown as AccountRecord,
    new Set(['0xabcd']),
    ready,
  );

test.each([
  ['', '', AccountRecordUsage.Normal],
  [EmptyContract.EMPTY, EmptyContract.EMPTY, AccountRecordUsage.Normal],
  ['', '0xvote', AccountRecordUsage.Voted],
  ['0xABCD', '0xvote', AccountRecordUsage.Supernode],
  ['0xother', '0xvote', AccountRecordUsage.Masternode],
])(
  'classifies %s and %s as %s irrespective of recorded heights',
  (frozen, voted, expected) => {
    expect(classify(frozen, voted)).toBe(expected);
  },
);

test('node membership must be ready while ordinary, voted, and small records need no membership', () => {
  expect(classify('0xnode', '', false)).toBeUndefined();
  expect(classify('', '', false)).toBe(AccountRecordUsage.Normal);
  expect(classify('', '0xvote', false)).toBe(AccountRecordUsage.Voted);
  expect(
    classifyAccountRecordUsage({} as AccountRecord, new Set(), false),
  ).toBe(AccountRecordUsage.Normal);
});
