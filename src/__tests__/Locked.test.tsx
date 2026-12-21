import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import Locked from '../renderer/pages/main/wallets/tabs/Locked/Locked';

let mockAccount = '0xabc';
let mockChainId = 6666665;
let mockBlock = 100;
let mockProvider = {};
let mockNormal: any;
let mockSmall: any;
let mockOneCent: any;
let mockMulticall: any;
let mockRecreateMulticall = false;
let mockSnapshot: any;
let mockSupernodeState: any;
const mockFullSync = jest.fn();
const mockRefresh = jest.fn();
const mockMessageWarning = jest.fn();
let mockPendingIds: number[] = [];
const mockSyncProgress = () => <span data-testid="sync-progress" />;

jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: mockChainId, provider: mockProvider }),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => mockAccount,
  useSafe4Balance: () => ({}),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlock,
  useTimestamp: () => 0,
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => ({
  __esModule: true,
  default: () => mockSupernodeState.addresses,
  useSupernodeAddressesState: () => mockSupernodeState,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useAccountManagerContract: () => mockNormal,
  useBatchLockTenCentsContract: () => mockSmall,
  useBatchLockOneCentContract: () => mockOneCent,
  useMulticallContract: () =>
    mockRecreateMulticall ? { ...mockMulticall } : mockMulticall,
}));
jest.mock('../renderer/state/assets/hooks', () => ({
  PENDING_ACCOUNT_RECORD_TTL: 300000,
  usePendingAccountRecordIds: () => mockPendingIds,
}));
jest.mock('../renderer/hooks/useAccountRecords', () => ({
  __esModule: true,
  AccountRecordUseType: { Total: 'getTotalAmount' },
  default: (options: unknown) => {
    mockFullSync(options);
    return {
      result: mockSnapshot,
      Render: mockSyncProgress,
      refresh: mockRefresh,
    };
  },
}));
jest.mock('../renderer/structs/AccountManager', () => ({
  formatAccountRecord: (value: unknown) => value,
  formatRecordUseInfo: (value: unknown) => value,
}));
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/withdraws/SafeWithdrawModal',
  () =>
    ({
      openWithdrawModal,
      selectedAccountRecord,
      accountManagerContract,
    }: any) =>
      openWithdrawModal ? (
        <span data-testid="withdraw-modal">
          {accountManagerContract.address}:{selectedAccountRecord.id}
        </span>
      ) : null,
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/withdraws/SafeWithdrawRewards',
  () =>
    ({
      openWithdrawModal,
      selectedAccountRecord,
      accountManagerContract,
    }: any) =>
      openWithdrawModal ? (
        <span data-testid="withdraw-modal">
          {accountManagerContract.address}:{selectedAccountRecord.id}
        </span>
      ) : null,
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/withdraws/BatchWithdrawModal',
  () =>
    ({ openBatchWithdrawModal, accountRecords, accountManagerContract }: any) =>
      openBatchWithdrawModal ? (
        <span data-testid="batch-modal">
          {accountManagerContract.address}:
          {accountRecords.map((record: any) => record.id).join(',')}
        </span>
      ) : null,
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/addLockDays/SafeBatchAddLockDaysModal',
  () =>
    ({
      open,
      accountRecords,
      onClose,
      linear,
      presetDays,
      linearPreset,
    }: any) =>
      open ? (
        <div
          data-testid={linear ? 'linear-add-modal' : 'batch-add-modal'}
          data-preset-days={presetDays}
          data-linear-start={linearPreset?.start}
          data-linear-step={linearPreset?.step}
        >
          <span data-testid="batch-ids">
            {accountRecords.map((record: any) => record.id).join(',')}
          </span>
          <span data-testid="batch-heights">
            {accountRecords.map((record: any) => record.unlockHeight).join(',')}
          </span>
          <button type="button" onClick={() => onClose(false)}>
            close-batch
          </button>
          <button type="button" onClick={() => onClose(true)}>
            close-batch-executed
          </button>
        </div>
      ) : null,
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/addLockDays/SafeAddLockDaysModal',
  () =>
    ({ openAddModal, selectedAccountRecord }: any) =>
      openAddModal ? (
        <span data-testid="add-modal">
          {selectedAccountRecord.contractAddress}:{selectedAccountRecord.id}
        </span>
      ) : null,
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/AccountRecordRender',
  () => ({
    __esModule: true,
    AccountRecordRenderType: { Simple: 2, Small: 3 },
    default: ({ accountRecord, actions, checkedAccountRecordIds }: any) => (
      <div>
        <span data-testid="record">{accountRecord.id}</span>
        <button onClick={() => actions.addLockDay(accountRecord)}>
          add-{accountRecord.id}
        </button>
        <button onClick={() => actions.withdraw(accountRecord)}>
          withdraw-{accountRecord.id}
        </button>
        {actions.checked && (
          <button
            data-checked={String(
              Boolean(checkedAccountRecordIds?.includes(accountRecord.id)),
            )}
            onClick={() => actions.checked(accountRecord)}
          >
            check-{accountRecord.id}
          </button>
        )}
      </div>
    ),
  }),
);
jest.mock('antd/es/checkbox', () => ({
  __esModule: true,
  default: ({ checked, indeterminate, onClick, onChange, children }: any) => (
    <button
      type="button"
      data-testid="checkbox"
      data-checked={String(Boolean(checked))}
      data-indeterminate={String(Boolean(indeterminate))}
      onClick={() => {
        const event = { target: { checked: !checked } };
        if (onChange) onChange(event);
        if (onClick) onClick(event);
      }}
    >
      {children ?? 'select-all'}
    </button>
  ),
}));
jest.mock('@ant-design/icons', () => ({
  AppstoreFilled: () => null,
  HolderOutlined: () => null,
}));
jest.mock('antd', () => {
  const React = require('react');
  const Box = ({ children }: any) => <div>{children}</div>;
  const List: any = ({ dataSource, renderItem, pagination, loading }: any) => (
    <div>
      {pagination && pagination !== false && (
        <>
          <span data-testid="page">
            {pagination.current}/{pagination.total}/{pagination.pageSize}
          </span>
          <button onClick={() => pagination.onChange(2, pagination.pageSize)}>
            next
          </button>
          <button onClick={() => pagination.onChange(1, 80)}>size80</button>
        </>
      )}
      {loading !== undefined && (
        <span data-testid="loading">{String(loading)}</span>
      )}
      {dataSource.map((record: any) => (
        <React.Fragment key={record.id}>{renderItem(record)}</React.Fragment>
      ))}
    </div>
  );
  List.Item = Box;
  return {
    Row: Box,
    Col: Box,
    Space: Box,
    Divider: ({ type }: any) => (
      <hr data-testid={type === 'vertical' ? 'vertical-divider' : 'divider'} />
    ),
    Timeline: ({ items }: any) => (
      <div data-testid="timeline">
        {items.map((item: any) => (
          <div key={item.key} data-testid="timeline-group">
            {item.children}
          </div>
        ))}
      </div>
    ),
    Empty: ({ description }: any) => (
      <div data-testid="empty">{description}</div>
    ),
    Pagination: ({ current, pageSize, total, onChange }: any) => (
      <div data-testid="pagination" data-current={current}>
        {Array.from(
          { length: Math.max(1, Math.ceil(total / pageSize)) },
          (_, i) => (
            <button key={i} type="button" onClick={() => onChange(i + 1)}>
              page-{i + 1}
            </button>
          ),
        )}
      </div>
    ),
    Statistic: () => null,
    Card: ({ title, children }: any) => (
      <div>
        {title}
        {children}
      </div>
    ),
    Typography: { Text: Box },
    message: { warning: (...args: any[]) => mockMessageWarning(...args) },
    Button: ({ children, onClick, disabled }: any) => (
      <button disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ),
    Alert: ({ message }: any) => <div>{message}</div>,
    List,
    Select: ({ options, onChange }: any) => (
      <div>
        {options
          .flatMap((group: any) => group.options)
          .map((o: any) => (
            <button key={o.value} onClick={() => onChange(o.value)}>
              {o.value}
            </button>
          ))}
      </div>
    ),
    Radio: {
      Group: ({ options, value, onChange }: any) => (
        <div>
          {options.map((o: any) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={o.value === value}
              disabled={o.disabled}
              onClick={() => onChange({ target: { value: o.value } })}
            >
              {o.label}
            </button>
          ))}
        </div>
      ),
    },
    Input: {
      Search: ({ value, onChange, onSearch }: any) => (
        <input
          aria-label="ID"
          value={value}
          onChange={onChange}
          onKeyDown={(event: any) => {
            if (event.key === 'Enter') onSearch(value);
          }}
        />
      ),
    },
  };
});

