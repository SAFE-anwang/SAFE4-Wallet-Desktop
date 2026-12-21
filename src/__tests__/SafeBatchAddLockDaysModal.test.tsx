import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import SafeBatchAddLockDaysModal from '../renderer/pages/main/wallets/tabs/Locked/addLockDays/SafeBatchAddLockDaysModal';
import { AccountRecord } from '../renderer/structs/AccountManager';

let mockProvider: any;
let mockContract: any;
let signTransaction: jest.Mock;
let addTransaction: jest.Mock;
const mockDispatch = jest.fn();

jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
}));
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ provider: mockProvider, chainId: 6666665 }),
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xabc',
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useAccountManagerContract: () => mockContract,
}));
jest.mock('../renderer/state/transactions/hooks', () => ({
  useTransactionAdder: () => addTransaction,
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 0,
}));
jest.mock('../renderer/utils/EstimateTx', () => ({
  __esModule: true,
  default: async (_account: string, _chainId: number, tx: unknown) => tx,
}));
jest.mock('../renderer/pages/components/Safescan', () => ({
  __esModule: true,
  SafescanComponentType: { Link: 'Link' },
  default: ({ url }: any) => <span data-testid="safescan">{url}</span>,
}));
jest.mock('@ant-design/icons', () => ({
  ApartmentOutlined: () => <span data-testid="master-node-icon" />,
  ClusterOutlined: () => <span data-testid="super-node-icon" />,
  ContainerOutlined: () => <span data-testid="vote-icon" />,
  LockOutlined: () => <span data-testid="lock-icon" />,
  SyncOutlined: () => <span data-testid="sync-icon" />,
  CheckCircleFilled: () => <span data-testid="ok-icon" />,
  CloseCircleFilled: () => <span data-testid="error-icon" />,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      if (key === 'days') {
        return '天';
      }
      if (key === 'wallet_unlocked') {
        return '已解锁';
      }
      return key;
    },
  }),
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => () => []);
jest.mock('../renderer/pages/components/TokenLogo', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('antd', () => {
  const React = require('react');
  const Box = ({ children }: any) => <div>{children}</div>;
  const List: any = ({ dataSource, renderItem }: any) => (
    <div>
      {dataSource.map((item: any) => (
        <React.Fragment key={item.id}>{renderItem(item)}</React.Fragment>
      ))}
    </div>
  );
  List.Item = Box;
  return {
    Modal: ({ open, title, children }: any) =>
      open ? (
        <div data-testid="modal">
          <span data-testid="modal-title">{title}</span>
          {children}
        </div>
      ) : null,
    InputNumber: ({ value, onChange, disabled }: any) => (
      <input
        data-testid="days"
        disabled={disabled}
        value={value ?? ''}
        onChange={(event) =>
          onChange(
            event.target.value === '' ? null : Number(event.target.value),
          )
        }
      />
    ),
    Progress: ({ format }: any) => (
      <span data-testid="progress">{format ? format() : ''}</span>
    ),
    Alert: ({ type, message, description }: any) => (
      <div data-testid="alert" data-type={type}>
        {message}
        {description ? `|${description}` : ''}
      </div>
    ),
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" disabled={disabled} onClick={onClick}>
        {children}
      </button>
    ),
    List,
    Divider: () => null,
    Row: Box,
    Col: Box,
    Space: Box,
    Tooltip: ({ title, children }: any) => (
      <span data-tooltip={title}>{children}</span>
    ),
    Typography: {
      Text: ({ type, children }: any) => (
        <span data-type={type}>{children}</span>
      ),
    },
  };
});

const amountOf = (wei: string) => CurrencyAmount.ether(JSBI.BigInt(wei));

const record = (
  id: number,
  amount = '1000000000000000000',
  unlockHeight = 2000,
) =>
  ({
    id,
    addr: '0xabc',
    amount: amountOf(amount),
    lockDay: 1,
    startHeight: 1,
    unlockHeight,
  }) as AccountRecord;

