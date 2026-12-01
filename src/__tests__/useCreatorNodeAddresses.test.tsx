import { act, renderHook } from '@testing-library/react';
import { BigNumber } from 'ethers';
import useCreatorNodeAddresses from '../renderer/hooks/useCreatorNodeAddresses';

const mockSync = jest.fn();
const mockDispatch = jest.fn();
const multicallContract = {};
let cache: any = {};

jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useMulticallContract: () => multicallContract,
}));
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (selector: any) =>
    selector({ wallets: { search: { registeredNodes: cache } } }),
}));

const counts: { [creator: string]: number } = {
  '0xaaa': 250,
  '0xbbb': 0,
};

const nodeContract: any = {
  address: '0xnode',
  callStatic: {
    getAddrNum4Creator: jest.fn(),
    getAddrs4Creator: jest.fn(),
  },
};

beforeEach(() => {
  mockSync.mockReset();
  mockDispatch.mockReset();
  cache = {};
  mockDispatch.mockImplementation((action: any) => {
    if (action.type === 'wallets/search/updateRegisteredNodes') {
      const { walletAddress, type, count, addresses } = action.payload;
      cache[walletAddress] = {
        ...(cache[walletAddress] ?? {}),
        [type]: { count, addresses, updatedAt: Date.now() },
      };
    }
  });
  nodeContract.callStatic.getAddrNum4Creator.mockReset();
  nodeContract.callStatic.getAddrs4Creator.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    calls.forEach((call: any) => {
      if (call.functionName === 'getAddrNum4Creator') {
        call.result = BigNumber.from(counts[call.params[0]] ?? 0);
      } else {
        call.result = Array.from(
          { length: call.params[2] },
          (_, index) => `child-${call.params[1] + index}`,
        );
      }
    });
  });
});

test('batches counts and paginated addresses through multicall', async () => {
  const { result } = renderHook(() =>
    useCreatorNodeAddresses(nodeContract, ['0xaaa', '0xbbb'], {
      cacheType: 'masternode',
    }),
  );
  let data: any;
  await act(async () => {
    data = await result.current.load();
  });
  expect(data.byCreator['0xaaa'].count).toBe(250);
  expect(data.byCreator['0xaaa'].addresses).toHaveLength(250);
  expect(data.byCreator['0xbbb']).toEqual({ count: 0, addresses: [] });
  expect(data.all).toHaveLength(250);
  expect(mockSync).toHaveBeenCalledTimes(2);
  expect(mockSync.mock.calls[0][1]).toHaveLength(2);
  expect(mockSync.mock.calls[1][1]).toHaveLength(3);
  expect(mockDispatch).toHaveBeenCalled();
});

test('reuses the redux cache until a force refresh', async () => {
  const { result } = renderHook(() =>
    useCreatorNodeAddresses(nodeContract, ['0xaaa'], {
      cacheType: 'masternode',
    }),
  );
  await act(async () => {
    await result.current.load();
  });
  const calls = mockSync.mock.calls.length;
  await act(async () => {
    await result.current.load();
  });
  expect(mockSync).toHaveBeenCalledTimes(calls);
  await act(async () => {
    await result.current.load(true);
  });
  expect(mockSync.mock.calls.length).toBeGreaterThan(calls);
});

test('splits calls into chunks', async () => {
  const { result } = renderHook(() =>
    useCreatorNodeAddresses(nodeContract, ['0xaaa'], {
      chunkSize: 2,
      cacheType: 'masternode',
    }),
  );
  await act(async () => {
    await result.current.load();
  });
  expect(mockSync).toHaveBeenCalledTimes(3);
});

test('falls back to individual calls when a batch fails', async () => {
  mockSync.mockRejectedValueOnce(new Error('aggregate failed'));
  nodeContract.callStatic.getAddrNum4Creator.mockResolvedValue(
    BigNumber.from(2),
  );
  nodeContract.callStatic.getAddrs4Creator.mockResolvedValue(['a', 'b']);
  const { result } = renderHook(() =>
    useCreatorNodeAddresses(nodeContract, ['0xaaa', '0xbbb'], {
      cacheType: 'masternode',
    }),
  );
  let data: any;
  await act(async () => {
    data = await result.current.load();
  });
  expect(data.byCreator['0xaaa'].addresses).toEqual(['child-0', 'child-1']);
  expect(data.byCreator['0xbbb'].addresses).toEqual(['child-0', 'child-1']);
});
