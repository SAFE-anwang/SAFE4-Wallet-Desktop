import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import { SystemContract } from '../renderer/constants/SystemContracts';
import {
  BatchLockContract,
  BatchLockLevel,
} from '../renderer/constants/BatchLockContract';
import useAccountRecords, {
  AccountRecordUseType,
} from '../renderer/hooks/useAccountRecords';

let mockAccount = '0xabc';
let mockChainId = 6666665;
let mockBlock = 100;
let mockProvider = {};
let mockContract: any;
let mockVoteContract: any;
let mockMulticall: any;

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: mockChainId, provider: mockProvider }),
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => mockAccount,
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlock,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useAccountManagerContract: () => mockContract,
  useSupernodeVoteContract: () => mockVoteContract,
  useMulticallContract: () => mockMulticall,
}));

const bn = (value: number) => BigNumber.from(value);
const record = (id: number) => ({
  id: bn(id),
  addr: mockAccount,
  amount: bn(1),
  lockDay: bn(1),
  startHeight: bn(1),
  unlockHeight: bn(2),
});
const useInfo = {
  frozenAddr: '0x0',
  votedAddr: '0x0',
  freezeHeight: bn(0),
  unfreezeHeight: bn(0),
  voteHeight: bn(0),
  releaseHeight: bn(0),
};

beforeEach(() => {
  mockAccount = '0xabc';
  mockChainId = 6666665;
  mockBlock = 100;
  mockProvider = {};
  mockContract = {
    address: SystemContract.AccountManager,
    callStatic: { getTotalAmount: jest.fn().mockResolvedValue([bn(0), bn(0)]) },
    interface: {
      encodeFunctionData: (fn: string, params: number[]) => ({ fn, params }),
      decodeFunctionResult: (_fn: string, raw: unknown) => [raw],
    },
  };
  mockVoteContract = {
    ...mockContract,
    address: SystemContract.SNVote,
    callStatic: { getVotedIDNum4Voter: jest.fn().mockResolvedValue(bn(0)) },
  };
  mockMulticall = {
    callStatic: {
      aggregate: jest.fn(async (calls: any[]) => ({
        returnData: calls.map(([, call]) => {
          if (call.fn === 'getTotalIDs' || call.fn === 'getVotedIDs4Voter')
            return [bn(3), bn(1)];
          return call.fn === 'getRecordByID' ? record(call.params[0]) : useInfo;
        }),
      })),
    },
  };
});

test('publishes a completed empty snapshot and stops loading for zero records', async () => {
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(result.current.result.accountRecords).toEqual([]);
  expect(result.current.result.totalIdCount).toBe(0);
  expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
});

test('disabling the hook skips full synchronization', () => {
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total, enabled: false }),
  );
  expect(result.current.result.loading).toBe(false);
  expect(mockContract.callStatic.getTotalAmount).not.toHaveBeenCalled();
});

test('aggregate failures clear loading and expose the error', async () => {
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
  mockMulticall.callStatic.aggregate.mockRejectedValue(
    new Error('RPC unavailable'),
  );
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() =>
    expect(result.current.result.error).toBe('RPC unavailable'),
  );
  expect(result.current.result.loading).toBe(false);
});

test('network and type changes discard a late old request even for the same address', async () => {
  let resolveOld: (value: unknown) => void = () => {};
  mockContract.callStatic.getTotalAmount.mockReturnValue(
    new Promise((resolve) => {
      resolveOld = resolve;
    }),
  );
  const { result, rerender } = renderHook(
    ({ type }) => useAccountRecords({ type }),
    {
      initialProps: { type: AccountRecordUseType.Total },
    },
  );
  mockChainId = 6666666;
  rerender({ type: AccountRecordUseType.Voted });
  await waitFor(() => expect(result.current.result.accountRecords).toEqual([]));
  await act(async () => {
    resolveOld([bn(0), bn(2)]);
  });
  expect(result.current.result.totalIdCount).toBe(0);
  expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
});

