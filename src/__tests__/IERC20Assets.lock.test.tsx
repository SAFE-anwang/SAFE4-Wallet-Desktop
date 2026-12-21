import { fireEvent, render, screen } from '@testing-library/react';
import { Token } from '@uniswap/sdk';
import IERC20Assets from '../renderer/pages/main/wallets/tabs/IERC20/IERC20Assets';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
  useTokenBalances: () => ({
    '0x0000000000000000000000000000000000000001': { toFixed: () => '1.000000' },
  }),
}));
jest.mock('../renderer/state/transactions/hooks', () => ({
  useWalletTokens: () => [token],
}));
jest.mock('../renderer/state/audit/hooks', () => ({
  useAuditTokenList: () => [],
  useMarketTokenPrices: () => [],
}));
jest.mock('../main/handlers/ERC20TokenSignalHandler', () => ({
  ERC20TokensSignal: 'erc20Tokens',
  ERC20Tokens_Methods: { remove: 'remove' },
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/components/ERC20TokenLogoComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/main/wallets/tabs/IERC20/TokenSendModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  '../renderer/pages/main/wallets/tabs/IERC20/TokenAddModalAndTokenList',
  () => ({
    __esModule: true,
    default: () => null,
  }),
);
jest.mock('../renderer/pages/main/wallets/tabs/IERC20/VIewTokenModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  '../renderer/pages/main/wallets/tabs/IERC20/Locked/SRC20Locked',
  () => ({
    __esModule: true,
    default: ({ token: lockedToken }: any) => (
      <div data-testid="src20-locked">{lockedToken.symbol}</div>
    ),
  }),
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/IERC20/Locked/Lock/SRC20LockModal',
  () => ({
    __esModule: true,
    default: ({ open }: any) =>
      open ? <div data-testid="src20-lock-modal" /> : null,
  }),
);
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Avatar: Box,
    Button: ({ children, onClick }: any) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Card: Box,
    Col: Box,
    Divider: () => null,
    Row: Box,
    Space: Box,
    Typography: { Text: Box },
  };
});

test('opens the SRC20 lock subview and returns to the list', () => {
  render(<IERC20Assets />);
  expect(screen.getByText('add')).toBeTruthy();

  fireEvent.click(screen.getByText('锁仓'));

  expect(screen.getByTestId('src20-locked').textContent).toBe('TST');
  expect(screen.getByText('wallet_src20_asset_contract_address')).toBeTruthy();
  expect(screen.queryByText('add')).toBeNull();

  fireEvent.click(screen.getByText('wallet_src20_lock_action'));
  expect(screen.getByTestId('src20-lock-modal')).toBeTruthy();

  fireEvent.click(screen.getByText('return'));

  expect(screen.getByText('add')).toBeTruthy();
  expect(screen.queryByTestId('src20-locked')).toBeNull();
});