test.each([
  ['全部', 'getTotalAmount'],
  ['仅显示可提现', 'getAvailableAmount'],
])(
  'retains %s records while refreshing a new block and after a failed refresh',
  async (mode, countMethod) => {
    const { rerender } = render(<Locked />);
    await waitFor(() => expect(ids()[0]).toBe(90));
    if (mode === '仅显示可提现') {
      fireEvent.click(screen.getByText(mode));
      await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
    }
    const previousIds = ids();
    const previousPagination = screen.getByTestId('page').textContent;
    let resolveCount: (value: unknown) => void = () => {};
    mockNormal.callStatic[countMethod].mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCount = resolve;
      }),
    );
    mockNormal.callStatic.getAvailableIDs.mockResolvedValue([1, 2]);
    mockBlock++;
    rerender(<Locked />);

    // Silent refresh: no spinner, old rows stay until the new data arrives.
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(ids()).toEqual(previousIds);
    expect(screen.getByTestId('page').textContent).toBe(previousPagination);

    await act(async () => {
      resolveCount([0, { toNumber: () => 2 }]);
    });
    await waitFor(() => expect(ids()).toEqual([2, 1]));
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(screen.getByTestId('page').textContent).toBe('1/2/40');

    mockNormal.callStatic[countMethod].mockRejectedValueOnce(
      new Error('RPC unavailable'),
    );
    mockBlock++;
    rerender(<Locked />);
    await waitFor(() =>
      expect(screen.getByText('网络异常，通过合约加载数据失败')).toBeTruthy(),
    );
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(ids()).toEqual([2, 1]);
    expect(screen.getByTestId('page').textContent).toBe('1/2/40');

    mockNormal.callStatic[countMethod].mockResolvedValueOnce([
      0,
      { toNumber: () => 0 },
    ]);
    mockBlock++;
    rerender(<Locked />);
    await waitFor(() => expect(ids()).toEqual([]));
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(screen.getByTestId('page').textContent).toBe('1/0/40');
  },
);

function contract(address: string) {
  return {
    address,
    callStatic: {
      getTotalAmount: jest.fn().mockResolvedValue([0, { toNumber: () => 90 }]),
      getAvailableAmount: jest
        .fn()
        .mockResolvedValue([0, { toNumber: () => 3 }]),
      getTotalIDs: jest.fn(async (_account, start, count) =>
        Array.from({ length: count }, (_, i) => start + i + 1),
      ),
      getAvailableIDs: jest.fn().mockResolvedValue([4, 7, 10]),
      getRecord0: jest.fn().mockRejectedValue(new Error('no reward')),
    },
    interface: {
      encodeFunctionData: (fn: string, params: number[]) => ({ fn, params }),
      decodeFunctionResult: (_fn: string, raw: unknown) => [raw],
    },
  };
}

beforeEach(() => {
  mockRecreateMulticall = false;
  mockAccount = '0xabc';
  mockChainId = 6666665;
  mockBlock = 100;
  mockProvider = {};
  mockFullSync.mockClear();
  mockRefresh.mockClear();
  mockMessageWarning.mockClear();
  mockPendingIds = [];
  mockSupernodeState = { addresses: [], loading: false, ready: true };
  mockNormal = contract('normal');
  mockSmall = contract('small');
  mockOneCent = contract('one-cent');
  mockSnapshot = {
    accountRecords: Array.from({ length: 81 }, (_, i) => ({
      id: i + 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 1000 + i,
    })),
    loading: false,
  };
  mockMulticall = {
    address: 'multicall',
    callStatic: {
      aggregate: jest.fn(async (calls: any[]) => ({
        returnData: calls.map(([, call]) =>
          call.fn === 'getRecordByID'
            ? { id: call.params[0], addr: mockAccount }
            : {},
        ),
      })),
    },
  };
});