test('a refresh retains existing records until a new result arrives', async () => {
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
  const { result, rerender } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  const snapshot = result.current.result.accountRecords;
  expect(snapshot?.map((item) => item.id)).toEqual([3, 1]);
  let resolveRefresh: (value: unknown) => void = () => {};
  mockContract.callStatic.getTotalAmount.mockReturnValue(
    new Promise((resolve) => {
      resolveRefresh = resolve;
    }),
  );
  mockBlock++;
  rerender();
  expect(result.current.result.loading).toBe(true);
  expect(result.current.result.accountRecords).toBe(snapshot);
  await act(async () => {
    resolveRefresh([bn(0), bn(0)]);
  });
  await waitFor(() => expect(result.current.result.accountRecords).toEqual([]));
});

test('publishes each detail batch before the remaining details finish', async () => {
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(101)]);
  let finishLastBatch: () => void = () => {};
  mockMulticall.callStatic.aggregate.mockImplementation((calls: any[]) => {
    if (calls[0][1].fn === 'getTotalIDs') {
      return Promise.resolve({
        returnData: calls.map(([, call]) =>
          Array.from({ length: call.params[2] }, (_, index) =>
            bn(call.params[1] + index + 1),
          ),
        ),
      });
    }
    const batch = {
      returnData: calls.map(([, call]) =>
        call.fn === 'getRecordByID' ? record(call.params[0]) : useInfo,
      ),
    };
    if (calls[0][1].params[0] === 1) {
      return new Promise((resolve) => {
        finishLastBatch = () => resolve(batch);
      });
    }
    return Promise.resolve(batch);
  });

  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() =>
    expect(result.current.result.accountRecords).toHaveLength(100),
  );
  const firstBatch = result.current.result.accountRecords!;
  expect(firstBatch[0].id).toBe(101);
  expect(result.current.result.totalIdCount).toBe(101);
  expect(result.current.result.loading).toBe(true);
  expect(result.current.Render().props.title.props.children).toBe(
    '已同步锁仓记录: 100 / 101',
  );

  await act(async () => {
    finishLastBatch();
  });
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(result.current.result.accountRecords).toHaveLength(101);
  expect(result.current.result.accountRecords![100].id).toBe(1);
  expect(firstBatch).toHaveLength(100);
});

test('missing prerequisites remain idle and an account change immediately hides old records', async () => {
  mockContract = null;
  const idle = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  expect(idle.result.current.result.loading).toBe(false);
  idle.unmount();
  mockContract = {
    address: SystemContract.AccountManager,
    callStatic: { getTotalAmount: jest.fn().mockResolvedValue([bn(0), bn(0)]) },
  };
  const { result, rerender } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() => expect(result.current.result.accountRecords).toEqual([]));
  mockAccount = '0xdef';
  mockContract.callStatic.getTotalAmount.mockReturnValue(new Promise(() => {}));
  rerender();
  expect(result.current.result.activeAccount).toBe('0xdef');
  expect(result.current.result.accountRecords).toBeUndefined();
});

const contractAddresses = [
  SystemContract.AccountManager,
  BatchLockContract[6666665][BatchLockLevel.TEN_CENTS],
  BatchLockContract[6666665][BatchLockLevel.ONE_CENT],
];

test.each(contractAddresses)(
  'Total reads the selected known contract %s with only its supported detail calls',
  async (address) => {
    const selected = { ...mockContract, address };
    selected.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
    const { result } = renderHook(() =>
      useAccountRecords({
        type: AccountRecordUseType.Total,
        contract: selected,
      }),
    );
    await waitFor(() => expect(result.current.result.loading).toBe(false));
    expect(
      result.current.result.accountRecords?.map((item) => item.id),
    ).toEqual([3, 1]);
    expect(
      result.current.result.accountRecords?.every(
        (item) => item.contractAddress === address,
      ),
    ).toBe(true);
    const calls = mockMulticall.callStatic.aggregate.mock.calls.flatMap(
      ([items]: any[]) => items,
    );
    expect(calls.every(([target]: any[]) => target === address)).toBe(true);
    const ordinary = address === SystemContract.AccountManager;
    expect(
      calls.some(([, data]: any[]) => data.fn === 'getRecordUseInfo'),
    ).toBe(ordinary);
    expect(
      result.current.result.accountRecords?.every(
        (item) => Boolean(item.recordUseInfo) === ordinary,
      ),
    ).toBe(true);
  },
);

