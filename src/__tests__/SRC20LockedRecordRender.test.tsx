import { render, screen } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import SRC20LockedRecordRender from '../renderer/pages/main/wallets/tabs/IERC20/Locked/SRC20LockedRecordRender';

const record = {
  id: 1,
  addr: '0xaccount',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
  lockDay: 30,
  startHeight: 1,
  unlockHeight: 200,
};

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

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

test('shows an enabled withdraw button for an available record', () => {
  render(
    <SRC20LockedRecordRender
      record={record}
      blockNumber={100}
      timestamp={1700000000}
      symbol="TST"
      available
    />,
  );

  const button = screen.getByText('wallet_withdraw').closest('button');
  expect(button?.disabled).toBe(false);
  expect(screen.getByText('# 1')).toBeTruthy();
  expect(screen.getByText('1.00 TST')).toBeTruthy();
});

test('disables withdraw for a locked record', () => {
  render(
    <SRC20LockedRecordRender
      record={record}
      blockNumber={100}
      timestamp={1700000000}
      symbol="TST"
      available={false}
    />,
  );

  const button = screen.getByText('wallet_withdraw').closest('button');
  expect(button?.disabled).toBe(true);
});
