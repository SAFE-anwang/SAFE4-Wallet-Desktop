import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { JSBI, Token, TokenAmount } from '@uniswap/sdk';
import SRC20BatchLockModalInput from '../renderer/pages/main/wallets/tabs/IERC20/Locked/Lock/SRC20BatchLockModal-Input';
import SRC20BatchLockModalConfirm from '../renderer/pages/main/wallets/tabs/IERC20/Locked/Lock/SRC20BatchLockModal-Confirm';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

let mockAllowance: TokenAmount | undefined;
let mockBlockNumber = 1;
const mockAddTransaction = jest.fn();
const mockTokenEncode = jest.fn(() => '0xapprove');
const mockFactoryEncode = jest.fn(() => '0xdata');
const mockProvider = {
  sendTransaction: jest.fn(async () => ({
    hash: '0xhash',
    wait: jest.fn(async () => ({ status: 1 })),
  })),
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
  useTranslation: () => ({
    t: (key: string, params?: any) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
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
  useWalletsActiveAccount: () => '0x0000000000000000000000000000000000000002',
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
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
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
    DatePicker: () => <input data-testid="date-picker" />,
    Divider: () => null,
    Input: ({ value, onChange, placeholder, suffix }: any) => (
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        data-suffix={suffix}
      />
    ),
    Row: Box,
    Space: { Compact: Box },
    Typography: { Text: Box },
  };
});

beforeEach(() => {
  mockAllowance = new TokenAmount(token, JSBI.BigInt(0));
  mockBlockNumber = 1;
  mockAddTransaction.mockReset();
  mockTokenEncode.mockClear();
  mockFactoryEncode.mockClear();
  mockProvider.sendTransaction.mockClear();
  (window as any).electron = {
    wallet: {
      signTransaction: jest.fn(async () => ({ signedTx: '0xsigned' })),
    },
  };
});

test('validates and submits batch lock inputs', () => {
  const goNext = jest.fn();
  const { container } = render(
    <SRC20BatchLockModalInput token={token} goNext={goNext} />,
  );
  fireEvent.click(screen.getByText('next'));
  expect(
    screen.getByText('please_enterwallet_batchLock_eachLockAmount'),
  ).toBeTruthy();
  expect(goNext).not.toHaveBeenCalled();

  const inputs = container.querySelectorAll('input');
  fireEvent.change(inputs[0], { target: { value: '1' } });
  fireEvent.change(inputs[1], { target: { value: '2' } });
  fireEvent.click(screen.getByText('next'));

  expect(goNext).toHaveBeenCalledTimes(1);
  expect(goNext.mock.calls[0][0]).toMatchObject({
    perLockAmount: '1',
    lockTimes: 2,
    periodMonth: 1,
    toAddress: '0x0000000000000000000000000000000000000002',
  });
});

test('approves then encodes batchLock with the expected arguments', async () => {
  const onLocked = jest.fn();
  const { rerender } = render(
    <SRC20BatchLockModalConfirm
      token={token}
      perLockAmount="1"
      lockTimes={36}
      startLockMonth="2027-01"
      periodMonth={1}
      toAddress="0x0000000000000000000000000000000000000002"
      close={jest.fn()}
      onLocked={onLocked}
    />,
  );

  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_approve')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_approve'));
  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_approving')).toBeTruthy(),
  );
  expect(screen.queryByText('wallet_src20_lock_action')).toBeNull();

  mockAllowance = new TokenAmount(token, JSBI.BigInt('1000000000000000000000'));
  mockBlockNumber = 2;
  rerender(
    <SRC20BatchLockModalConfirm
      token={token}
      perLockAmount="1"
      lockTimes={36}
      startLockMonth="2027-01"
      periodMonth={1}
      toAddress="0x0000000000000000000000000000000000000002"
      close={jest.fn()}
      onLocked={onLocked}
    />,
  );
  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_action')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_action'));
  await waitFor(() => expect(onLocked).toHaveBeenCalled());

  const calls = mockFactoryEncode.mock.calls as any[];
  const batchCall = calls.find((call) => call[0] === 'batchLock');
  expect(batchCall).toBeTruthy();
  const args = batchCall?.[1] as any[];
  expect(args[0]).toBe(token.address);
  expect(args[1]).toBe('0x0000000000000000000000000000000000000002');
  expect(args[2].toString()).toBe('36000000000000000000');
  expect(args[3]).toBe(36);
  expect(args[4]).toBe(30);
  expect(typeof args[5]).toBe('number');
  expect(args[5]).toBeGreaterThan(0);
});