test.each([undefined, null])(
  'an explicit missing contract %s waits instead of falling back to the ordinary manager',
  async (missing) => {
    const { result, rerender } = renderHook(
      ({ selected }) =>
        useAccountRecords({
          type: AccountRecordUseType.Total,
          contract: selected,
        }),
      {
        initialProps: { selected: missing as any },
      },
    );
    expect(result.current.result.loading).toBe(false);
    expect(result.current.result.accountRecords).toBeUndefined();
    expect(mockContract.callStatic.getTotalAmount).not.toHaveBeenCalled();
    expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
    rerender({ selected: mockContract });
    await waitFor(() =>
      expect(result.current.result.accountRecords).toEqual([]),
    );
    rerender({ selected: missing });
    expect(result.current.result.accountRecords).toBeUndefined();
    expect(result.current.result.loading).toBe(false);
    expect(mockContract.callStatic.getTotalAmount).toHaveBeenCalledTimes(1);
  },
);

test('an unknown or wrong-network contract exposes an error without probing it', () => {
  const selected = {
    ...mockContract,
    address: BatchLockContract[6666666][BatchLockLevel.TEN_CENTS],
  };
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total, contract: selected }),
  );
  expect(result.current.result.error).toBe('不支持的锁仓合约地址');
  expect(result.current.result.loading).toBe(false);
  expect(mockContract.callStatic.getTotalAmount).not.toHaveBeenCalled();
  expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
});

test.each(contractAddresses.slice(1))(
  'Voted rejects the small contract %s before any RPC',
  async (address) => {
    const selected = { ...mockContract, address };
    const { result } = renderHook(() =>
      useAccountRecords({
        type: AccountRecordUseType.Voted,
        contract: selected,
      }),
    );
    expect(result.current.result.error).toBe('投票记录仅支持普通锁仓合约');
    expect(result.current.result.loading).toBe(false);
    expect(
      mockVoteContract.callStatic.getVotedIDNum4Voter,
    ).not.toHaveBeenCalled();
    expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
  },
);

test('Voted without a contract retains vote IDs and ordinary-manager details', async () => {
  mockVoteContract.callStatic.getVotedIDNum4Voter.mockResolvedValue(bn(2));
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Voted }),
  );
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(result.current.result.accountRecords?.map((item) => item.id)).toEqual([
    3, 1,
  ]);
  const calls = mockMulticall.callStatic.aggregate.mock.calls.flatMap(
    ([items]: any[]) => items,
  );
  expect(
    calls
      .filter(([, data]: any[]) => data.fn === 'getVotedIDs4Voter')
      .every(([target]: any[]) => target === SystemContract.SNVote),
  ).toBe(true);
  expect(
    calls
      .filter(([, data]: any[]) => data.fn === 'getRecordByID')
      .every(([target]: any[]) => target === SystemContract.AccountManager),
  ).toBe(true);
  expect(mockContract.callStatic.getTotalAmount).not.toHaveBeenCalled();
});

