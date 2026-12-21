import { act, renderHook, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import useContractAccountRecords from '../renderer/pages/main/wallets/tabs/Locked/useContractAccountRecords';

let mockBlockNumber = 1;
let mockManager: any;
let mockMulticall: any;
const mockProvider = {};

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666666, provider: mockProvider }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useMulticallContract: () => mockMulticall,
}));

const recordRaw = (id: number) => ({
  id: BigNumber.from(id),
  addr: '0xaccount',
  amount: BigNumber.from('100'),
  lockDay: BigNumber.from(720),
  startHeight: BigNumber.from(1),
  unlockHeight: BigNumber.from(100),
});

const useInfoRaw = {
  frozenAddr: '0x0000000000000000000000000000000000000000',
  freezeHeight: BigNumber.from(0),
  unfreezeHeight: BigNumber.from(0),
  votedAddr: '0x0000000000000000000000000000000000000000',
  voteHeight: BigNumber.from(0),
  releaseHeight: BigNumber.from(0),
};

beforeEach(() => {
  mockBlockNumber = 1;
  mockManager = {
    address: '0xmanager',
    interface: {
      encodeFunctionData: jest.fn(() => '0x'),
      decodeFunctionResult: jest.fn((name: string) => [
        name === 'getRecordByID' ? recordRaw(2) : useInfoRaw,
      ]),
    },
    callStatic: {
      getTotalAmount: jest.fn(async () => [
        BigNumber.from(0),
        BigNumber.from(2),
      ]),
      getTotalIDs: jest.fn(async () => [BigNumber.from(2), BigNumber.from(1)]),
      getAvailableAmount: jest.fn(async () => [
        BigNumber.from(0),
        BigNumber.from(2),
      ]),
      getAvailableIDs: jest.fn(async () => [
        BigNumber.from(2),
        BigNumber.from(1),
      ]),
    },
  };
  mockMulticall = {
    address: '0xmulticall',
    callStatic: {
      aggregate: jest.fn(async (calls: any[]) => ({
        returnData: calls.map(() => '0x'),
      })),
    },
  };
});

const renderRecords = (available = false) =>
  renderHook(
    ({ onlyAvailable }: { onlyAvailable: boolean }) =>
      useContractAccountRecords({
        contract: mockManager,
        normal: true,
        available: onlyAvailable,
      }),
    { initialProps: { onlyAvailable: available } },
  );

test('loads the first page with a spinner', async () => {
  const { result } = renderRecords();
  expect(result.current.loading).toBe(true);

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.records).toHaveLength(2);
  expect(result.current.pagination.total).toBe(2);
});

test('refreshes the current page silently on a new block', async () => {
  const { result, rerender } = renderRecords();
  await waitFor(() => expect(result.current.loading).toBe(false));
  const firstRecords = result.current.records;

  let resolveCount: (value: any) => void = () => {};
  mockManager.callStatic.getTotalAmount.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveCount = resolve;
      }),
  );

  mockBlockNumber = 2;
  rerender({ onlyAvailable: false });

  await waitFor(() =>
    expect(mockManager.callStatic.getTotalAmount).toHaveBeenCalledTimes(2),
  );
  expect(result.current.loading).toBe(false);
  expect(result.current.records).toBe(firstRecords);

  await act(async () => {
    resolveCount([BigNumber.from(0), BigNumber.from(2)]);
  });
  await waitFor(() =>
    expect(mockMulticall.callStatic.aggregate).toHaveBeenCalledTimes(2),
  );
  expect(result.current.loading).toBe(false);
});

test('also refreshes page 2 silently', async () => {
  mockManager.callStatic.getTotalAmount.mockResolvedValue([
    BigNumber.from(0),
    BigNumber.from(80),
  ]);
  const { result, rerender } = renderRecords();
  await waitFor(() => expect(result.current.loading).toBe(false));

  act(() => {
    result.current.pagination.onChange(2, 40);
  });
  await waitFor(() => expect(result.current.loading).toBe(false));

  mockBlockNumber = 2;
  rerender({ onlyAvailable: false });

  await waitFor(() =>
    expect(mockManager.callStatic.getTotalAmount).toHaveBeenCalledTimes(3),
  );
  expect(result.current.loading).toBe(false);
});

test('clears and spins when the page changes', async () => {
  mockManager.callStatic.getTotalAmount.mockResolvedValue([
    BigNumber.from(0),
    BigNumber.from(80),
  ]);
  const { result } = renderRecords();
  await waitFor(() => expect(result.current.loading).toBe(false));

  act(() => {
    result.current.pagination.onChange(2, 40);
  });

  expect(result.current.loading).toBe(true);
  expect(result.current.records).toHaveLength(0);

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.records.length).toBeGreaterThan(0);
});

test('switching to available mode clears and uses the available methods', async () => {
  const { result, rerender } = renderRecords(false);
  await waitFor(() => expect(result.current.loading).toBe(false));

  rerender({ onlyAvailable: true });

  expect(result.current.loading).toBe(true);
  await waitFor(() =>
    expect(mockManager.callStatic.getAvailableAmount).toHaveBeenCalled(),
  );
  expect(mockManager.callStatic.getAvailableIDs).toHaveBeenCalled();
  await waitFor(() => expect(result.current.loading).toBe(false));
});

test('keeps the rows and reports an error when a refresh fails', async () => {
  const { result, rerender } = renderRecords();
  await waitFor(() => expect(result.current.loading).toBe(false));
  const firstRecords = result.current.records;

  mockMulticall.callStatic.aggregate.mockRejectedValueOnce(
    new Error('rpc down'),
  );
  mockBlockNumber = 2;
  rerender({ onlyAvailable: false });

  await waitFor(() => expect(result.current.error).toBe('rpc down'));
  expect(result.current.loading).toBe(false);
  expect(result.current.records).toBe(firstRecords);
});
