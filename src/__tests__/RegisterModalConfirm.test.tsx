import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RegisterModalConfirm from '../renderer/pages/main/masternodes/Register/RegisterModal-Confirm';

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
    count: 1,
    source: 'creator-count',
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

const registerParams = {
  registerType: 1,
  address: '0xnode',
  enode: 'enode://abc@1.2.3.4:30303',
  description: 'my masternode',
  incentivePlan: { creator: 100, partner: 0 },
};

const renderModal = () =>
  render(
    <RegisterModalConfirm
      openRegisterModal
      setOpenRegisterModal={jest.fn()}
      registerParams={registerParams}
    />,
  );

test('submits the computed lock days from the hook', async () => {
  renderModal();
  expect(screen.getByText('750 天')).toBeTruthy();
  expect(screen.getByText('（已创建 1 个主节点）')).toBeTruthy();
  fireEvent.click(screen.getByText('wallet_send_status_broadcast'));
  await waitFor(() =>
    expect(mockContract.interface.encodeFunctionData).toHaveBeenCalledWith(
      'register',
      [
        false,
        '0xnode',
        750,
        'enode://abc@1.2.3.4:30303',
        'my masternode',
        100,
        0,
      ],
    ),
  );
});

test('disables broadcasting while the lock days are loading', () => {
  mockLockState = {
    lockDays: undefined,
    count: undefined,
    source: 'creator-count',
    loading: true,
  };
  renderModal();
  expect(
    (screen.getByText('wallet_send_status_broadcast') as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(screen.getByTestId('spin')).toBeTruthy();
});

test('blocks broadcasting when the query fails', () => {
  mockLockState = {
    lockDays: undefined,
    count: undefined,
    source: 'creator-count',
    loading: false,
    error: 'rpc blocked',
  };
  renderModal();
  expect(screen.getByTestId('alert').textContent).toBe('rpc blocked');
  expect(
    (screen.getByText('wallet_send_status_broadcast') as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