const ids = () =>
  screen.queryAllByTestId('record').map((node) => Number(node.textContent));

test.each([
  ['全部', 'getTotalAmount', 'getTotalIDs'],
  ['仅显示可提现', 'getAvailableAmount', 'getAvailableIDs'],
])(
  'refreshes %s on query changes and every-page block updates',
  async (mode, countMethod, idsMethod) => {
    mockRecreateMulticall = true;
    mockNormal.callStatic.getAvailableAmount.mockResolvedValue([
      0,
      { toNumber: () => 90 },
    ]);
    mockNormal.callStatic.getAvailableIDs.mockImplementation(
      mockNormal.callStatic.getTotalIDs.getMockImplementation(),
    );
    const { rerender } = render(<Locked />);
    await waitFor(() => expect(ids()[0]).toBe(90));
    if (mode === '仅显示可提现') {
      fireEvent.click(screen.getByText(mode));
      await waitFor(() =>
        expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(1),
      );
    }
    await waitFor(() =>
      expect(screen.getByTestId('loading').textContent).toBe('false'),
    );
    rerender(<Locked />);
    expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(1);

    mockBlock++;
    rerender(<Locked />);
    await waitFor(() =>
      expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(2),
    );
    await waitFor(() =>
      expect(screen.getByTestId('loading').textContent).toBe('false'),
    );
    rerender(<Locked />);
    expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByText('next'));
    await waitFor(() => expect(ids()[0]).toBe(50));
    expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(3);
    mockBlock++;
    mockNormal = { ...mockNormal };
    rerender(<Locked />);
    await waitFor(() =>
      expect(mockNormal.callStatic[countMethod]).toHaveBeenCalledTimes(4),
    );
    expect(screen.getByTestId('page').textContent).toBe('2/90/40');
    expect(screen.getByTestId('loading').textContent).toBe('false');

    mockAccount = '0xdef';
    rerender(<Locked />);
    await waitFor(() =>
      expect(mockNormal.callStatic[idsMethod]).toHaveBeenLastCalledWith(
        '0xdef',
        50,
        40,
      ),
    );
    expect(screen.getByTestId('page').textContent).toBe('1/90/40');
  },
);

test('all and available use reverse contract pages while conditional renders the complete local snapshot', async () => {
  render(<Locked />);
  await waitFor(() => expect(ids()[0]).toBe(90));
  expect(mockNormal.callStatic.getTotalIDs).toHaveBeenLastCalledWith(
    '0xabc',
    50,
    40,
  );
  expect(mockFullSync).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('next'));
  await waitFor(() => expect(ids()[0]).toBe(50));
  expect(mockNormal.callStatic.getTotalIDs).toHaveBeenLastCalledWith(
    '0xabc',
    10,
    40,
  );
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  expect(mockNormal.callStatic.getAvailableIDs).toHaveBeenLastCalledWith(
    '0xabc',
    0,
    3,
  );
  fireEvent.click(screen.getByText('条件筛选'));
  await waitFor(() => expect(ids()[0]).toBe(1));
  const requests = mockNormal.callStatic.getTotalIDs.mock.calls.length;
  expect(ids().length).toBe(16);
  expect(screen.queryByTestId('page')).toBeNull();
  expect(screen.queryByText('next')).toBeNull();
  expect(mockNormal.callStatic.getTotalIDs).toHaveBeenCalledTimes(requests);
  expect(mockFullSync).toHaveBeenLastCalledWith({
    type: 'getTotalAmount',
    contract: mockNormal,
  });
  fireEvent.click(screen.getByText('ten_cents'));
  await waitFor(() => expect(ids()[0]).toBe(1));
  expect((screen.getByText('条件筛选') as HTMLButtonElement).disabled).toBe(
    false,
  );
  expect(mockFullSync).toHaveBeenLastCalledWith({
    type: 'getTotalAmount',
    contract: mockSmall,
  });
});

test('page size and search reset to page one, then account switches clear the ID', async () => {
  const { rerender } = render(<Locked />);
  await waitFor(() => expect(ids()[0]).toBe(90));
  fireEvent.click(screen.getByText('next'));
  await waitFor(() => expect(ids()[0]).toBe(50));
  fireEvent.click(screen.getByText('size80'));
  await waitFor(() => expect(ids().length).toBe(80));
  expect(mockNormal.callStatic.getTotalIDs).toHaveBeenLastCalledWith(
    '0xabc',
    10,
    80,
  );
  fireEvent.change(screen.getByLabelText('ID'), { target: { value: '8' } });
  fireEvent.keyDown(screen.getByLabelText('ID'), { key: 'Enter' });
  await waitFor(() => expect(ids()).toEqual([8]));
  mockAccount = '0xdef';
  rerender(<Locked />);
  await waitFor(() =>
    expect(mockNormal.callStatic.getTotalIDs).toHaveBeenLastCalledWith(
      '0xdef',
      50,
      40,
    ),
  );
  expect((screen.getByLabelText('ID') as HTMLInputElement).value).toBe('');
});

test('a late old page cannot replace the newly selected mode', async () => {
  let resolveOld: (value: number[]) => void = () => {};
  mockNormal.callStatic.getTotalIDs.mockReturnValue(
    new Promise((resolve) => {
      resolveOld = resolve;
    }),
  );
  render(<Locked />);
  await waitFor(() =>
    expect(mockNormal.callStatic.getTotalIDs).toHaveBeenCalled(),
  );
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  await act(async () => {
    resolveOld([99]);
  });
  expect(ids()).toEqual([10, 7, 4]);
});

