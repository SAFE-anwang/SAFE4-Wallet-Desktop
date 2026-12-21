import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import useSupernodeDetail from '../renderer/hooks/useSupernodeDetail';
import { formatSupernodeInfo } from '../renderer/structs/Supernode';

const mockSync = jest.fn();
let mockBlockNumber = 1;
let mockStorageContract: any;
let mockVoteContract: any;
let mockMulticallContract: any;
let mockAccountManagerContract: any;
let mockRecordUnlockHeight = 100;
let mockInfo: any;
let mockTotalVoteNum: BigNumber;
let mockTotalVoteAmount: BigNumber;

jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeStorageContract: () => mockStorageContract,
  useSupernodeVoteContract: () => mockVoteContract,
  useMulticallContract: () => mockMulticallContract,
  useAccountManagerContract: () => mockAccountManagerContract,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));

const wei = (value: string) => BigNumber.from(value);

const createRawInfo = (overrides: any = {}) => ({
  id: BigNumber.from(7),
  name: 'SN',
  addr: '0xsn',
  creator: '0xcreator',
  enode: 'enode://node',
  description: 'supernode',
  isOfficial: false,
  state: BigNumber.from(1),
  lastRewardHeight: BigNumber.from(10),
  createHeight: BigNumber.from(5),
  updateHeight: BigNumber.from(6),
  founders: [
    {
      lockID: BigNumber.from(1),
      addr: '0xcreator',
      amount: wei('1000000000000000000000'),
    },
  ],
  incentivePlan: {
    creator: BigNumber.from(10),
    partner: BigNumber.from(45),
    voter: BigNumber.from(45),
  },
  ...overrides,
});

const createInitialInfo = (info: any = createRawInfo()) => {
  const formatted = formatSupernodeInfo(info);
  formatted.totalVoteNum = CurrencyAmount.ether(
    JSBI.BigInt('100000000000000000000'),
  );
  formatted.totalAmount = CurrencyAmount.ether(
    JSBI.BigInt('200000000000000000000'),
  );
  return formatted;
};

beforeEach(() => {
  mockBlockNumber = 1;
  mockStorageContract = { address: '0xstorage' };
  mockVoteContract = { address: '0xvote' };
  mockMulticallContract = {};
  mockAccountManagerContract = { address: '0xaccountmanager' };
  mockRecordUnlockHeight = 100;
  mockInfo = createRawInfo();
  mockTotalVoteNum = wei('1000000000000000000000');
  mockTotalVoteAmount = wei('2000000000000000000000');
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    calls.forEach((call) => {
      if (call.functionName === 'getInfo') {
        call.result = mockInfo;
      } else if (call.functionName === 'getTotalVoteNum') {
        call.result = mockTotalVoteNum;
      } else if (call.functionName === 'getTotalAmount') {
        call.result = mockTotalVoteAmount;
      } else if (call.functionName === 'getRecordByID') {
        call.result = {
          id: BigNumber.from(call.params[0]),
          addr: '0xcreator',
          amount: wei('1000000000000000000000'),
          lockDay: BigNumber.from(720),
          startHeight: BigNumber.from(1),
          unlockHeight: BigNumber.from(mockRecordUnlockHeight),
        };
      } else if (call.functionName === 'getRecordUseInfo') {
        call.result = {
          frozenAddr: '0xsn',
          freezeHeight: BigNumber.from(2),
          unfreezeHeight: BigNumber.from(3),
          votedAddr: '0x0000000000000000000000000000000000000000',
          voteHeight: BigNumber.from(0),
          releaseHeight: BigNumber.from(0),
        };
      }
    });
  });
});

test('shows the list snapshot first and then the chain record', async () => {
  const { result } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo()),
  );
  expect(result.current.info?.name).toBe('SN');
  expect(result.current.totalVoteAmount.toFixed(2)).toBe('200.00');

  await waitFor(() =>
    expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00'),
  );
  expect(mockSync).toHaveBeenCalledTimes(2);
  const calls = mockSync.mock.calls[0][1];
  expect(calls.map((call: any) => call.functionName)).toEqual([
    'getInfo',
    'getTotalVoteNum',
    'getTotalAmount',
  ]);
  const recordCalls = mockSync.mock.calls[1][1];
  expect(recordCalls.map((call: any) => call.functionName)).toEqual([
    'getRecordByID',
    'getRecordUseInfo',
  ]);
  expect(recordCalls[0].params).toEqual([1]);
  expect(result.current.info?.founders[0].accountRecord?.unlockHeight).toBe(
    100,
  );
  expect(result.current.info?.accountRecord?.id).toBe(1);
  expect(result.current.refreshing).toBe(false);
  expect(result.current.error).toBeUndefined();
});

test('reloads node info and vote totals when a new block arrives', async () => {
  const { result, rerender } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo()),
  );
  await waitFor(() =>
    expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00'),
  );

  mockInfo = createRawInfo({ name: 'SN-2', state: BigNumber.from(3) });
  mockTotalVoteNum = wei('3000000000000000000000');
  mockTotalVoteAmount = wei('4000000000000000000000');
  mockBlockNumber = 2;
  rerender();

  await waitFor(() => expect(result.current.info?.state).toBe(3));
  expect(result.current.info?.name).toBe('SN-2');
  expect(result.current.totalVoteNum.toFixed(2)).toBe('3000.00');
  expect(result.current.totalVoteAmount.toFixed(2)).toBe('4000.00');
  expect(mockSync).toHaveBeenCalledTimes(4);
});

test('reuses founder objects and their lock records when nothing changed', async () => {
  const { result, rerender } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo()),
  );
  await waitFor(() =>
    expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00'),
  );
  const founders = result.current.info?.founders ?? [];
  const record = founders[0].accountRecord;
  expect(record?.unlockHeight).toBe(100);

  mockBlockNumber = 2;
  rerender();
  await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(4));

  await waitFor(() => expect(result.current.refreshing).toBe(false));
  expect(result.current.info?.founders).toBe(founders);
  expect(result.current.info?.founders[0].accountRecord).toBe(record);
});

test('reloads a founder when its lock record changes', async () => {
  const { result, rerender } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo()),
  );
  await waitFor(() =>
    expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00'),
  );
  const founders = result.current.info?.founders ?? [];

  mockRecordUnlockHeight = 200;
  mockBlockNumber = 2;
  rerender();

  await waitFor(() =>
    expect(result.current.info?.founders[0].accountRecord?.unlockHeight).toBe(
      200,
    ),
  );
  expect(result.current.info?.founders).not.toBe(founders);
});

test('does not poll when autoRefresh is off', async () => {
  const { rerender } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo(), { autoRefresh: false }),
  );
  await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(2));

  mockBlockNumber = 2;
  rerender();
  await act(async () => {});
  expect(mockSync).toHaveBeenCalledTimes(2);
});

test('keeps the last record and reports an error when a refresh fails', async () => {
  const { result, rerender } = renderHook(() =>
    useSupernodeDetail('0xsn', createInitialInfo()),
  );
  await waitFor(() =>
    expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00'),
  );

  mockSync.mockRejectedValueOnce(new Error('rpc down'));
  mockBlockNumber = 2;
  rerender();

  await waitFor(() => expect(result.current.error).toBe('rpc down'));
  expect(result.current.info?.name).toBe('SN');
  expect(result.current.totalVoteAmount.toFixed(2)).toBe('2000.00');
});
