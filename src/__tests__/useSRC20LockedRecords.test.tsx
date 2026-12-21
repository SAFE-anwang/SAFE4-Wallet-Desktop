import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import useSRC20LockedRecords from '../renderer/hooks/useSRC20LockedRecords';

const mockSync = jest.fn();
let mockBlockNumber = 1;
let mockFactory: any;
let mockMulticall: any;

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665 }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSRC20LockFactoryContract: () => mockFactory,
  useMulticallContract: () => mockMulticall,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));

const lockRecord = (id: number) => ({
  id: BigNumber.from(id),
  addr: '0xaccount',
  amount: BigNumber.from('100'),
  lockDay: BigNumber.from(30),
  startHeight: BigNumber.from(1),
  unlockHeight: BigNumber.from(100 + id),
});

const fillCalls = (calls: any[]) => {
  calls.forEach((call) => {
    if (call.functionName === 'getTotalIDs') {
      const [, , start, count] = call.params;
      call.result = Array.from({ length: count }, (_, index) =>
        BigNumber.from(start + index + 1),
      );
    } else if (call.functionName === 'getRecordByID') {
      call.result = lockRecord(call.params[1]);
    }
  });
};

beforeEach(() => {
  mockBlockNumber = 1;
  mockFactory = {
    address: '0xfactory',
    callStatic: {
      getLock: jest.fn(async () => '0xlock'),
      getTotalIDNum: jest.fn(async () => BigNumber.from(2)),
    },
  };
  mockMulticall = { address: '0xmulticall' };
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCalls(calls);
  });
});

test('reports created=false when the lock contract does not exist', async () => {
  mockFactory.callStatic.getLock.mockResolvedValue(
    '0x0000000000000000000000000000000000000000',
  );
  const { result } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.created).toBe(false);
  expect(result.current.records).toEqual([]);
  expect(mockFactory.callStatic.getTotalIDNum).not.toHaveBeenCalled();
});

test('loads existing lock records when the contract exists', async () => {
  const { result } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.created).toBe(true);
  expect(result.current.lockAddress).toBe('0xlock');
  expect(result.current.totalIdCount).toBe(2);
  expect(result.current.records.map((record) => record.id)).toEqual([2, 1]);
  expect(typeof result.current.Render).toBe('function');
});

test('batches large record sets and sorts them by id desc', async () => {
  mockFactory.callStatic.getTotalIDNum.mockResolvedValue(BigNumber.from(250));
  const { result } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.records).toHaveLength(250);
  expect(result.current.records[0].id).toBe(250);

  const idCalls = mockSync.mock.calls.reduce(
    (total, [, calls]) =>
      total +
      calls.filter((call: any) => call.functionName === 'getTotalIDs').length,
    0,
  );
  expect(idCalls).toBe(3);
});

test('reports an error without throwing', async () => {
  mockFactory.callStatic.getTotalIDNum.mockRejectedValue(
    new Error('can not read lock'),
  );
  const { result } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );

  await waitFor(() => expect(result.current.error).toBe('can not read lock'));
  expect(result.current.loading).toBe(false);
  expect(result.current.records).toEqual([]);
});

test('detects a lock contract created after the first check', async () => {
  mockFactory.callStatic.getLock.mockResolvedValueOnce(
    '0x0000000000000000000000000000000000000000',
  );
  mockFactory.callStatic.getTotalIDNum.mockResolvedValue(BigNumber.from(1));
  const { result, rerender } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );
  await waitFor(() => expect(result.current.created).toBe(false));

  mockBlockNumber = 2;
  rerender();

  await waitFor(() => expect(result.current.created).toBe(true));
  expect(result.current.records).toHaveLength(1);
});

test('refreshes records on a new block', async () => {
  const { result, rerender } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(mockFactory.callStatic.getTotalIDNum).toHaveBeenCalledTimes(1);

  await act(async () => {
    mockBlockNumber = 2;
    rerender();
  });

  await waitFor(() =>
    expect(mockFactory.callStatic.getTotalIDNum).toHaveBeenCalledTimes(2),
  );
  expect(result.current.refreshing).toBe(false);
});

test('streams partial records during the first load', async () => {
  mockFactory.callStatic.getTotalIDNum.mockResolvedValue(BigNumber.from(250));
  let recordBatch = 0;
  let releaseGate: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCalls(calls);
    if (calls.every((call: any) => call.functionName === 'getRecordByID')) {
      recordBatch += 1;
      if (recordBatch === 2) {
        await gate;
      }
    }
  });

  const { result } = renderHook(() =>
    useSRC20LockedRecords('0x0000000000000000000000000000000000000001'),
  );

  await waitFor(() => expect(result.current.records).toHaveLength(100));
  expect(result.current.loading).toBe(true);
  expect(result.current.records[0].id).toBe(250);

  releaseGate?.();
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.records).toHaveLength(250);
});