test('only available selection opens batch withdrawal for the current contract and switches close all actions', async () => {
  const { rerender } = render(<Locked />);
  await waitFor(() => expect(ids()[0]).toBe(90));
  fireEvent.click(screen.getByText('add-90'));
  expect(screen.getByTestId('add-modal').textContent).toBe('normal:90');
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  expect(screen.queryByTestId('add-modal')).toBeNull();
  fireEvent.click(screen.getByText('check-10'));
  fireEvent.click(screen.getByText('wallet_batch_withdraw'));
  expect(screen.getByTestId('batch-modal').textContent).toBe('normal:10');
  fireEvent.click(screen.getByText('ten_cents'));
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  expect(screen.queryByTestId('batch-modal')).toBeNull();
  expect(
    (screen.getByText('wallet_batch_withdraw') as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByText('withdraw-10'));
  expect(screen.getByTestId('withdraw-modal').textContent).toBe('small:10');
  mockProvider = {};
  rerender(<Locked />);
  expect(screen.queryByTestId('withdraw-modal')).toBeNull();
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  fireEvent.click(screen.getByText('wallet_batch_select_all'));
  fireEvent.click(screen.getByText('wallet_batch_withdraw'));
  expect(screen.getByTestId('batch-modal').textContent).toBe('small:10,7,4');
  mockChainId = 6666666;
  rerender(<Locked />);
  expect(screen.queryByTestId('batch-modal')).toBeNull();
});

test('conditional single actions validate record ownership and contract', async () => {
  mockSnapshot.accountRecords = [
    { id: 3, addr: '0xother', contractAddress: 'normal' },
    { id: 2, addr: mockAccount, contractAddress: 'small' },
    { id: 1, addr: mockAccount, contractAddress: 'normal' },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('withdraw-3'));
  expect(screen.queryByTestId('withdraw-modal')).toBeNull();
  fireEvent.click(screen.getByText('add-2'));
  expect(screen.queryByTestId('add-modal')).toBeNull();
  fireEvent.click(screen.getByText('withdraw-1'));
  expect(screen.getByTestId('withdraw-modal').textContent).toBe('normal:1');
});

test('new blocks keep the mode mounted and preserve the last reward on loading and failure', async () => {
  const amount = { toFixed: () => '1.000000', greaterThan: () => true };
  mockNormal.callStatic.getRecord0.mockResolvedValue({
    id: 0,
    addr: mockAccount,
    amount,
  });
  const { rerender } = render(<Locked />);
  await waitFor(() =>
    expect(screen.getByText('挖矿奖励: 1.000000 SAFE')).toBeTruthy(),
  );
  fireEvent.click(screen.getByText('提现'));
  expect(screen.getByTestId('withdraw-modal').textContent).toBe('normal:0');
  mockNormal.callStatic.getRecord0.mockRejectedValueOnce(
    new Error('reward unavailable'),
  );
  mockBlock++;
  rerender(<Locked />);
  await waitFor(() =>
    expect(screen.getByTestId('loading').textContent).toBe('false'),
  );
  expect(screen.getByTestId('withdraw-modal').textContent).toBe('normal:0');
  expect(screen.getByText('挖矿奖励: 1.000000 SAFE')).toBeTruthy();
  fireEvent.click(screen.getByText('next'));
  await waitFor(() => expect(ids()[0]).toBe(50));
  const requests = mockNormal.callStatic.getTotalAmount.mock.calls.length;
  mockBlock++;
  rerender(<Locked />);
  await waitFor(() =>
    expect(mockNormal.callStatic.getTotalAmount).toHaveBeenCalledTimes(
      requests + 1,
    ),
  );
  expect(screen.getByTestId('loading').textContent).toBe('false');
  mockAccount = '0xdef';
  mockNormal.callStatic.getRecord0.mockReturnValue(new Promise(() => {}));
  rerender(<Locked />);
  expect(screen.queryByTestId('withdraw-modal')).toBeNull();
  expect(screen.queryByText('挖矿奖励: 1.000000 SAFE')).toBeNull();
});

test('available selection spans pages and keeps the batch snapshot', async () => {
  mockNormal.callStatic.getAvailableAmount.mockResolvedValue([
    0,
    { toNumber: () => 45 },
  ]);
  mockNormal.callStatic.getAvailableIDs.mockImplementation(
    async (_account: string, start: number, count: number) =>
      Array.from({ length: count }, (_, index) => start + index + 1),
  );
  render(<Locked />);
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids().length).toBe(40));
  fireEvent.click(screen.getByText('wallet_batch_select_all'));
  fireEvent.click(screen.getByText('next'));
  await waitFor(() => expect(ids().length).toBe(5));
  fireEvent.click(screen.getByText('wallet_batch_select_all'));
  fireEvent.click(screen.getByText('wallet_batch_withdraw'));
  expect(screen.getByTestId('batch-modal').textContent?.split(',').length).toBe(
    45,
  );
});

test('available selection caps at 100 and warns when a page exceeds the limit', async () => {
  mockNormal.callStatic.getAvailableAmount.mockResolvedValue([
    0,
    { toNumber: () => 101 },
  ]);
  mockNormal.callStatic.getAvailableIDs.mockImplementation(
    async (_account: string, start: number, count: number) =>
      Array.from({ length: count }, (_, index) => start + index + 1),
  );
  render(<Locked />);
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids().length).toBe(40));
  fireEvent.click(screen.getByText('size80'));
  await waitFor(() => expect(ids().length).toBe(80));
  fireEvent.click(screen.getByText('wallet_batch_select_all'));
  fireEvent.click(screen.getByText('next'));
  await waitFor(() => expect(ids().length).toBe(21));
  fireEvent.click(screen.getByText('wallet_batch_select_all'));
  expect(mockMessageWarning).toHaveBeenCalled();
  fireEvent.click(screen.getByText('wallet_batch_withdraw'));
  expect(screen.getByTestId('batch-modal').textContent?.split(',').length).toBe(
    100,
  );
});