beforeEach(() => {
  signTransaction = jest.fn(async () => ({ signedTx: '0xsigned' }));
  addTransaction = jest.fn();
  mockDispatch.mockClear();
  mockProvider = {
    sendTransaction: jest.fn(async () => ({
      hash: '0xhash',
      data: '0x',
      wait: async () => ({}),
    })),
  };
  mockContract = {
    address: '0xmanager',
    interface: {
      encodeFunctionData: jest.fn((fn: string, params: number[]) => ({
        fn,
        params,
      })),
    },
  };
  (window as any).electron = { wallet: { signTransaction } };
});

const renderModal = (
  accountRecords: AccountRecord[],
  onClose = jest.fn(),
  linear = false,
) =>
  render(
    <SafeBatchAddLockDaysModal
      open
      accountRecords={accountRecords}
      onClose={onClose}
      linear={linear}
    />,
  );

test('renders the lock status colors and the locked amount layout', () => {
  renderModal([
    record(1, '1000000000000000000', 50),
    record(2, '2000000000000000000', 2000),
  ]);
  expect(screen.getByText(/共 2 笔/).textContent).toContain(
    '合计 3.000000 SAFE',
  );
  expect(screen.getByText('已解锁').getAttribute('data-type')).toBe('success');
  expect(
    screen
      .getByText(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
      .getAttribute('data-type'),
  ).toBe('secondary');
  expect(document.querySelector('[data-tooltip="2000"]')).toBeTruthy();
  expect(screen.getByText('1.000000 SAFE').getAttribute('data-type')).toBe(
    null,
  );
  expect(screen.getByText('2.000000 SAFE').getAttribute('data-type')).toBe(
    null,
  );
  expect(screen.getAllByTestId('lock-icon')).toHaveLength(1);
  expect(screen.getByTestId('modal-title').textContent).toBe(
    'wallet_batch_addLockDay',
  );
  fireEvent.change(screen.getByTestId('days'), {
    target: { value: '30' },
  });
  expect(screen.getAllByText('+30 天')).toHaveLength(2);
});

test('broadcasts every record, keeps the modal open and shows each hash', async () => {
  const onClose = jest.fn();
  renderModal([record(1), record(2)], onClose);
  fireEvent.change(screen.getByTestId('days'), { target: { value: '30' } });
  fireEvent.click(screen.getByText('确认批量追加'));
  await waitFor(() =>
    expect(screen.getByTestId('progress').textContent).toBe('2/2'),
  );
  expect(signTransaction).toHaveBeenCalledTimes(2);
  expect(mockProvider.sendTransaction).toHaveBeenCalledTimes(2);
  expect(addTransaction).toHaveBeenCalledTimes(2);
  expect(mockDispatch).toHaveBeenCalledTimes(2);
  expect(mockDispatch.mock.calls[0][0]).toMatchObject({
    type: 'assets/addPendingAccountRecord',
    payload: {
      chainId: 6666665,
      id: 1,
      action: 'addLockDays',
    },
  });
  expect(
    (mockDispatch.mock.calls[0][0] as any).payload.accountRecord.amount,
  ).toBe('1.000000');
  expect(screen.getAllByText('0xhash')).toHaveLength(2);
  expect(screen.getAllByTestId('safescan')).toHaveLength(2);
  const hashAlerts = screen
    .getAllByTestId('alert')
    .filter(
      (node) =>
        node.getAttribute('data-type') === 'success' &&
        node.textContent?.includes('0xhash'),
    );
  expect(hashAlerts).toHaveLength(2);
  expect(screen.getByText('已完成 2 笔追加锁仓天数')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('关闭'));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onClose).toHaveBeenCalledWith(true);
});

test('rejects an invalid number of days without sending transactions', () => {
  renderModal([record(1)]);
  fireEvent.change(screen.getByTestId('days'), { target: { value: '0' } });
  fireEvent.click(screen.getByText('确认批量追加'));
  expect(screen.getByTestId('alert').textContent).toContain('enter_correct');
  expect(signTransaction).not.toHaveBeenCalled();
});

