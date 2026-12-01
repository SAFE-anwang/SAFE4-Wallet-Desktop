import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AppendModalConfirm from '../renderer/pages/main/masternodes/Append/AppendModal-Confirm';

let mockLockState: any;
let mockContract: any;
let mockProvider: any;
const mockDispatch = jest.fn();
const mockAddTransaction = jest.fn();
const signTransaction = jest.fn(async () => ({ signedTx: '0xsigned' }));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }));
jest.mock('react-redux', () => ({ useDispatch: () => mockDispatch }));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useMasternodeLogicContract: () => mockContract,
}));
jest.mock(
  '../renderer/pages/main/masternodes/Register/useMasternodeLockDays',
  () => ({
    __esModule: true,
    default: () => mockLockState,
  }),
);
jest.mock('../renderer/state/transactions/hooks', () => ({
  useTransactionAdder: () => mockAddTransaction,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xabc',
}));
jest.mock('../renderer/pages/components/useTransactionResponseRender', () => ({
  __esModule: true,
  default: () => ({
    render: undefined,
    setTransactionResponse: jest.fn(),
    setErr: jest.fn(),
  }),
}));
jest.mock('../renderer/pages/components/AddressView', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));
jest.mock('../renderer/utils/EstimateTx', () => ({
  __esModule: true,
  default: async (_account: string, _chainId: number, tx: unknown) => tx,
}));
jest.mock('@ant-design/icons', () => ({
  LockOutlined: () => null,
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Modal: ({ open, children }: any) =>
      open ? <div data-testid="modal">{children}</div> : null,
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ),
    Alert: ({ message }: any) => <div data-testid="alert">{message}</div>,
    Spin: function Spin() {
      return <span data-testid="spin" />;
    },
    Row: Box,
    Col: Box,
    Card: Box,
    Divider: () => null,
    Typography: { Text: Box },
  };
});

beforeEach(() => {
  mockLockState = {
    lockDays: 750,
    count: 3,
    source: 'masternode-founder',
    loading: false,
  };
  mockContract = {
    address: '0xlogic',
    interface: {
      encodeFunctionData: jest.fn(() => '0xdata'),
    },
  };
  mockProvider = {
    sendTransaction: jest.fn(async () => ({
      hash: '0xhash',
      data: '0xdata',
      wait: async () => ({}),
    })),
  };
  mockDispatch.mockClear();
  mockAddTransaction.mockClear();
  signTransaction.mockClear();
  (window as any).electron = { wallet: { signTransaction } };
});

const masternodeInfo = {
  id: 7,
  addr: '0xmn',
  description: 'union masternode',
  founders: [{ lockID: 5 }],
};

const renderModal = () =>
  render(
    <AppendModalConfirm
      openAppendModal
      setOpenAppendModal={jest.fn()}
      masternodeInfo={masternodeInfo as any}
      valueAmount={100}
    />,
  );

test('uses the founder lock days for appendRegister', async () => {
  renderModal();
  expect(screen.getByText('锁仓天数')).toBeTruthy();
  expect(screen.getByText('750 天')).toBeTruthy();
  expect(screen.getByText('（使用主节点创建者的锁仓天数）')).toBeTruthy();
  fireEvent.click(screen.getByText('wallet_send_status_broadcast'));
  await waitFor(() =>
    expect(mockContract.interface.encodeFunctionData).toHaveBeenCalledWith(
      'appendRegister',
      ['0xmn', 750],
    ),
  );
});

test('blocks the broadcast while the lock days are loading', () => {
  mockLockState = {
    lockDays: undefined,
    source: 'masternode-founder',
    loading: true,
  };
  renderModal();
  expect(screen.getByTestId('spin')).toBeTruthy();
  expect(
    (screen.getByText('wallet_send_status_broadcast') as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

test('blocks the broadcast when the founder lock days cannot be read', () => {
  mockLockState = {
    lockDays: undefined,
    source: 'masternode-founder',
    loading: false,
    error: '该主节点没有可用的锁仓记录',
  };
  renderModal();
  expect(screen.getByTestId('alert').textContent).toBe(
    '该主节点没有可用的锁仓记录',
  );
  expect(
    (screen.getByText('wallet_send_status_broadcast') as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
