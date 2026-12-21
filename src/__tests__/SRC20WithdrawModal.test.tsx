import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI, Token } from '@uniswap/sdk';
import SRC20WithdrawModal from '../renderer/pages/main/wallets/tabs/IERC20/Locked/Withdraw/SRC20WithdrawModal';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);
const records = [
  {
    id: 1,
    addr: '0xaccount',
    amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
    lockDay: 30,
    startHeight: 1,
    unlockHeight: 50,
  },
  {
    id: 2,
    addr: '0xaccount',
    amount: CurrencyAmount.ether(JSBI.BigInt('2000000000000000000')),
    lockDay: 30,
    startHeight: 1,
    unlockHeight: 60,
  },
];

const mockFactoryEncode = jest.fn(() => '0xdata');
const mockFactory = {
  address: '0xfactory',
  interface: { encodeFunctionData: mockFactoryEncode },
};
const mockWait = jest.fn(async () => ({ status: 1 }));
const mockProvider = {
  sendTransaction: jest.fn(async () => ({
    hash: '0xwithdraw',
    wait: mockWait,
  })),
};
const mockAddTransaction = jest.fn();

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }),
  });
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: any) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 1700000000,
}));
jest.mock('../renderer/pages/components/ERC20TokenLogoComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSRC20LockFactoryContract: () => mockFactory,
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
jest.mock('../renderer/pages/components/Safescan', () => ({
  __esModule: true,
  default: () => null,
}));

beforeEach(() => {
  mockFactoryEncode.mockClear();
  mockAddTransaction.mockReset();
  mockProvider.sendTransaction.mockClear();
  mockWait.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

test('withdraws the selected ids and reports success', async () => {
  const onWithdrawn = jest.fn();
  render(
    <SRC20WithdrawModal
      token={token}
      record={records[0] as any}
      open
      setOpen={jest.fn()}
      onWithdrawn={onWithdrawn}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));

  await waitFor(() => expect(onWithdrawn).toHaveBeenCalled());
  expect(mockFactoryEncode).toHaveBeenCalledWith('withdrawByID', [
    token.address,
    [1],
  ]);
  expect(screen.getByText('wallet_src20_lock_group_unlocked')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('0xwithdraw')).toBeTruthy());
  expect(mockWait).not.toHaveBeenCalled();
});

test('shows expandable error detail for SRC20 single withdrawal', async () => {
  mockProvider.sendTransaction.mockRejectedValueOnce({
    reason: 'withdraw reverted',
    message: 'detailed SRC20 failure',
  });
  render(
    <SRC20WithdrawModal
      token={token}
      record={records[0] as any}
      open
      setOpen={jest.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() =>
    expect(screen.getByText('withdraw reverted')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('[error_view]'));
  expect(screen.getByText('detailed SRC20 failure')).toBeTruthy();
});
