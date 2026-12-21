import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import SafeAddLockDaysModal from '../renderer/pages/main/wallets/tabs/Locked/addLockDays/SafeAddLockDaysModal';

const record = {
  id: 10,
  addr: '0xaccount',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
  lockDay: 30,
  startHeight: 1,
  unlockHeight: 50,
  contractAddress: '0xcontract',
  recordUseInfo: {
    frozenAddr: '0x0000000000000000000000000000000000000000',
    freezeHeight: 0,
    unfreezeHeight: 0,
    votedAddr: '0x0000000000000000000000000000000000000000',
    voteHeight: 0,
    releaseHeight: 0,
  },
};

const mockEncode = jest.fn(() => '0xadd');
const mockContract = {
  address: '0xcontract',
  interface: { encodeFunctionData: mockEncode },
};
const mockWait = jest.fn(async () => ({ status: 1 }));
const mockProvider = {
  sendTransaction: jest.fn(async () => ({
    hash: '0xaddlockhash',
    wait: mockWait,
  })),
};
const mockAddTransaction = jest.fn();
const mockDispatch = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => () => []);
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useAccountManagerContract: () => mockContract,
  useBatchLockOneCentContract: () => undefined,
  useBatchLockTenCentsContract: () => undefined,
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
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));
jest.mock('../renderer/state/assets/actions', () => ({
  assetsAddPendingAccountRecord: (payload: any) => ({
    type: 'ADD_PENDING',
    payload,
  }),
}));
jest.mock('../renderer/state/assets/reducer', () => ({
  toPendingAccountRecordSnapshot: (value: any) => value,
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
  mockEncode.mockClear();
  mockAddTransaction.mockReset();
  mockDispatch.mockReset();
  mockProvider.sendTransaction.mockReset();
  mockProvider.sendTransaction.mockImplementation(async () => ({
    hash: '0xaddlockhash',
    wait: mockWait,
  }));
  mockWait.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

test('renders the add lock days layout and broadcasts by record id', async () => {
  render(
    <SafeAddLockDaysModal
      openAddModal
      setOpenAddModal={jest.fn()}
      selectedAccountRecord={record as any}
    />,
  );

  expect(
    screen.getAllByText('wallet_locked_addLockDay').length,
  ).toBeGreaterThan(0);
  expect(screen.getByText('wallet_locked_accountRecordLockId')).toBeTruthy();
  expect(screen.getByText('wallet_locked_unlockHeight')).toBeTruthy();
  expect(screen.getByText('10')).toBeTruthy();
  expect(screen.getByText('wallet_unlocked')).toBeTruthy();
  expect(screen.getByText('1.000000 SAFE')).toBeTruthy();

  fireEvent.change(
    screen.getByPlaceholderText('enterwallet_locked_addLockDay'),
    { target: { value: '30' } },
  );
  fireEvent.click(screen.getByRole('button', { name: 'wallet_confirm_add' }));

  await waitFor(() => expect(screen.getByText('0xaddlockhash')).toBeTruthy());
  expect(mockEncode).toHaveBeenCalledWith('addLockDay', [10, '30']);
  expect(mockProvider.sendTransaction).toHaveBeenCalledTimes(1);
  expect(mockWait).not.toHaveBeenCalled();
  expect(mockAddTransaction).toHaveBeenCalled();
  expect(mockDispatch).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'ADD_PENDING' }),
  );
});