test('a block refresh retains an open batch operation snapshot while clearing the new page selection', async () => {
  const { rerender } = render(<Locked />);
  fireEvent.click(screen.getByText('仅显示可提现'));
  await waitFor(() => expect(ids()).toEqual([10, 7, 4]));
  fireEvent.click(screen.getByText('check-10'));
  fireEvent.click(screen.getByText('wallet_batch_withdraw'));
  expect(screen.getByTestId('batch-modal').textContent).toBe('normal:10');
  mockNormal.callStatic.getAvailableAmount.mockResolvedValue([
    0,
    { toNumber: () => 2 },
  ]);
  mockNormal.callStatic.getAvailableIDs.mockResolvedValue([11, 12]);
  mockBlock++;
  rerender(<Locked />);
  await waitFor(() => expect(ids()).toEqual([12, 11]));
  expect(screen.getByTestId('batch-modal').textContent).toBe('normal:10');
  expect(
    (screen.getByText('wallet_batch_withdraw') as HTMLButtonElement).disabled,
  ).toBe(true);
});

test.each([
  ['normal', 'normal'],
  ['ten_cents', 'small'],
  ['one_cent', 'one-cent'],
])(
  'conditional mode uses %s for the complete list and single-record actions',
  async (selection, address) => {
    mockSnapshot.accountRecords = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      addr: mockAccount,
      contractAddress: address,
      unlockHeight: 2000 + i,
    }));
    render(<Locked />);
    fireEvent.click(screen.getByText('条件筛选'));
    fireEvent.click(screen.getByText(selection));
    await waitFor(() => expect(ids()[0]).toBe(1));
    const selected =
      selection === 'normal'
        ? mockNormal
        : selection === 'ten_cents'
          ? mockSmall
          : mockOneCent;
    expect(mockFullSync).toHaveBeenLastCalledWith({
      type: 'getTotalAmount',
      contract: selected,
    });
    expect(ids().length).toBe(16);
    fireEvent.click(screen.getByText('page-2'));
    expect(ids()).toEqual([17, 18, 19, 20]);
    fireEvent.click(screen.getByText('withdraw-20'));
    expect(screen.getByTestId('withdraw-modal').textContent).toBe(
      `${address}:20`,
    );
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.queryByText('next')).toBeNull();
    expect(selected.callStatic.getTotalIDs).not.toHaveBeenCalled();
    expect(selected.callStatic.getAvailableIDs).not.toHaveBeenCalled();
    expect((screen.getByText('条件筛选') as HTMLButtonElement).disabled).toBe(
      false,
    );
  },
);

const emptyAddress = '0x0000000000000000000000000000000000000000';
const usageRecord = (
  id: number,
  frozenAddr = emptyAddress,
  votedAddr = emptyAddress,
  unlockHeight = 1000 + id,
) => ({
  id,
  addr: mockAccount,
  contractAddress: 'normal',
  unlockHeight,
  recordUseInfo: {
    frozenAddr,
    votedAddr,
    freezeHeight: 9999,
    releaseHeight: 9999,
  },
});

