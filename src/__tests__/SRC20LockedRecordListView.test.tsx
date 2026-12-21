import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI, Token } from '@uniswap/sdk';
import SRC20LockedRecordListView from '../renderer/pages/main/wallets/tabs/IERC20/Locked/SRC20LockedRecordListView';
import { SRC20LockRecord } from '../renderer/structs/SRC20Locked';

const token = new Token(
  6666665 as any,
  '0x0000000000000000000000000000000000000001',
  18,
  'TST',
  'Test Token',
);

const record = (id: number, unlockHeight: number): SRC20LockRecord => ({
  id,
  addr: '0xaccount',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
  lockDay: 30,
  startHeight: 1,
  unlockHeight,
});

let mockRecords: SRC20LockRecord[] = [];
const mockOnWithdraw = jest.fn();
const mockOnBatchWithdraw = jest.fn();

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
jest.mock(
  '../renderer/pages/main/wallets/tabs/IERC20/Locked/SRC20LockedRecordRender',
  () => ({
    __esModule: true,
    default: ({ record: cardRecord, available, onWithdraw }: any) => (
      <div data-testid={`card-${cardRecord.id}`}>
        {available ? 'available' : 'locked'}
        <button type="button" onClick={() => onWithdraw?.(cardRecord)}>
          {`withdraw-${cardRecord.id}`}
        </button>
      </div>
    ),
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
  mockRecords = [record(1, 50), record(2, 200), record(3, 4000000)];
  mockOnWithdraw.mockReset();
  mockOnBatchWithdraw.mockReset();
});

test('groups the records and filters all/locked/available', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );

  expect(screen.getByTestId('card-1')).toBeTruthy();
  expect(screen.getByTestId('card-2')).toBeTruthy();
  expect(screen.getByTestId('card-3')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_group_unlocked')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_group_beyond')).toBeTruthy();

  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));
  expect(screen.getByTestId('card-1')).toBeTruthy();
  expect(screen.queryByTestId('card-2')).toBeNull();
  expect(screen.queryByTestId('card-3')).toBeNull();
  expect(
    screen.getByText(
      'wallet_src20_lock_result:{"count":1,"amount":"1.000000","symbol":"TST"}',
    ),
  ).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_select_all')).toBeTruthy();

  fireEvent.click(screen.getByText('wallet_src20_lock_filter_locked'));
  expect(screen.queryByTestId('card-1')).toBeNull();
  expect(screen.getByTestId('card-2')).toBeTruthy();
  expect(screen.getByTestId('card-3')).toBeTruthy();
  expect(
    screen.getByText(
      'wallet_src20_lock_result:{"count":2,"amount":"2.000000","symbol":"TST"}',
    ),
  ).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_select_all')).toBeNull();
  expect(screen.queryByText('wallet_src20_lock_batch_withdraw')).toBeNull();
});

test('selects all available records and batch withdraws them', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));

  fireEvent.click(screen.getByText('wallet_src20_lock_select_all'));
  fireEvent.click(screen.getByText('wallet_src20_lock_batch_withdraw'));

  expect(mockOnBatchWithdraw).toHaveBeenCalledTimes(1);
  expect(
    mockOnBatchWithdraw.mock.calls[0][0].map((item: any) => item.id),
  ).toEqual([1]);
});

test('single withdraw passes the clicked record', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );

  fireEvent.click(screen.getByText('withdraw-2'));
  expect(mockOnWithdraw).toHaveBeenCalledTimes(1);
  expect(mockOnWithdraw.mock.calls[0][0].id).toBe(2);
});

test('selects only the current page of available records', () => {
  mockRecords = Array.from({ length: 45 }, (_, index) => record(index + 1, 50));
  render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));
  fireEvent.click(screen.getByText('wallet_src20_lock_select_all'));
  fireEvent.click(screen.getByText('wallet_src20_lock_batch_withdraw'));

  expect(mockOnBatchWithdraw).toHaveBeenCalledTimes(1);
  expect(mockOnBatchWithdraw.mock.calls[0][0]).toHaveLength(16);
});

test('selects all, shows the selected amount, and clears all selections', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));
  expect(screen.queryByText('wallet_src20_lock_invert')).toBeNull();

  fireEvent.click(screen.getByText('wallet_src20_lock_select_all'));
  expect(
    screen.getByText('wallet_src20_lock_selected:{"selected":1,"total":1}'),
  ).toBeTruthy();
  expect(screen.getByText('1.000000 TST')).toBeTruthy();
  fireEvent.click(screen.getByText('wallet_src20_lock_batch_withdraw'));
  expect(mockOnBatchWithdraw).toHaveBeenCalledTimes(1);
  expect(mockOnBatchWithdraw.mock.calls[0][0]).toHaveLength(1);

  fireEvent.click(screen.getByText('wallet_src20_lock_cancel_all'));
  expect(
    (
      screen
        .getByText('wallet_src20_lock_batch_withdraw')
        .closest('button') as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});

test('limits selected records to 100 and warns', async () => {
  mockRecords = Array.from({ length: 112 }, (_, index) =>
    record(index + 1, 50),
  );
  const view = render(
    <SRC20LockedRecordListView
      token={token}
      records={mockRecords}
      loading={false}
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));

  for (let pageIndex = 0; pageIndex < 7; pageIndex += 1) {
    fireEvent.click(screen.getByText('wallet_src20_lock_select_all'));
    if (pageIndex < 6) {
      const next = view.container.querySelector(
        '.ant-pagination-next button',
      ) as HTMLButtonElement;
      fireEvent.click(next);
    }
  }

  await waitFor(() =>
    expect(screen.getByText('wallet_src20_lock_max_selection')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_batch_withdraw'));
  expect(mockOnBatchWithdraw.mock.calls[0][0]).toHaveLength(100);
});

test('shows filters and progress while the first load has no records', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={[]}
      loading
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );

  expect(screen.getByTestId('progress')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_filter_all')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_filter_locked')).toBeTruthy();
  expect(screen.getByText('wallet_src20_lock_filter_available')).toBeTruthy();
  expect(screen.queryByText('wallet_src20_lock_empty')).toBeNull();
});

test('shows empty for a filter with no matches even while loading', () => {
  render(
    <SRC20LockedRecordListView
      token={token}
      records={[record(2, 200)]}
      loading
      renderProgress={() => <span data-testid="progress" />}
      onWithdraw={mockOnWithdraw}
      onBatchWithdraw={mockOnBatchWithdraw}
    />,
  );
  fireEvent.click(screen.getByText('wallet_src20_lock_filter_available'));

  expect(screen.getByText('wallet_src20_lock_empty')).toBeTruthy();
  expect(screen.getByTestId('progress')).toBeTruthy();
});
