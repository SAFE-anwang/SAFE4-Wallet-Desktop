import { act, renderHook } from '@testing-library/react';
import useSafeBatchWithdrawTransaction from '../renderer/pages/main/wallets/tabs/Locked/withdraws/useSafeBatchWithdrawTransaction';

const mockEncode = jest.fn(() => '0xwithdraw');
const mockContract = {
  address: '0xcontract',
  interface: { encodeFunctionData: mockEncode },
};
const mockWait = jest.fn(async () => ({ status: 1 }));
const mockProvider = {
  sendTransaction: jest.fn(async () => ({
    hash: '0xbatchhash',
    wait: mockWait,
  })),
};
const mockAddTransaction = jest.fn();

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
}));
jest.mock('../renderer/state/transactions/hooks', () => ({
  useTransactionAdder: () => mockAddTransaction,
}));
jest.mock('../renderer/utils/EstimateTx', () => ({
  __esModule: true,
  default: async (_account: any, _chainId: any, tx: any) => ({
    ...tx,
    nonce: 1,
    gasPrice: '1',
    gasLimit: '2',
  }),
}));

beforeEach(() => {
  mockEncode.mockClear();
  mockWait.mockClear();
  mockAddTransaction.mockReset();
  mockProvider.sendTransaction.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

test('encodes one batch group and broadcasts without waiting', async () => {
  const { result } = renderHook(() =>
    useSafeBatchWithdrawTransaction(mockContract as any),
  );
  let hash: string | undefined;
  await act(async () => {
    hash = await result.current.withdraw([{ id: 1 }, { id: 2 }] as any);
  });

  expect(hash).toBe('0xbatchhash');
  expect(mockEncode).toHaveBeenCalledWith('withdrawByID', [[1, 2]]);
  expect(mockProvider.sendTransaction).toHaveBeenCalledWith('0xsigned');
  expect(mockWait).not.toHaveBeenCalled();
  expect(mockAddTransaction).toHaveBeenCalledWith(
    { to: '0xcontract' },
    expect.objectContaining({ hash: '0xbatchhash' }),
    expect.objectContaining({
      call: expect.objectContaining({ input: '0xwithdraw' }),
    }),
  );
});
