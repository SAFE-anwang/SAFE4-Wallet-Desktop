import { render, screen } from '@testing-library/react';
import { Token } from '@uniswap/sdk';
import SRC20Locked from '../renderer/pages/main/wallets/tabs/IERC20/Locked/SRC20Locked';

let mockHookResult: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 1,
  useTimestamp: () => 1700000000,
}));
jest.mock('../renderer/pages/components/ERC20TokenLogoComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span data-testid="address">{address}</span>,
}));
jest.mock('antd/es/checkbox', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/hooks/useSRC20LockedRecords', () => ({
  __esModule: true,
  default: () => mockHookResult,
}));

// antd Grid subscribes to matchMedia, which jsdom does not implement.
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
  mockHookResult = {
    created: false,
    records: [],
    loading: false,
    refreshing: false,
    Render: () => null,
    refresh: jest.fn(),
  };
});

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

test('renders the lock placeholder and disables the form', () => {
  render(<SRC20Locked token={token} />);
  expect(screen.getByText('wallet_src20_lock_records')).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_pending')).toBeNull();
  expect(screen.queryByText('wallet_src20_lock_nextUnlock')).toBeNull();
  expect(screen.getByText('wallet_src20_lock_not_created')).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_contract_address')).toBeNull();
});

test('shows the lock contract address when it exists', () => {
  mockHookResult = {
    created: true,
    lockAddress: '0xlock',
    records: [],
    loading: false,
    refreshing: false,
    Render: () => null,
    refresh: jest.fn(),
  };
  render(<SRC20Locked token={token} />);
  expect(screen.getByText('wallet_src20_lock_contract_address')).toBeTruthy();
  expect(screen.getByTestId('address').textContent).toBe('0xlock');
});

test('shows filters and progress while loading before creation is known', () => {
  mockHookResult = {
    created: false,
    records: [],
    loading: true,
    refreshing: false,
    Render: () => <span data-testid="progress" />,
    refresh: jest.fn(),
  };
  render(<SRC20Locked token={token} />);

  expect(screen.getByTestId('progress')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_filter_all')).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_not_created')).toBeNull();
});
