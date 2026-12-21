import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import BatchWithdrawModal from '../renderer/pages/main/wallets/tabs/Locked/withdraws/BatchWithdrawModal';

const records = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    addr: '0xaccount',
    amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
    lockDay: 30,
    startHeight: 1,
    unlockHeight: 50,
    contractAddress: '0xcontract',
    recordUseInfo: {
      frozenAddr: '0x0000000000000000000000000000000000000000',
      freezeHeight: 0,
      unfreezeHeight: 0,
      votedAddr: '0x0000000000000000000000000000000000000000',
      voteHeight: 0,
      releaseHeight: 0,
    },
  }));

const mockWithdraw = jest.fn();
const mockContract = { address: '0xcontract' };

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: any) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => () => []);
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 1700000000,
}));
jest.mock('../renderer/pages/components/Safescan', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/components/TokenLogo', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/withdraws/useSafeBatchWithdrawTransaction',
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

test('shows selected records first and then submits each group', async () => {
  mockWithdraw.mockImplementation(
    async (groupRecords: any[]) => `0xhash-${groupRecords[0].id}`,
  );
  render(
    <BatchWithdrawModal
      accountRecords={records(21) as any}
      accountManagerContract={mockContract as any}
      openBatchWithdrawModal
      setOpenBatchWithdrawModal={jest.fn()}
    />,
  );

  expect(screen.getByText('wallet_batch_withdraw SAFE')).toBeTruthy();
  expect(screen.getByText('wallet_locked_accountRecordLockId')).toBeTruthy();
  expect(screen.getByText('wallet_locked_unlockHeight')).toBeTruthy();
  expect(screen.getByText('wallet_send_amount')).toBeTruthy();
  expect(
    screen.getByText(
      'wallet_batch_group_summary:{"count":21,"amount":"21.000000","symbol":"SAFE"}',
    ),
  ).toBeTruthy();
  expect(screen.queryAllByText(/^wallet_batch_group:/)).toHaveLength(0);

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  expect(screen.getAllByText(/^wallet_batch_group:/)).toHaveLength(2);

  await waitFor(() =>
    expect(
      screen.getByText('wallet_batch_progress:{"completed":2,"total":2}'),
    ).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(2);
  expect(
    mockWithdraw.mock.calls.map((call) =>
      call[0].map((record: any) => record.id),
    ),
  ).toEqual([Array.from({ length: 20 }, (_, index) => index + 1), [21]]);
  expect(
    screen.getByRole('button', { name: 'wallet_send_status_close' }),
  ).toBeTruthy();
});

test('stops on failure and continues only unfinished groups', async () => {
  let callCount = 0;
  mockWithdraw.mockImplementation(async () => {
    callCount += 1;
    if (callCount === 2) {
      throw new Error('group failed');
    }
    return `0xhash-${callCount}`;
  });
  render(
    <BatchWithdrawModal
      accountRecords={records(21) as any}
      accountManagerContract={mockContract as any}
      openBatchWithdrawModal
      setOpenBatchWithdrawModal={jest.fn()}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'wallet_withdraw' }));
  await waitFor(() =>
    expect(screen.getByText('wallet_batch_continue')).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByText('wallet_batch_continue'));
  await waitFor(() =>
    expect(
      screen.getByText('wallet_batch_progress:{"completed":2,"total":2}'),
    ).toBeTruthy(),
  );
  expect(mockWithdraw).toHaveBeenCalledTimes(3);
  expect(
    mockWithdraw.mock.calls.map((call) =>
      call[0].map((record: any) => record.id),
    ),
  ).toEqual([Array.from({ length: 20 }, (_, index) => index + 1), [21], [21]]);
});
