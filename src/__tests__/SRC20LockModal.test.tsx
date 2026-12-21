import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { JSBI, Token, TokenAmount } from '@uniswap/sdk';
import SRC20LockModal from '../renderer/pages/main/wallets/tabs/IERC20/Locked/Lock/SRC20LockModal';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

let mockAllowance: TokenAmount | undefined;
let mockBlockNumber = 1;
let mockSendingResponse: any;
const mockAddTransaction = jest.fn();
const mockTokenEncode = jest.fn();
const mockFactoryEncode = jest.fn();
const mockProvider = {
  sendTransaction: jest.fn(async () => mockSendingResponse),
};
const mockTokenContract = {
  address: token.address,
  interface: { encodeFunctionData: mockTokenEncode },
};
const mockFactory = {
  address: '0xfactory',
  interface: { encodeFunctionData: mockFactoryEncode },
};

jest.mock('antd/es/date-picker/locale/zh_CN', () => ({
  __esModule: true,
  default: {},
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: 6666665, provider: mockProvider }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useIERC20Contract: () => mockTokenContract,
  useSRC20LockFactoryContract: () => mockFactory,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
  useTokenBalance: () =>
    new TokenAmount(token, JSBI.BigInt('1000000000000000000000')),
  useTokenAllowanceWithLoadingIndicator: () => [
    { [token.address]: mockAllowance },
    false,
  ],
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
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Alert: ({ message, description }: any) => (
      <div>
        {message}
        {description}
      </div>
    ),
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" onClick={onClick} disabled={disabled}>
        {children}
      </button>
    ),
    Col: Box,
    DatePicker: () => <input />,
    Divider: () => null,
    Input: ({ value, onChange, placeholder }: any) => (
      <input value={value} onChange={onChange} placeholder={placeholder} />
    ),
    Modal: ({ open, title, children }: any) =>
      open ? (
        <div>
          <span>{title}</span>
          {children}
        </div>
      ) : null,
    Row: Box,
    Space: { Compact: Box },
    Tabs: ({ items, onChange }: any) => (
      <div>
        {items?.map((item: any) => (
          <button
            key={item.key}
            type="button"
            disabled={item.disabled}
            onClick={() => onChange?.(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
    ),
    Typography: { Text: Box },
  };
});

beforeEach(() => {
  mockAllowance = new TokenAmount(token, JSBI.BigInt(0));
  mockBlockNumber = 1;
  mockSendingResponse = {
    hash: '0xhash',
    wait: jest.fn(async () => ({ status: 1 })),
  };
  mockAddTransaction.mockReset();
  mockTokenEncode.mockReset();
  mockTokenEncode.mockImplementation((name) => name);
  mockFactoryEncode.mockReset();
  mockFactoryEncode.mockImplementation((name) => name);
  mockProvider.sendTransaction.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

const fillAndNext = () => {
  const inputs = document.querySelectorAll('input');
  fireEvent.change(inputs[0], { target: { value: '100' } });
  fireEvent.change(inputs[1], { target: { value: '30' } });
  fireEvent.click(screen.getByText('next'));
};

test('asks for approval when allowance is insufficient, then locks', async () => {
  const onLocked = jest.fn();
  const { rerender } = render(
    <SRC20LockModal
      token={token}
      open
      setOpen={jest.fn()}
      onLocked={onLocked}
    />,
  );
  fillAndNext();

  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_approve')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_approve'));

  await waitFor(() =>
    expect(mockTokenEncode).toHaveBeenCalledWith('approve', [
      '0xfactory',
      expect.anything(),
    ]),
  );
  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_approving')).toBeTruthy(),
  );
  expect(screen.queryByText('wallet_src20_lock_action')).toBeNull();
  expect(screen.queryByText('wallet_src20_lock_approve')).toBeNull();

  mockAllowance = new TokenAmount(token, JSBI.BigInt('1000000000000000000000'));
  mockBlockNumber = 2;
  rerender(
    <SRC20LockModal
      token={token}
      open
      setOpen={jest.fn()}
      onLocked={onLocked}
    />,
  );

  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_action')).toBeTruthy(),
  );
  expect(screen.queryByText('wallet_src20_lock_approve')).toBeNull();

  fireEvent.click(screen.getByText('wallet_src20_lock_action'));
  await waitFor(() => expect(onLocked).toHaveBeenCalled());
  expect(mockFactoryEncode).toHaveBeenCalledWith('lock', [
    token.address,
    '0xaccount',
    expect.anything(),
    30,
  ]);
  await waitFor(() => expect(screen.getByText('0xhash')).toBeTruthy());
});

test('locks directly when the allowance is already enough', async () => {
  mockAllowance = new TokenAmount(token, JSBI.BigInt('1000000000000000000000'));
  const onLocked = jest.fn();
  render(
    <SRC20LockModal
      token={token}
      open
      setOpen={jest.fn()}
      onLocked={onLocked}
    />,
  );
  fillAndNext();

  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_action')).toBeTruthy(),
  );
  expect(screen.queryByText('wallet_src20_lock_approve')).toBeNull();

  fireEvent.click(screen.getByText('wallet_src20_lock_action'));
  await waitFor(() => expect(onLocked).toHaveBeenCalled());
  expect(mockTokenEncode).not.toHaveBeenCalled();
});

test('rejects an empty amount', () => {
  render(<SRC20LockModal token={token} open setOpen={jest.fn()} />);
  fireEvent.click(screen.getByText('next'));
  expect(screen.getByText('please_enterwallet_lock_amount')).toBeTruthy();
});

test('switches between normal and batch lock tabs', () => {
  render(<SRC20LockModal token={token} open setOpen={jest.fn()} />);
  expect(screen.getByText('wallet_lock_amount')).toBeTruthy();
  fireEvent.click(screen.getByText('wallet_batchLock'));
  expect(screen.getByText('wallet_batchLock_eachLockAmount')).toBeTruthy();
});

test('restores the approve button when approval fails', async () => {
  mockProvider.sendTransaction.mockRejectedValueOnce(new Error('rejected'));
  render(<SRC20LockModal token={token} open setOpen={jest.fn()} />);
  fillAndNext();
  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_approve')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_approve'));

  await waitFor(() => expect(screen.getByText('rejected')).toBeTruthy());
  expect(screen.getByText('wallet_src20_lock_approve')).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_approving')).toBeNull();
});
