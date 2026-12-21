import {
  canRemoveMember,
  isNodeCreator,
} from '../renderer/pages/components/Members';

jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/addLockDays/SafeAddLockDaysModal',
  () => ({
    __esModule: true,
    default: () => null,
  }),
);
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: () => null,
}));

const memberInfos: any[] = [
  { lockID: 1, addr: '0xcreator' },
  { lockID: 2, addr: '0xpartner1' },
  { lockID: 3, addr: '0xpartner2' },
];

test('allows the creator to remove another partner', () => {
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xcreator',
      index: 1,
      member: memberInfos[1],
      removable: true,
    }),
  ).toBe(true);
});

test('hides removal when the feature is disabled', () => {
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xcreator',
      index: 1,
      member: memberInfos[1],
      removable: false,
    }),
  ).toBe(false);
});

test('hides removal for non-creators', () => {
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xpartner1',
      index: 2,
      member: memberInfos[2],
      removable: true,
    }),
  ).toBe(false);
});

test('does not allow removing the creator row', () => {
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xcreator',
      index: 0,
      member: memberInfos[0],
      removable: true,
    }),
  ).toBe(false);
});

test('allows the creator to remove their own non-index-0 record', () => {
  const ownExtraRecord: any = { lockID: 9, addr: '0xcreator' };
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xcreator',
      index: 2,
      member: ownExtraRecord,
      removable: true,
    }),
  ).toBe(true);
});

test('still does not allow removing the index-0 record', () => {
  expect(
    canRemoveMember({
      memberInfos,
      activeAccount: '0xcreator',
      index: 0,
      member: memberInfos[0],
      removable: true,
    }),
  ).toBe(false);
});

test('detects the creator of the node', () => {
  expect(isNodeCreator(memberInfos, '0xcreator')).toBe(true);
  expect(isNodeCreator(memberInfos, '0xpartner1')).toBe(false);
  expect(isNodeCreator([], '0xcreator')).toBe(false);
  expect(isNodeCreator(memberInfos, undefined)).toBe(false);
});
