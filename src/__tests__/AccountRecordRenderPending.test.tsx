import { render, screen } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import AccountRecordRender, {
  AccountRecordRenderType,
} from '../renderer/pages/main/wallets/tabs/Locked/AccountRecordRender';
import { AccountRecord } from '../renderer/structs/AccountManager';
import { SystemContract } from '../renderer/constants/SystemContracts';

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  (global as any).ResizeObserver = class {
    observe() {}

    unobserve() {}

    disconnect() {}
  };
});

const record = {
  id: 1,
  addr: '0xabc',
  amount: CurrencyAmount.ether(JSBI.BigInt('1000000000000000000')),
  lockDay: 1,
  startHeight: 1,
  unlockHeight: 2000,
  contractAddress: SystemContract.AccountManager,
} as AccountRecord;

const renderRecord = (pendingAccountRecordIds?: number[]) =>
  render(
    <AccountRecordRender
      accountRecord={record}
      renderType={AccountRecordRenderType.Simple}
      blockNumber={100}
      timestamp={0}
      t={(key: string) => key}
      supernodeAddresses={[]}
      pendingAccountRecordIds={pendingAccountRecordIds}
      actions={{ addLockDay: jest.fn(), withdraw: jest.fn() }}
    />,
  );

test('shows a spinner on the add-lock-days button while the record is pending', () => {
  renderRecord([1]);
  const button = screen.getByText('wallet_locked_addLockDay').closest('button');
  expect(button).not.toBeNull();
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect((button as HTMLButtonElement).className).toContain('ant-btn-loading');
});

test('keeps the add-lock-days button available for a non pending record', () => {
  renderRecord([]);
  const button = screen.getByText('wallet_locked_addLockDay').closest('button');
  expect((button as HTMLButtonElement).disabled).toBe(false);
  expect((button as HTMLButtonElement).className).not.toContain(
    'ant-btn-loading',
  );
});
