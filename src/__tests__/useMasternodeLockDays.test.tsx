import { renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import useMasternodeLockDays from '../renderer/pages/main/masternodes/Register/useMasternodeLockDays';

let mockStorage: any;
let mockAccountManager: any;
let mockAccount = '0xabc';

jest.mock('../renderer/hooks/useContracts', () => ({
  useMasternodeStorageContract: () => mockStorage,
  useAccountManagerContract: () => mockAccountManager,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => mockAccount,
}));

const bn = (value: number) => BigNumber.from(value);

beforeEach(() => {
  mockAccount = '0xabc';
  mockStorage = {
    callStatic: {
      getAddrNum4Creator: jest.fn().mockResolvedValue(bn(0)),
      getInfoByID: jest.fn(),
    },
  };
  mockAccountManager = {
    callStatic: {
      getRecordByID: jest.fn(),
    },
  };
});

test.each([
  [0, 720],
  [1, 750],
  [2, 780],
])('creator with %s masternodes locks %s days', async (count, expected) => {
  mockStorage.callStatic.getAddrNum4Creator.mockResolvedValue(bn(count));
  const { result } = renderHook(() => useMasternodeLockDays());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.lockDays).toBe(expected);
  expect(result.current.count).toBe(count);
  expect(result.current.source).toBe('creator-count');
});

test('a masternode reuses the first founder lock days from the account record', async () => {
  mockAccountManager.callStatic.getRecordByID.mockResolvedValue({
    lockDay: bn(750),
  });
  const { result } = renderHook(() =>
    useMasternodeLockDays({
      masternodeInfo: {
        founders: [{ lockID: 5 }],
      } as any,
    }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.lockDays).toBe(750);
  expect(result.current.source).toBe('masternode-founder');
  expect(mockAccountManager.callStatic.getRecordByID).toHaveBeenCalledWith(5);
});

test('a preloaded founder account record avoids the extra query', async () => {
  const { result } = renderHook(() =>
    useMasternodeLockDays({
      masternodeInfo: {
        founders: [{ lockID: 5, accountRecord: { lockDay: 780 } }],
      } as any,
    }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.lockDays).toBe(780);
  expect(mockAccountManager.callStatic.getRecordByID).not.toHaveBeenCalled();
});

test('a masternode without founders blocks with an error', async () => {
  const { result } = renderHook(() =>
    useMasternodeLockDays({
      masternodeInfo: { founders: [] } as any,
    }),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.lockDays).toBeUndefined();
  expect(result.current.error).toBeTruthy();
});

test('a failed count query exposes an error and no lock days', async () => {
  mockStorage.callStatic.getAddrNum4Creator.mockRejectedValue(
    new Error('rpc blocked'),
  );
  const { result } = renderHook(() => useMasternodeLockDays());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.lockDays).toBeUndefined();
  expect(result.current.error).toBe('rpc blocked');
});
