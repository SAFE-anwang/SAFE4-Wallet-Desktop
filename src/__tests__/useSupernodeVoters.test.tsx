import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber, utils } from 'ethers';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import useSupernodeVoters, {
  getVoterShare,
} from '../renderer/hooks/useSupernodeVoters';

const mockSync = jest.fn();
const getVoterNum = jest.fn();
let mockBlockNumber = 1;
const multicallContract = {};
const supernodeVoteContract: any = {
  address: '0xvote',
  callStatic: { getVoterNum },
};

jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeVoteContract: () => supernodeVoteContract,
  useMulticallContract: () => multicallContract,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));

beforeEach(() => {
  mockBlockNumber = 1;
  mockSync.mockReset();
  getVoterNum.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    calls.forEach((call: any) => {
      const [, start, count] = call.params;
      call.result = [
        Array.from({ length: count }, (_, index) => `0xv${start + index}`),
        Array.from({ length: count }, () =>
          BigNumber.from('1000000000000000000'),
        ),
      ];
    });
  });
});

test('paginates and aggregates every voter of the supernode', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(250));
  const { result } = renderHook(() => useSupernodeVoters('0xsn'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(mockSync).toHaveBeenCalledTimes(1);
  expect(mockSync.mock.calls[0][1]).toHaveLength(3);
  expect(result.current.voters).toHaveLength(250);
  expect(result.current.totalVoterCount).toBe(250);
  expect(result.current.totalVotes.toFixed(2)).toBe('250.00');
});

test('does not fetch voters when the supernode has none', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(0));
  const { result } = renderHook(() => useSupernodeVoters('0xsn'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(mockSync).not.toHaveBeenCalled();
  expect(result.current.voters).toEqual([]);
});

test('does nothing when disabled', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(10));
  const { result } = renderHook(() =>
    useSupernodeVoters('0xsn', { enabled: false }),
  );
  await act(async () => {});
  expect(getVoterNum).not.toHaveBeenCalled();
  expect(result.current.voters).toEqual([]);
});

test('computes a partner share from the voter list', () => {
  const votes = (value: number) =>
    CurrencyAmount.ether(
      JSBI.BigInt(utils.parseEther(String(value)).toString()),
    );
  const voters = [
    { address: '0xAAA', votes: votes(100) },
    { address: '0xbbb', votes: votes(300) },
  ];
  const share = getVoterShare(voters, votes(400), '0xaaa');
  expect(share.votes.toFixed(2)).toBe('100.00');
  expect(share.percent).toBe(25);
  expect(getVoterShare(voters, votes(400), '0xccc').percent).toBe(0);
  expect(getVoterShare(voters, votes(0), '0xaaa').percent).toBe(0);
});

test('refreshes automatically when a new block arrives', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(1));
  const { rerender } = renderHook(() => useSupernodeVoters('0xsn'));
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(1));
  mockBlockNumber = 2;
  rerender();
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(2));
});

test('does not refresh on new blocks when autoRefresh is off', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(1));
  const { rerender } = renderHook(() =>
    useSupernodeVoters('0xsn', { autoRefresh: false }),
  );
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(1));
  mockBlockNumber = 2;
  rerender();
  await act(async () => {});
  expect(getVoterNum).toHaveBeenCalledTimes(1);
});

test('defers a block refresh until the current load finishes', async () => {
  let resolveCount: (value: any) => void = () => {};
  getVoterNum.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveCount = resolve;
      }),
  );
  getVoterNum.mockResolvedValue(BigNumber.from(1));
  const { rerender } = renderHook(() => useSupernodeVoters('0xsn'));
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(1));
  mockBlockNumber = 2;
  rerender();
  await act(async () => {
    resolveCount(BigNumber.from(1));
  });
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(2));
});

test('manual refresh reloads regardless of autoRefresh', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(1));
  const { result } = renderHook(() =>
    useSupernodeVoters('0xsn', { autoRefresh: false }),
  );
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(1));
  act(() => result.current.refresh());
  await waitFor(() => expect(getVoterNum).toHaveBeenCalledTimes(2));
});

test('shows initial loading only and keeps data during refresh', async () => {
  getVoterNum.mockResolvedValue(BigNumber.from(1));
  const { result, rerender } = renderHook(() => useSupernodeVoters('0xsn'));
  await waitFor(() => expect(result.current.voters).toHaveLength(1));
  expect(result.current.loading).toBe(false);

  let resolveRefresh: (value: any) => void = () => {};
  getVoterNum.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
  );
  mockBlockNumber = 2;
  rerender();
  await waitFor(() => expect(result.current.refreshing).toBe(true));
  expect(result.current.loading).toBe(false);
  expect(result.current.voters).toHaveLength(1);

  await act(async () => {
    resolveRefresh(BigNumber.from(1));
  });
  await waitFor(() => expect(result.current.refreshing).toBe(false));
});
