import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RemoveVoteModal from '../renderer/pages/main/supernodes/RemoveVoteModal';

const mockEncodeFunctionData = jest.fn();
const mockEstimateTx = jest.fn();
const mockAddTransaction = jest.fn();
const mockSignTransaction = jest.fn();
let mockVoteContract: any;
let mockProvider: any;
let mockIsSN = false;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));
jest.mock('../renderer/pages/main/supernodes/SupernodeBaseInfo', () => ({
  __esModule: true,
  default: ({ supernodeInfo }: any) => (
    <div>
      <span>{supernodeInfo.name}</span>
      <span>{supernodeInfo.addr}</span>
    </div>
  ),
}));
jest.mock('../renderer/pages/components/Safescan', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  '../renderer/pages/main/supernodes/SwitchVote/VotersAccountRecords',
  () => ({
    __esModule: true,
    default: ({ selectAccountRecordIdCallback }: any) => (
      <div>
        <span>records</span>
        <button
          type="button"
          onClick={() => selectAccountRecordIdCallback([7, 8])}
        >
          select
        </button>
      </div>
    ),
  }),
);
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeVoteContract: () => mockVoteContract,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xcreator',
}));
jest.mock('../renderer/state/transactions/hooks', () => ({
  useTransactionAdder: () => mockAddTransaction,
}));
jest.mock('../renderer/hooks/useAddrIsNode', () => ({
  __esModule: true,
  default: () => ({ isSN: mockIsSN }),
}));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ provider: mockProvider, chainId: 6666666 }),
}));
jest.mock('../renderer/utils/EstimateTx', () => ({
  __esModule: true,
  default: (...args: any[]) => mockEstimateTx(...args),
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
    Card: ({ children }: any) => <div>{children}</div>,
    Alert: ({ message }: any) => <div>{message}</div>,
    Typography: { Text: Box },
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" onClick={onClick} disabled={disabled}>
        {children}
      </button>
    ),
  };
});

const supernodeInfo: any = { id: 4, name: 'supernode4', addr: '0xsn' };

beforeEach(() => {
  mockIsSN = false;
  mockEncodeFunctionData.mockReset();
  mockEncodeFunctionData.mockReturnValue('0xremovevote');
  mockEstimateTx.mockReset();
  mockEstimateTx.mockImplementation(async (_account, _chainId, tx) => ({
    ...tx,
    nonce: 1,
    gasPrice: '1',
    gasLimit: '2',
  }));
  mockAddTransaction.mockReset();
  mockSignTransaction.mockReset();
  mockSignTransaction.mockResolvedValue({ signedTx: '0xsigned' });
  mockVoteContract = {
    address: '0xvote',
    interface: { encodeFunctionData: mockEncodeFunctionData },
  };
  mockProvider = {
    sendTransaction: jest.fn(async () => ({ hash: '0xhash' })),
  };
  (window as any).electron = {
    wallet: { signTransaction: mockSignTransaction },
  };
});

const renderModal = () =>
  render(
    <RemoveVoteModal
      supernodeInfo={supernodeInfo}
      openRemoveVoteModal
      setOpenRemoveVoteModal={jest.fn()}
    />,
  );

const confirmButton = () =>
  screen
    .getByText('wallet_supernodes_remove_vote_confirm')
    .closest('button') as HTMLButtonElement;

test('shows the node and a disabled confirm button', () => {
  renderModal();
  expect(screen.getByText('supernode4')).toBeTruthy();
  expect(screen.getByText('0xsn')).toBeTruthy();
  expect(confirmButton().disabled).toBe(true);
});

test('broadcasts removeVoteOrApproval for the selected records', async () => {
  renderModal();
  fireEvent.click(screen.getByText('select'));
  expect(confirmButton().disabled).toBe(false);

  fireEvent.click(confirmButton());
  await waitFor(() =>
    expect(mockProvider.sendTransaction).toHaveBeenCalledWith('0xsigned'),
  );
  expect(mockEncodeFunctionData).toHaveBeenCalledWith('removeVoteOrApproval', [
    [7, 8],
  ]);
  expect(mockEstimateTx).toHaveBeenCalled();
  expect(mockSignTransaction).toHaveBeenCalled();
  expect(mockAddTransaction).toHaveBeenCalledWith(
    { to: '0xvote' },
    { hash: '0xhash' },
    {
      call: {
        from: '0xcreator',
        to: '0xvote',
        input: '0xremovevote',
        value: '0',
      },
    },
  );
  await waitFor(() => expect(screen.getByText('0xhash')).toBeTruthy());
});

test('blocks supernode accounts from removing votes', () => {
  mockIsSN = true;
  renderModal();
  expect(
    screen.getByText('wallet_supernodes_remove_vote_sn_forbidden'),
  ).toBeTruthy();
  fireEvent.click(screen.getByText('select'));
  expect(confirmButton().disabled).toBe(true);
});

test('shows a signing error without broadcasting', async () => {
  mockSignTransaction.mockResolvedValueOnce({ error: { reason: 'rejected' } });
  renderModal();
  fireEvent.click(screen.getByText('select'));
  fireEvent.click(confirmButton());

  await waitFor(() => expect(screen.getByText('rejected')).toBeTruthy());
  expect(mockProvider.sendTransaction).not.toHaveBeenCalled();
});