test('usage classes are exclusive, node ownership wins over votes, and changing class closes the old selection', () => {
  mockSupernodeState.addresses = ['0xAbCd'];
  mockSnapshot.accountRecords = [
    usageRecord(1),
    usageRecord(2, '', '0xvote'),
    usageRecord(3, '0xABCD', '0xvote'),
    usageRecord(4, '0xother', '0xvote'),
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(ids()).toEqual([1]);
  const progress = screen.getByTestId('sync-progress');
  const divider = screen.getByTestId('vertical-divider');
  const unused = screen.getByText('未使用');
  ['未使用', '投票锁仓', '超级节点锁仓', '主节点锁仓'].forEach((label) => {
    expect(screen.getByText(label)).toBeTruthy();
  });
  expect(progress.compareDocumentPosition(divider)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(divider.compareDocumentPosition(unused)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(unused.getAttribute('aria-pressed')).toBe('true');
  expect((screen.getByText('投票锁仓') as HTMLButtonElement).disabled).toBe(
    false,
  );
  fireEvent.click(screen.getByText('withdraw-1'));
  expect(screen.getByTestId('withdraw-modal').textContent).toBe('normal:1');
  fireEvent.click(screen.getByText('投票锁仓'));
  expect(ids()).toEqual([2]);
  expect(screen.queryByTestId('withdraw-modal')).toBeNull();
  fireEvent.click(screen.getByText('超级节点锁仓'));
  expect(ids()).toEqual([3]);
  fireEvent.click(screen.getByText('主节点锁仓'));
  expect(ids()).toEqual([4]);
});

test('streamed batches update usage totals without pagination and keep loading for an empty in-progress class', () => {
  mockSnapshot.accountRecords = [];
  mockSnapshot.loading = true;
  const { rerender } = render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('投票锁仓'));
  expect(screen.getByTestId('loading').textContent).toBe('true');
  mockSnapshot = {
    accountRecords: [usageRecord(1, '', '0xvote'), usageRecord(2)],
    loading: true,
  };
  rerender(<Locked />);
  expect(ids()).toEqual([1]);
  expect(screen.queryByTestId('page')).toBeNull();
  expect(screen.queryByTestId('loading')).toBeNull();
  mockSnapshot = {
    accountRecords: Array.from({ length: 81 }, (_, i) =>
      usageRecord(i + 1, '', '0xvote'),
    ),
    loading: true,
  };
  rerender(<Locked />);
  expect(ids().length).toBe(16);
  expect(ids()[0]).toBe(1);
  fireEvent.click(screen.getByText('未使用'));
  expect(ids()).toEqual([]);
  expect(screen.getByTestId('loading').textContent).toBe('true');
  mockSnapshot = { ...mockSnapshot, loading: false };
  rerender(<Locked />);
  expect(screen.queryByTestId('loading')).toBeNull();
});

test('frozen records wait for the first complete node snapshot and show errors without guessing masternodes', () => {
  mockSnapshot.accountRecords = [usageRecord(1), usageRecord(2, '0xnode')];
  mockSupernodeState = { addresses: [], loading: true, ready: false };
  const { rerender } = render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(ids()).toEqual([1]);
  expect(screen.queryByTestId('loading')).toBeNull();
  fireEvent.click(screen.getByText('主节点锁仓'));
  expect(ids()).toEqual([]);
  expect(screen.getByTestId('loading').textContent).toBe('true');
  mockSupernodeState = {
    addresses: [],
    loading: false,
    ready: false,
    error: 'Nodes unavailable',
  };
  rerender(<Locked />);
  expect(ids()).toEqual([]);
  expect(screen.queryByTestId('loading')).toBeNull();
  expect(screen.getByText('网络异常，通过合约加载数据失败')).toBeTruthy();
  mockSupernodeState = { addresses: [], loading: false, ready: true };
  rerender(<Locked />);
  expect(ids()).toEqual([2]);
});

test.each(['ten_cents', 'one_cent'])(
  'small contract %s keeps the unused filter and disables node and vote classes',
  (selection) => {
    mockSupernodeState = { addresses: [], loading: true, ready: false };
    const { rerender } = render(<Locked />);
    fireEvent.click(screen.getByText('条件筛选'));
    fireEvent.click(screen.getByText(selection));
    expect(ids().length).toBe(16);
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.getByText('未使用').getAttribute('aria-pressed')).toBe(
      'true',
    );
    ['投票锁仓', '超级节点锁仓', '主节点锁仓'].forEach((label) => {
      expect((screen.getByText(label) as HTMLButtonElement).disabled).toBe(
        true,
      );
    });
    fireEvent.click(screen.getByText('投票锁仓'));
    expect(ids().length).toBe(16);
    expect(screen.queryByTestId('loading')).toBeNull();
    fireEvent.click(screen.getByText('主节点锁仓'));
    expect(ids().length).toBe(16);
    expect(screen.queryByTestId('loading')).toBeNull();
    mockSupernodeState = {
      addresses: [],
      loading: false,
      ready: false,
      error: 'Nodes unavailable',
    };
    rerender(<Locked />);
    expect(screen.queryByText('Nodes unavailable')).toBeNull();
  },
);

test('ordinary and voted classes remain usable when node membership fails', () => {
  mockSnapshot.accountRecords = [usageRecord(1), usageRecord(2, '', '0xvote')];
  mockSupernodeState = {
    addresses: [],
    loading: false,
    ready: false,
    error: 'Nodes unavailable',
  };
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(ids()).toEqual([1]);
  fireEvent.click(screen.getByText('投票锁仓'));
  expect(ids()).toEqual([2]);
  expect(screen.queryByTestId('loading')).toBeNull();
  expect(screen.queryByText('Nodes unavailable')).toBeNull();
});

const amountOf = (wei: string) => CurrencyAmount.ether(JSBI.BigInt(wei));

test('conditional list is ordered by unlock height and grouped by month in a timeline', () => {
  mockSnapshot.accountRecords = [
    {
      id: 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 2000,
      amount: amountOf('2000000000000000000'),
    },
    {
      id: 2,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 90000,
      amount: amountOf('3000000000000000000'),
    },
    {
      id: 3,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 50,
      amount: amountOf('1000000000000000000'),
    },
    {
      id: 4,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 3000,
      amount: amountOf('4000000000000000000'),
    },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(screen.queryByTestId('page')).toBeNull();
  const groups = screen.getAllByTestId('timeline-group');
  expect(groups).toHaveLength(3);
  expect(groups[0].textContent).toContain('已解锁');
  expect(groups[0].textContent).toContain('1 笔');
  expect(groups[0].textContent).toContain('1.000000 SAFE');
  expect(groups[1].textContent).toContain('1970-01');
  expect(groups[1].textContent).toContain('2 笔');
  expect(groups[1].textContent).toContain('6.000000 SAFE');
  expect(groups[2].textContent).toContain('1970-02');
  expect(ids()).toEqual([3, 1, 4, 2]);
});

test('conditional timeline shows an empty state when no record matches the filter', () => {
  mockSnapshot.accountRecords = [];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(screen.getByTestId('empty')).toBeTruthy();
  expect(screen.queryByTestId('timeline')).toBeNull();
});

test('paginated modes keep the plain list without timeline grouping', async () => {
  render(<Locked />);
  await waitFor(() => expect(ids()[0]).toBe(90));
  expect(screen.queryByTestId('timeline')).toBeNull();
  expect(screen.getByTestId('page')).toBeTruthy();
});

test('conditional timeline paginates every group by 16 records', () => {
  mockSnapshot.accountRecords = Array.from({ length: 40 }, (_, i) => ({
    id: i + 1,
    addr: mockAccount,
    contractAddress: 'normal',
    unlockHeight: 2000 + i,
  }));
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(ids().length).toBe(16);
  fireEvent.click(screen.getByText('page-2'));
  expect(ids()).toEqual(Array.from({ length: 16 }, (_, i) => i + 17));
  fireEvent.click(screen.getByText('page-3'));
  expect(ids()).toEqual(Array.from({ length: 8 }, (_, i) => i + 33));
});

test('conditional timeline drops the reward record and keeps locks beyond three years last', () => {
  mockSnapshot.accountRecords = [
    { id: 0, addr: mockAccount, contractAddress: 'normal', unlockHeight: 50 },
    { id: 1, addr: mockAccount, contractAddress: 'normal', unlockHeight: 2000 },
    {
      id: 2,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 4000000,
    },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  const groups = screen.getAllByTestId('timeline-group');
  expect(groups).toHaveLength(2);
  expect(groups[0].textContent).toContain('1970-01');
  expect(groups[1].textContent).toContain('三年以后');
  expect(ids()).toEqual([1, 2]);
});

test('page size applies to the unlocked, monthly and beyond groups alike', () => {
  mockSnapshot.accountRecords = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 10 + i,
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 21,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 2000 + i,
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 41,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 4000000 + i,
    })),
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  const groups = screen.getAllByTestId('timeline-group');
  expect(groups).toHaveLength(3);
  expect(groups[0].textContent).toContain('已解锁');
  expect(groups[1].textContent).toContain('1970-01');
  expect(groups[2].textContent).toContain('三年以后');
  groups.forEach((group) => {
    expect(group.querySelectorAll('[data-testid="record"]')).toHaveLength(16);
  });
  expect(screen.getAllByTestId('pagination')).toHaveLength(3);
  expect(ids().length).toBe(48);
  fireEvent.click(screen.getAllByText('page-2')[0]);
  expect(ids().length).toBe(4 + 16 + 16);
  fireEvent.click(screen.getAllByText('page-2')[1]);
  expect(ids().length).toBe(4 + 4 + 16);
  fireEvent.click(screen.getAllByText('page-2')[2]);
  expect(ids().length).toBe(4 + 4 + 4);
});