test('stops on the first failure, keeps the sent hash and offers a retry', async () => {
  signTransaction = jest
    .fn()
    .mockResolvedValueOnce({ signedTx: '0xsigned' })
    .mockResolvedValueOnce({ error: new Error('sign blocked') });
  (window as any).electron = { wallet: { signTransaction } };
  const onClose = jest.fn();
  renderModal([record(1), record(2), record(3)], onClose);
  fireEvent.change(screen.getByTestId('days'), { target: { value: '30' } });
  fireEvent.click(screen.getByText('确认批量追加'));
  await waitFor(() =>
    expect(
      screen
        .getAllByTestId('alert')
        .some((node) => node.textContent?.includes('sign blocked')),
    ).toBe(true),
  );
  expect(signTransaction).toHaveBeenCalledTimes(2);
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByTestId('progress').textContent).toBe('1/3');
  expect(screen.getByText('0xhash')).toBeTruthy();
  expect(screen.getByText('重试剩余')).toBeTruthy();
});

test('linear mode multiplies the base days by the record position', async () => {
  const onClose = jest.fn();
  renderModal([record(1), record(2), record(3)], onClose, true);
  expect(screen.getByTestId('modal-title').textContent).toBe(
    'wallet_batch_addLockDay_linear',
  );
  fireEvent.change(screen.getByTestId('days'), { target: { value: '30' } });
  expect(screen.getByText('+30 天')).toBeTruthy();
  expect(screen.getByText('+60 天')).toBeTruthy();
  expect(screen.getByText('+90 天')).toBeTruthy();
  fireEvent.click(screen.getByText('确认批量追加'));
  await waitFor(() =>
    expect(screen.getByTestId('progress').textContent).toBe('3/3'),
  );
  const sentDays = (
    mockContract.interface.encodeFunctionData as jest.Mock
  ).mock.calls.map((call) => call[1][1]);
  expect(sentDays).toEqual([30, 60, 90]);
  expect(onClose).not.toHaveBeenCalled();
});

test('linear mode rejects a base that exceeds the per record limit', () => {
  renderModal([record(1), record(2)], jest.fn(), true);
  fireEvent.change(screen.getByTestId('days'), { target: { value: '2000' } });
  fireEvent.click(screen.getByText('确认批量追加'));
  expect(screen.getByTestId('alert').textContent).toContain('超过 3666 天上限');
  expect(signTransaction).not.toHaveBeenCalled();
});

test('a fixed preset locks the input and sends the same days for every record', async () => {
  render(
    <SafeBatchAddLockDaysModal
      open
      accountRecords={[record(1), record(2)]}
      onClose={jest.fn()}
      presetDays={360}
    />,
  );
  const input = screen.getByTestId('days') as HTMLInputElement;
  expect(input.value).toBe('360');
  expect(input.disabled).toBe(true);
  expect(screen.getAllByText('+360 天')).toHaveLength(2);
  fireEvent.click(screen.getByText('确认批量追加'));
  await waitFor(() =>
    expect(screen.getByTestId('progress').textContent).toBe('2/2'),
  );
  const sentDays = (
    mockContract.interface.encodeFunctionData as jest.Mock
  ).mock.calls.map((call) => call[1][1]);
  expect(sentDays).toEqual([360, 360]);
});

test('a linear preset starts at 360 and grows by 30 per record', async () => {
  render(
    <SafeBatchAddLockDaysModal
      open
      accountRecords={[record(1), record(2), record(3)]}
      onClose={jest.fn()}
      linear
      linearPreset={{ start: 360, step: 30 }}
    />,
  );
  const input = screen.getByTestId('days') as HTMLInputElement;
  expect(input.value).toBe('30');
  expect(input.disabled).toBe(true);
  expect(screen.getByText('+360 天')).toBeTruthy();
  expect(screen.getByText('+390 天')).toBeTruthy();
  expect(screen.getByText('+420 天')).toBeTruthy();
  fireEvent.click(screen.getByText('确认批量追加'));
  await waitFor(() =>
    expect(screen.getByTestId('progress').textContent).toBe('3/3'),
  );
  const sentDays = (
    mockContract.interface.encodeFunctionData as jest.Mock
  ).mock.calls.map((call) => call[1][1]);
  expect(sentDays).toEqual([360, 390, 420]);
});
