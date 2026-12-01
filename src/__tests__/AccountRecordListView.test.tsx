import { fireEvent, render, screen } from '@testing-library/react';
import AccountRecordListView from '../renderer/pages/main/wallets/tabs/Locked/AccountRecordListView';

jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/AccountRecordRender',
  () => ({
    __esModule: true,
    default: () => null,
    AccountRecordRenderType: { Details: 1, Simple: 2, Small: 3 },
  }),
);
jest.mock(
  '../renderer/pages/main/wallets/tabs/Locked/AccountRecordTimeline',
  () => ({
    __esModule: true,
    default: () => null,
  }),
);
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => 100,
  useTimestamp: () => 1700000000,
}));
jest.mock('../renderer/hooks/useSupernodeAddresses', () => ({
  __esModule: true,
  default: () => [],
}));
jest.mock('../renderer/state/assets/hooks', () => ({
  usePendingAccountRecordIds: () => [],
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Alert: ({ message, action, description }: any) => (
      <div data-testid="alert">
        <span>{message}</span>
        {action}
        {description}
      </div>
    ),
    Button: ({ children, onClick }: any) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Empty: Box,
    List: () => <div data-testid="list" />,
  };
});

const renderView = (error?: string) =>
  render(
    <AccountRecordListView
      records={[]}
      loading={false}
      error={error}
      pagination={false}
      renderType={1 as any}
      actions={{ addLockDay: jest.fn(), withdraw: jest.fn() }}
      checkedIds={[]}
    />,
  );

test('does not render the error alert without an error', () => {
  renderView();
  expect(screen.queryByTestId('alert')).toBeNull();
});

test('shows a friendly message and hides the raw error by default', () => {
  renderView('Error: call revert exception');
  expect(screen.getByText('网络异常，通过合约加载数据失败')).toBeTruthy();
  expect(screen.queryByText('Error: call revert exception')).toBeNull();
  expect(screen.getByText('错误详情')).toBeTruthy();
});

test('toggles the raw error details', () => {
  renderView('Error: call revert exception');
  fireEvent.click(screen.getByText('错误详情'));
  expect(screen.getByText('Error: call revert exception')).toBeTruthy();
  fireEvent.click(screen.getByText('收起详情'));
  expect(screen.queryByText('Error: call revert exception')).toBeNull();
});

test('collapses the details when the error changes', () => {
  const { rerender } = renderView('Error: first');
  fireEvent.click(screen.getByText('错误详情'));
  expect(screen.getByText('Error: first')).toBeTruthy();
  rerender(
    <AccountRecordListView
      records={[]}
      loading={false}
      error="Error: second"
      pagination={false}
      renderType={1 as any}
      actions={{ addLockDay: jest.fn(), withdraw: jest.fn() }}
      checkedIds={[]}
    />,
  );
  expect(screen.queryByText('Error: second')).toBeNull();
  expect(screen.getByText('错误详情')).toBeTruthy();
});
