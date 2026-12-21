import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import SafeWithdrawModal from '../renderer/pages/main/wallets/tabs/Locked/withdraws/SafeWithdrawModal';
import SafeWithdrawRewards from '../renderer/pages/main/wallets/tabs/Locked/withdraws/SafeWithdrawRewards';

const record = {
  id: 10,
  addr: '0xaccount',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
  lockDay: 30,
  startHeight: 1,
  unlockHeight: 50,
  recordUseInfo: {
    frozenAddr: '0x0000000000000000000000000000000000000000',
    freezeHeight: 0,
    unfreezeHeight: 0,
    votedAddr: '0x0000000000000000000000000000000000000000',
    voteHeight: 0,
    releaseHeight: 0,
  },
};

const mockContractEncode = jest.fn(() => '0xwithdraw');
const mockContract = {
  address: '0xcontract',
  interface: { encodeFunctionData: mockContractEncode },
};
const mockWait = jest.fn(async () => ({ status: 1 }));
const mockProvider = {
  sendTransaction: jest.fn(async () => ({
    hash: '0xsafehash',
    wait: mockWait,
  })),
  getTransactionCount: jest.fn(async () => 1),
  getGasPrice: jest.fn(async () => '1'),
  estimateGas: jest.fn(async () => '2'),
};
const mockAddTransaction = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => () => []);
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 1700000000,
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

beforeEach(() => {
  mockContractEncode.mockClear();
  mockAddTransaction.mockReset();
  mockProvider.sendTransaction.mockReset();
  mockProvider.sendTransaction.mockImplementation(async () => ({
    hash: '0xsafehash',
    wait: mockWait,
  }));
  mockWait.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

test('aligns SAFE lock record withdrawal and broadcasts without waiting', async () => {
  render(
    <SafeWithdrawModal
      openWithdrawModal
      setOpenWithdrawModal={jest.fn()}
      selectedAccountRecord={record as any}
      accountManagerContract={mockContract as any}
    />,
  );

  expect(screen.getByText('10')).toBeTruthy();
  expect(screen.getByText('wallet_unlocked')).toBeTruthy();
  expect(screen.getByText('1.000000 SAFE')).toBeTruthy();
  expect(screen.queryByText('wallet_send_from')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() => expect(screen.getByText('0xsafehash')).toBeTruthy());
  expect(mockContractEncode).toHaveBeenCalledWith('withdrawByID', [[10]]);
  expect(mockProvider.sendTransaction).toHaveBeenCalledTimes(1);
  expect(mockWait).not.toHaveBeenCalled();
  expect(mockAddTransaction).toHaveBeenCalledWith(
    { to: '0xcontract' },
    expect.objectContaining({ hash: '0xsafehash' }),
    expect.objectContaining({
      withdrawAmount: '1000000000000000000',
    }),
  );
});

test('shows expandable error detail for SAFE single withdrawal', async () => {
  mockProvider.sendTransaction.mockRejectedValueOnce({
    reason: 'withdraw reverted',
    message: 'detailed withdraw failure',
  });
  render(
    <SafeWithdrawModal
      openWithdrawModal
      setOpenWithdrawModal={jest.fn()}
      selectedAccountRecord={record as any}
      accountManagerContract={mockContract as any}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() =>
    expect(screen.getByText('withdraw reverted')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('[error_view]'));
  expect(screen.getByText('detailed withdraw failure')).toBeTruthy();
});

test('uses the dedicated rewards modal for record id 0', async () => {
  const reward = { ...record, id: 0 };
  render(
    <SafeWithdrawRewards
      openWithdrawModal
      setOpenWithdrawModal={jest.fn()}
      selectedAccountRecord={reward as any}
      accountManagerContract={mockContract as any}
    />,
  );
  expect(screen.getByText('wallet_withdraw_rewards_tip')).toBeTruthy();
  expect(screen.queryByText('#0')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() => expect(screen.getByText('0xsafehash')).toBeTruthy());
  expect(mockContractEncode).toHaveBeenCalledWith('withdrawByID', [[0]]);
  expect(mockWait).not.toHaveBeenCalled();
});