const checkState = (label: string) =>
  screen.getByText(label).getAttribute('data-checked');

const sameMonthRecords = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    addr: mockAccount,
    contractAddress: 'normal',
    unlockHeight: 2000 + i,
  }));

test('conditional records keep selection while paging through a group', () => {
  mockSnapshot.accountRecords = sameMonthRecords(40);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(checkState('check-1')).toBe('false');
  fireEvent.click(screen.getByText('check-1'));
  expect(checkState('check-1')).toBe('true');
  expect(screen.getByText('已选 1/40')).toBeTruthy();
  fireEvent.click(screen.getByText('page-2'));
  fireEvent.click(screen.getByText('check-17'));
  expect(screen.getByText('已选 2/40')).toBeTruthy();
  fireEvent.click(screen.getByText('page-1'));
  expect(checkState('check-1')).toBe('true');
  expect(checkState('check-16')).toBe('false');
});

test('group select all covers the current page and cancel all clears the group', () => {
  mockSnapshot.accountRecords = sameMonthRecords(40);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('全选').getAttribute('data-indeterminate')).toBe(
    'true',
  );
  fireEvent.click(screen.getByText('全选'));
  expect(screen.getByText('已选 16/40')).toBeTruthy();
  expect(screen.getByText('全选').getAttribute('data-checked')).toBe('true');
  expect(checkState('check-16')).toBe('true');
  fireEvent.click(screen.getByText('page-2'));
  fireEvent.click(screen.getByText('check-17'));
  expect(screen.getByText('已选 17/40')).toBeTruthy();
  fireEvent.click(screen.getByText('取消全部'));
  expect(screen.getByText('已选 0/40')).toBeTruthy();
  fireEvent.click(screen.getByText('page-1'));
  expect(checkState('check-1')).toBe('false');
});

test('select all is scoped to one group', () => {
  mockSnapshot.accountRecords = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 10 + i,
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 21,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 2000 + i,
    })),
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  const selectAllButtons = screen.getAllByText('全选');
  expect(selectAllButtons).toHaveLength(2);
  fireEvent.click(selectAllButtons[0]);
  expect(screen.getByText('已选 16/20')).toBeTruthy();
  expect(screen.getByText('已选 0/20')).toBeTruthy();
  // Unlocked records are ordered by id desc, so the first page is 20..5.
  expect(checkState('check-20')).toBe('true');
  expect(checkState('check-21')).toBe('false');
  fireEvent.click(screen.getAllByText('全选')[1]);
  expect(screen.getAllByText('已选 16/20')).toHaveLength(2);
  fireEvent.click(screen.getAllByText('取消全部')[0]);
  expect(screen.getByText('已选 0/20')).toBeTruthy();
  expect(screen.getByText('已选 16/20')).toBeTruthy();
  expect(checkState('check-20')).toBe('false');
  expect(checkState('check-21')).toBe('true');
});

test('switching the usage filter clears the selection', () => {
  mockSnapshot.accountRecords = [usageRecord(1), usageRecord(2, '', '0xvote')];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('已选 1/1')).toBeTruthy();
  fireEvent.click(screen.getByText('投票锁仓'));
  expect(screen.getByText('已选 0/1')).toBeTruthy();
  expect(checkState('check-2')).toBe('false');
});

test('group header shows selected count and selected amount against the group total', () => {
  mockSnapshot.accountRecords = [
    {
      id: 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 2000,
      amount: amountOf('1000000000000000000'),
    },
    {
      id: 2,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 3000,
      amount: amountOf('2000000000000000000'),
    },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(screen.getByText('已选 0/2')).toBeTruthy();
  expect(screen.getByText('0.000000 / 3.000000 SAFE')).toBeTruthy();
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('已选 1/2')).toBeTruthy();
  expect(screen.getByText('1.000000 / 3.000000 SAFE')).toBeTruthy();
  fireEvent.click(screen.getByText('全选'));
  expect(screen.getByText('已选 2/2')).toBeTruthy();
  expect(screen.getByText('3.000000 / 3.000000 SAFE')).toBeTruthy();
});

