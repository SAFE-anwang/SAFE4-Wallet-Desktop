import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import MemberRemoveModal, {
  FAKE_REMOVE_ADD_LOCK_DAYS,
} from '../renderer/pages/components/MemberRemoveModal';

const mockEncodeFunctionData = jest.fn();
const mockEstimateTx = jest.fn();
const mockAddTransaction = jest.fn();
const mockSetTransactionResponse = jest.fn();
const mockSetErr = jest.fn();
const mockSignTransaction = jest.fn();
let mockAccountManagerContract: any;
let mockProvider: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));
jest.mock('../renderer/pages/components/useTransactionResponseRender', () => ({
  __esModule: true,
  default: () => ({
    render: undefined,
    setTransactionResponse: mockSetTransactionResponse,
    setErr: mockSetErr,
  }),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useAccountManagerContract: () => mockAccountManagerContract,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xcreator',
}));
jest.mock('../renderer/state/transactions/hooks', () => ({
  useTransactionAdder: () => mockAddTransaction,
}));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ provider: mockProvider, chainId: 6666666 }),
}));
jest.mock('../renderer/utils/EstimateTx', () => ({
  __esModule: true,
  default: (...args: any[]) => mockEstimateTx(...args),
}));
jest.mock('../renderer/config', () => ({
  Safe4_Business_Config: { Supernode: { Create: { LockAmount: 5000 } } },
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Modal: ({ open, title, children }: any) =>
      open ? (
        <div data-testid="modal">
          <span>{title}</span>
          {children}
        </div>
      ) : null,
    Divider: () => null,
    Row: Box,
    Col: Box,
    Space: Box,
    Alert: ({ message: text }: any) => <div>{text}</div>,
    Progress: ({ percent }: any) => (
      <div data-testid="vote-progress">{percent}</div>
    ),
    Typography: { Text: Box },
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" onClick={onClick} disabled={disabled}>
        {children}
      </button>
    ),
  };
});

const member: any = {
  lockID: 42,
  addr: '0xpartner',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000000')),
};

const voterShare = {
  votes: CurrencyAmount.ether(JSBI.BigInt('100000000000000000000')),
  percent: 12.3456,
};

beforeEach(() => {
  mockEncodeFunctionData.mockReset();
  mockEncodeFunctionData.mockReturnValue('0xaddlockday');
  mockEstimateTx.mockReset();
  mockEstimateTx.mockImplementation(async (_account, _chainId, tx) => ({
    ...tx,
    nonce: 1,
    gasPrice: '1',
    gasLimit: '2',
  }));
  mockAddTransaction.mockReset();
  mockSetTransactionResponse.mockReset();
  mockSetErr.mockReset();
  mockSignTransaction.mockReset();
  mockSignTransaction.mockResolvedValue({ signedTx: '0xsigned' });
  mockAccountManagerContract = {
    address: '0xaccountmanager',
    interface: { encodeFunctionData: mockEncodeFunctionData },
  };
  mockProvider = {
    sendTransaction: jest.fn(async () => ({
      hash: '0xhash',
      data: '0xaddlockday',
    })),
  };
  (window as any).electron = {
    wallet: { signTransaction: mockSignTransaction },
  };
});

const renderModal = (share: any = voterShare) =>
  render(
    <MemberRemoveModal
      open
      member={member}
      voterShare={share}
      onCancel={jest.fn()}
    />,
  );

test('shows the full partner address, lock id, stake, vote share and warning', () => {
  renderModal();
  expect(screen.getByText('wallet_members_partner_address')).toBeTruthy();
  expect(screen.getByText('0xpartner')).toBeTruthy();
  expect(screen.getByText('42')).toBeTruthy();
  expect(screen.getByText('1000.000000 SAFE')).toBeTruthy();
  expect(screen.getByText('12.35%')).toBeTruthy();
  expect(screen.getByText('100.00')).toBeTruthy();
  expect(screen.getByTestId('vote-progress').textContent).toBe('12.3456');
  expect(screen.getByText('wallet_members_remove_stake_warning')).toBeTruthy();
  expect(screen.queryByText('wallet_members_remove_warning')).toBeNull();
  expect(screen.queryByText('0xnode')).toBeNull();
});

test('shows dashes when the partner has no vote share', () => {
  renderModal(null);
  expect(screen.getAllByText('-')).toHaveLength(2);
  expect(screen.getByTestId('vote-progress').textContent).toBe('0');
});

test('broadcasts the fake addLockDay transaction on confirm', async () => {
  renderModal();
  fireEvent.click(screen.getByText('wallet_members_remove_confirm'));

  await waitFor(() =>
    expect(mockProvider.sendTransaction).toHaveBeenCalledWith('0xsigned'),
  );
  expect(mockEncodeFunctionData).toHaveBeenCalledWith('addLockDay', [
    member.lockID,
    FAKE_REMOVE_ADD_LOCK_DAYS,
  ]);
  expect(mockEstimateTx).toHaveBeenCalled();
  expect(mockSignTransaction).toHaveBeenCalled();
  expect(mockSetTransactionResponse).toHaveBeenCalledWith({
    hash: '0xhash',
    data: '0xaddlockday',
  });
  expect(mockAddTransaction).toHaveBeenCalledWith(
    { to: '0xaccountmanager' },
    { hash: '0xhash', data: '0xaddlockday' },
    {
      call: {
        from: '0xcreator',
        to: '0xaccountmanager',
        input: '0xaddlockday',
        value: '0',
      },
    },
  );
  expect(mockSetErr).not.toHaveBeenCalled();
});

test('reports a signing error without broadcasting', async () => {
  mockSignTransaction.mockResolvedValueOnce({ error: { reason: 'rejected' } });
  renderModal();
  fireEvent.click(screen.getByText('wallet_members_remove_confirm'));

  await waitFor(() =>
    expect(mockSetErr).toHaveBeenCalledWith({ reason: 'rejected' }),
  );
  expect(mockProvider.sendTransaction).not.toHaveBeenCalled();
});