test('late details from the previous contract cannot overwrite identical IDs from the new contract', async () => {
  const first = { ...mockContract, address: contractAddresses[1] };
  const second = { ...mockContract, address: contractAddresses[2] };
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
  const aggregate = mockMulticall.callStatic.aggregate.getMockImplementation();
  let resolveOld: (value: unknown) => void = () => {};
  mockMulticall.callStatic.aggregate.mockImplementation((calls: any[]) => {
    if (calls[0][0] === first.address && calls[0][1].fn === 'getRecordByID') {
      return new Promise((resolve) => {
        resolveOld = resolve;
      });
    }
    return aggregate(calls);
  });
  const { result, rerender } = renderHook(
    ({ selected }) =>
      useAccountRecords({
        type: AccountRecordUseType.Total,
        contract: selected,
      }),
    {
      initialProps: { selected: first },
    },
  );
  await waitFor(() =>
    expect(mockMulticall.callStatic.aggregate).toHaveBeenCalledTimes(2),
  );
  rerender({ selected: second });
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(
    result.current.result.accountRecords?.map((item) => item.contractAddress),
  ).toEqual([second.address, second.address]);
  await act(async () => {
    resolveOld({ returnData: [record(3), record(1)] });
  });
  expect(
    result.current.result.accountRecords?.map((item) => item.contractAddress),
  ).toEqual([second.address, second.address]);
});

test('an explicit small contract can synchronize while ordinary and vote contracts are not ready', async () => {
  const selected = { ...mockContract, address: contractAddresses[1] };
  selected.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
  mockContract = null;
  mockVoteContract = null;
  const { result } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total, contract: selected }),
  );
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(
    result.current.result.accountRecords?.map((item) => item.contractAddress),
  ).toEqual([selected.address, selected.address]);
  expect(result.current.result.error).toBeUndefined();
});

test('a background refresh keeps the complete list until the new scan finishes', async () => {
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(101)]);
  const idsResult = (calls: any[]) => ({
    returnData: calls.map(([, call]) =>
      Array.from({ length: call.params[2] }, (_, index) =>
        bn(call.params[1] + index + 1),
      ),
    ),
  });
  const detailsResult = (calls: any[]) => ({
    returnData: calls.map(([, call]) =>
      call.fn === 'getRecordByID' ? record(call.params[0]) : useInfo,
    ),
  });
  mockMulticall.callStatic.aggregate.mockImplementation(async (calls: any[]) =>
    calls[0][1].fn === 'getTotalIDs' ? idsResult(calls) : detailsResult(calls),
  );
  const { result, rerender } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() =>
    expect(result.current.result.accountRecords).toHaveLength(101),
  );

  let release: () => void = () => {};
  let delayed = false;
  mockMulticall.callStatic.aggregate.mockImplementation((calls: any[]) => {
    if (calls[0][1].fn === 'getTotalIDs') {
      return Promise.resolve(idsResult(calls));
    }
    if (!delayed) {
      delayed = true;
      return new Promise((resolve) => {
        release = () => resolve(detailsResult(calls));
      });
    }
    return Promise.resolve(detailsResult(calls));
  });
  mockBlock++;
  rerender();
  await waitFor(() => expect(result.current.result.loading).toBe(true));
  expect(result.current.result.accountRecords).toHaveLength(101);
  await act(async () => release());
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  expect(result.current.result.accountRecords).toHaveLength(101);
});

test('a failed background refresh keeps the records and turns the ring yellow', async () => {
  mockContract.callStatic.getTotalAmount.mockResolvedValue([bn(0), bn(2)]);
  const { result, rerender } = renderHook(() =>
    useAccountRecords({ type: AccountRecordUseType.Total }),
  );
  await waitFor(() => expect(result.current.result.loading).toBe(false));
  const snapshot = result.current.result.accountRecords;
  expect(snapshot?.map((item) => item.id)).toEqual([3, 1]);

  mockContract.callStatic.getTotalAmount.mockRejectedValueOnce(
    new Error('rpc blocked'),
  );
  mockBlock++;
  rerender();
  await waitFor(() => expect(result.current.result.error).toBe('rpc blocked'));
  expect(result.current.result.loading).toBe(false);
  expect(result.current.result.accountRecords).toBe(snapshot);
  const rendered = result.current.Render();
  expect(rendered.props.title.props.children).toBe('rpc blocked（将自动重试）');
  expect(rendered.props.children.props.strokeColor).toBe('#faad14');

  mockBlock++;
  rerender();
  await waitFor(() => expect(result.current.result.error).toBeUndefined());
  await waitFor(() => expect(result.current.result.loading).toBe(false));
});
