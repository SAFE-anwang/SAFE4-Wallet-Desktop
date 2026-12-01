import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import useSupernodeAddresses, {
  useSupernodeAddressesState,
} from '../renderer/hooks/useSupernodeAddresses';

let mockChainId = 6666665;
let mockBlock = 100;
let mockProvider = {};
let mockStorage: any;
let mockMulticall: any;

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: mockChainId, provider: mockProvider }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlock,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeStorageContract: () => mockStorage,
  useMulticallContract: () => mockMulticall,
}));

beforeEach(() => {
  mockChainId = 6666665;
  mockBlock = 100;
  mockProvider = {};
  mockStorage = {
    address: 'nodes',
    getNum: jest.fn().mockResolvedValue(BigNumber.from(205)),
    interface: {
      encodeFunctionData: (_name: string, params: number[]) => params,
      decodeFunctionResult: (_name: string, raw: string[]) => [raw],
    },
  };
  mockMulticall = {
    callStatic: {
      aggregate: jest.fn(async (calls: any[]) => ({
        returnData: calls.map(([, [start, limit]]) =>
          Array.from({ length: limit }, (_, i) => `node-${start + i}`),
        ),
      })),
    },
  };
});

test('combines every getAll batch beyond 100 entries and keeps the default array API', async () => {
  const { result } = renderHook(() => ({
    state: useSupernodeAddressesState(),
    legacy: useSupernodeAddresses(),
  }));
  await waitFor(() => expect(result.current.state.ready).toBe(true));
  expect(result.current.state.addresses).toHaveLength(205);
  expect(result.current.state.addresses[204]).toBe('node-204');
  await waitFor(() => expect(result.current.legacy).toHaveLength(205));
  expect(mockMulticall.callStatic.aggregate.mock.calls[0][0]).toEqual([
    ['nodes', [0, 100]],
    ['nodes', [100, 100]],
    ['nodes', [200, 5]],
  ]);
});

test('zero nodes completes an empty ready state without an empty aggregate', async () => {
  mockStorage.getNum.mockResolvedValue(BigNumber.from(0));
  const { result } = renderHook(() => useSupernodeAddressesState());
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(result.current.addresses).toEqual([]);
  expect(result.current.loading).toBe(false);
  expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
});

test('a first aggregate failure settles loading and does not claim a usable snapshot', async () => {
  mockMulticall.callStatic.aggregate.mockRejectedValue(
    new Error('RPC unavailable'),
  );
  const { result } = renderHook(() => useSupernodeAddressesState());
  await waitFor(() => expect(result.current.error).toBe('RPC unavailable'));
  expect(result.current.ready).toBe(false);
  expect(result.current.loading).toBe(false);
  expect(result.current.addresses).toEqual([]);
});

test('same-scope refreshes retain the complete snapshot through loading and errors', async () => {
  const { result, rerender } = renderHook(() => useSupernodeAddressesState());
  await waitFor(() => expect(result.current.ready).toBe(true));
  const addresses = result.current.addresses;
  let rejectRefresh: (reason: Error) => void = () => {};
  mockStorage.getNum.mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      rejectRefresh = reject;
    }),
  );
  mockBlock++;
  rerender();
  expect(result.current.loading).toBe(true);
  expect(result.current.ready).toBe(true);
  expect(result.current.addresses).toBe(addresses);
  await act(async () => {
    rejectRefresh(new Error('Refresh unavailable'));
  });
  expect(result.current.loading).toBe(false);
  expect(result.current.ready).toBe(true);
  expect(result.current.addresses).toBe(addresses);
  expect(result.current.error).toBe('Refresh unavailable');
});

test('new blocks skip an in-flight load instead of repeatedly cancelling it', async () => {
  let finish: (value: BigNumber) => void = () => {};
  mockStorage.getNum.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { result, rerender } = renderHook(() => useSupernodeAddressesState());
  mockBlock++;
  rerender();
  mockBlock++;
  rerender();
  expect(mockStorage.getNum).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish(BigNumber.from(0));
  });
  expect(result.current.ready).toBe(true);
});

test.each(['network', 'provider'])(
  '%s switches hide the old snapshot and discard late responses',
  async (changed) => {
    let finishOld: (value: BigNumber) => void = () => {};
    mockStorage.getNum.mockReturnValueOnce(
      new Promise((resolve) => {
        finishOld = resolve;
      }),
    );
    const { result, rerender } = renderHook(() => useSupernodeAddressesState());
    if (changed === 'network') mockChainId = 6666666;
    else mockProvider = {};
    mockStorage.getNum.mockResolvedValue(BigNumber.from(0));
    rerender();
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      finishOld(BigNumber.from(205));
    });
    expect(result.current.addresses).toEqual([]);
    expect(mockMulticall.callStatic.aggregate).not.toHaveBeenCalled();
  },
);

test('a new scope immediately hides a previously completed snapshot while its first load is pending', async () => {
  const { result, rerender } = renderHook(() => useSupernodeAddressesState());
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(result.current.addresses).toHaveLength(205);
  mockChainId = 6666666;
  mockStorage.getNum.mockReturnValue(new Promise(() => {}));
  rerender();
  expect(result.current.ready).toBe(false);
  expect(result.current.loading).toBe(true);
  expect(result.current.addresses).toEqual([]);
});