test('records with the same unlock height render the larger id first', () => {
  mockSnapshot.accountRecords = [
    { id: 1, addr: mockAccount, contractAddress: 'normal', unlockHeight: 2000 },
    { id: 2, addr: mockAccount, contractAddress: 'normal', unlockHeight: 2000 },
    { id: 3, addr: mockAccount, contractAddress: 'normal', unlockHeight: 1000 },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(ids()).toEqual([3, 2, 1]);
});

test('unlocked records ignore the unlock height and order by id desc', () => {
  mockSnapshot.accountRecords = [
    { id: 1, addr: mockAccount, contractAddress: 'normal', unlockHeight: 90 },
    { id: 2, addr: mockAccount, contractAddress: 'normal', unlockHeight: 10 },
    { id: 3, addr: mockAccount, contractAddress: 'normal', unlockHeight: 50 },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(screen.getAllByTestId('timeline-group')[0].textContent).toContain(
    '已解锁',
  );
  expect(ids()).toEqual([3, 2, 1]);
});

test('the batch button stays visible and closing without sending keeps the selection', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  expect(screen.getByText('筛选结果：20 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(screen.getByText('已选 0 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(
    (screen.getByText('批量追加锁仓天数') as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('已选 1 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(
    (screen.getByText('批量追加锁仓天数') as HTMLButtonElement).disabled,
  ).toBe(false);
  fireEvent.click(screen.getByText('批量追加锁仓天数'));
  expect(screen.getByTestId('batch-ids').textContent).toBe('1');
  fireEvent.click(screen.getByText('close-batch'));
  expect(screen.queryByTestId('batch-add-modal')).toBeNull();
  expect(screen.getByText('已选 1 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('closing the batch modal after sending clears the selection and refreshes', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  fireEvent.click(screen.getByText('批量追加锁仓天数'));
  fireEvent.click(screen.getByText('close-batch-executed'));
  expect(screen.queryByTestId('batch-add-modal')).toBeNull();
  expect(screen.getByText('已选 0 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(mockRefresh).toHaveBeenCalledTimes(1);
});

test('small lock contracts keep group stats without selection controls', () => {
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('ten_cents'));
  expect(screen.getByText('筛选结果：81 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(screen.getAllByText(/81 笔 · 0.000000 SAFE/).length).toBeGreaterThan(
    0,
  );
  expect(screen.queryByText('全选')).toBeNull();
  expect(screen.queryByText('取消全部')).toBeNull();
  expect(screen.queryByText('追加线性锁仓天数')).toBeNull();
  expect(screen.queryByText(/^已选/)).toBeNull();
  expect(screen.queryByText('批量追加锁仓天数')).toBeNull();
});

test('pending records are excluded from select all and from batch selection', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  mockPendingIds = [1];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('全选'));
  expect(screen.getByText('已选 15/20')).toBeTruthy();
  expect(screen.getByText('已选 15 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(
    (screen.getByText('批量追加锁仓天数') as HTMLButtonElement).disabled,
  ).toBe(false);
});

test('keeps the batch modal list after the selected records become pending', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  const { rerender } = render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  fireEvent.click(screen.getByText('check-2'));
  fireEvent.click(screen.getByText('批量追加锁仓天数'));
  expect(screen.getByTestId('batch-ids').textContent).toBe('1,2');
  mockPendingIds = [1, 2];
  rerender(<Locked />);
  expect(screen.getByTestId('batch-ids').textContent).toBe('1,2');
});

test('the batch modal reflects the latest unlock height for its records', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  const { rerender } = render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  fireEvent.click(screen.getByText('check-2'));
  fireEvent.click(screen.getByText('批量追加锁仓天数'));
  expect(screen.getByTestId('batch-heights').textContent).toBe('2000,2001');
  mockSnapshot = {
    ...mockSnapshot,
    accountRecords: sameMonthRecords(20).map((record) =>
      record.id <= 2
        ? { ...record, unlockHeight: record.unlockHeight + 10 }
        : record,
    ),
  };
  rerender(<Locked />);
  expect(screen.getByTestId('batch-heights').textContent).toBe('2010,2011');
});

test('linear add button opens with the selected records of a month group', () => {
  mockSnapshot.accountRecords = sameMonthRecords(20);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  fireEvent.click(screen.getByText('check-2'));
  fireEvent.click(screen.getByText('追加线性锁仓天数'));
  expect(screen.getByTestId('linear-add-modal')).toBeTruthy();
  expect(screen.getByTestId('batch-ids').textContent).toBe('1,2');
  fireEvent.click(screen.getByText('close-batch'));
  expect(screen.queryByTestId('linear-add-modal')).toBeNull();
  expect(screen.getByText('已选 2 笔 · 0.000000 SAFE')).toBeTruthy();
  expect(mockRefresh).not.toHaveBeenCalled();
});

test('linear add button is not offered for the beyond three years group', () => {
  mockSnapshot.accountRecords = [
    {
      id: 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 4000000,
    },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('三年以后')).toBeTruthy();
  expect(screen.queryByText('追加线性锁仓天数')).toBeNull();
});

test('a batch selection is capped at 100 records', () => {
  mockSnapshot.accountRecords = sameMonthRecords(100);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  for (let page = 1; page <= 7; page += 1) {
    fireEvent.click(screen.getByText(`page-${page}`));
    fireEvent.click(screen.getByText('全选'));
  }
  expect(screen.getByText('已选 100/100')).toBeTruthy();
  expect(screen.getByText('已选 100 笔 · 0.000000 SAFE')).toBeTruthy();
});

test('linear add button is offered for the unlocked group', () => {
  mockSnapshot.accountRecords = [
    { id: 1, addr: mockAccount, contractAddress: 'normal', unlockHeight: 50 },
    { id: 2, addr: mockAccount, contractAddress: 'normal', unlockHeight: 60 },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('check-1'));
  expect(screen.getByText('已解锁')).toBeTruthy();
  expect(screen.getByText('追加线性锁仓天数')).toBeTruthy();
});

test('warns when trying to select more than 100 lock records', () => {
  mockSnapshot.accountRecords = sameMonthRecords(120);
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  for (let page = 1; page <= 7; page += 1) {
    fireEvent.click(screen.getByText(`page-${page}`));
    fireEvent.click(screen.getByText('全选'));
  }
  expect(screen.getByText('已选 100/120')).toBeTruthy();
  fireEvent.click(screen.getByText('page-8'));
  fireEvent.click(screen.getByText('check-113'));
  expect(mockMessageWarning).toHaveBeenCalledWith('wallet_batch_max_selection');
});

test('node lock filters use fixed add-lock-days values', () => {
  mockSupernodeState = { addresses: ['0xabcd'], loading: false, ready: true };
  mockSnapshot.accountRecords = [
    {
      id: 1,
      addr: mockAccount,
      contractAddress: 'normal',
      unlockHeight: 2000,
      recordUseInfo: {
        frozenAddr: '0xabcd',
        votedAddr: '',
        freezeHeight: 1,
        releaseHeight: 1,
      },
    },
  ];
  render(<Locked />);
  fireEvent.click(screen.getByText('条件筛选'));
  fireEvent.click(screen.getByText('超级节点锁仓'));
  fireEvent.click(screen.getByText('check-1'));
  fireEvent.click(screen.getByText('批量追加锁仓天数'));
  expect(
    screen.getByTestId('batch-add-modal').getAttribute('data-preset-days'),
  ).toBe('360');
  fireEvent.click(screen.getByText('close-batch'));
  fireEvent.click(screen.getByText('追加线性锁仓天数'));
  expect(
    screen.getByTestId('linear-add-modal').getAttribute('data-linear-start'),
  ).toBe('360');
  expect(
    screen.getByTestId('linear-add-modal').getAttribute('data-linear-step'),
  ).toBe('30');
});
