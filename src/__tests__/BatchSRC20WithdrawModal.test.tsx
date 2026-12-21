import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI, Token } from '@uniswap/sdk';
import BatchSRC20WithdrawModal from '../renderer/pages/main/wallets/tabs/IERC20/Locked/Withdraw/BatchSRC20WithdrawModal';
import { SRC20LockRecord } from '../renderer/structs/SRC20Locked';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

const records = (count: number): SRC20LockRecord[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    addr: '0xaccount',
    amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
    lockDay: 30,
    startHeight: 1,
    unlockHeight: 50,
  }));

const mockWithdraw = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: any) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 1700000000,
}));
jest.mock('../renderer/pages/components/Safescan', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/components/ERC20TokenLogoComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  '../renderer/pages/main/wallets/tabs/IERC20/Locked/Withdraw/useSRC20WithdrawTransaction',
  () => ({
    __esModule: true,
    default: () => ({
      withdraw: (...args: any[]) => mockWithdraw(...args),
    }),
  }),
);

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
  mockWithdraw.mockReset();
});

test('groups twenty records per group and submits in order', async () => {
  mockWithdraw.mockImplementation(async (_token: any, groupRecords: any[]) => {
    return `0xhash-${groupRecords.length}`;
  });
  render(
    <BatchSRC20WithdrawModal
      token={token}
      records={records(21)}
      open
      setOpen={jest.fn()}
    />,
  );

  expect(
    screen.queryAllByText(/^wallet_src20_lock_withdraw_group:/),
  ).toHaveLength(0);
  expect(screen.getByText('wallet_locked_accountRecordLockId')).toBeTruthy();
  expect(screen.getByText('wallet_locked_unlockHeight')).toBeTruthy();
  expect(screen.getByText('wallet_send_amount')).toBeTruthy();
  expect(screen.getByText('1')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  expect(
    screen.getAllByText(/^wallet_src20_lock_withdraw_group:/),
  ).toHaveLength(2);

  await waitFor(() =>
    expect(
      screen.getByText(
        'wallet_src20_lock_withdraw_progress:{"completed":2,"total":2}',
      ),
    ).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(2);
  expect(mockWithdraw.mock.calls.map((call) => call[1].length)).toEqual([
    20, 1,
  ]);
  expect(mockWithdraw.mock.calls[0][2]).toEqual({ waitForReceipt: false });
});

test('stops on failure and continues only the unfinished groups', async () => {
  let callCount = 0;
  mockWithdraw.mockImplementation(async () => {
    callCount += 1;
    if (callCount === 2) {
      throw new Error('group failed');
    }
    return `0xhash-${callCount}`;
  });
  render(
    <BatchSRC20WithdrawModal
      token={token}
      records={records(21)}
      open
      setOpen={jest.fn()}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() =>
    expect(
      screen.getByText('wallet_src20_lock_withdraw_continue'),
    ).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(2);
  expect(callCount).toBe(2);

  const continueButton = screen
    .getByText('wallet_src20_lock_withdraw_continue')
    .closest('button');
  expect(continueButton?.disabled).toBe(false);

  fireEvent.click(screen.getByText('wallet_src20_lock_withdraw_continue'));
  await waitFor(() =>
    expect(
      screen.getByText(
        'wallet_src20_lock_withdraw_progress:{"completed":2,"total":2}',
      ),
    ).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(3);
  expect(mockWithdraw.mock.calls.map((call) => call[1].length)).toEqual([
    20, 1, 1,
  ]);
});
