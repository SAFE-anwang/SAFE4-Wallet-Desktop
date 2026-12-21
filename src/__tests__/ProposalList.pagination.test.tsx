import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { BigNumber } from 'ethers';
import ProposalList from '../renderer/pages/main/proposals/ProposalList';

const mockSync = jest.fn();
let mockTimestamp = 1000;
let mockTotal = 2;
let mockProposalContract: any;
let mockMulticall: any;
let tableProps: any;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
}));
jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useTimestamp: () => mockTimestamp,
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
}));
jest.mock('../renderer/state/proposals/hooks', () => ({
  useUnreadProposalIds: () => [],
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useProposalContract: () => mockProposalContract,
  useMulticallContract: () => mockMulticall,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Row: Box,
    Col: Box,
    Alert: ({ message }: any) => <div>{message}</div>,
    Badge: Box,
    Button: ({ children, onClick }: any) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Input: {
      Search: ({ onChange, onSearch }: any) => (
        <input
          data-testid="search"
          onChange={onChange}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              onSearch((event.target as HTMLInputElement).value);
            }
          }}
        />
      ),
    },
    Typography: { Text: Box },
    Table: (props: any) => {
      tableProps = props;
      return <div data-testid="table" />;
    },
  };
});

const rawProposal = (id: number) => ({
  id: BigNumber.from(id),
  creator: '0xcreator',
  title: `Proposal ${id}`,
  payAmount: BigNumber.from('100'),
  payTimes: BigNumber.from(1),
  startPayTime: BigNumber.from(100),
  endPayTime: BigNumber.from(200),
  description: 'desc',
  state: BigNumber.from(0),
  createHeight: BigNumber.from(1),
  updateHeight: BigNumber.from(2),
});

const fillCalls = (calls: any[]) => {
  calls.forEach((call) => {
    if (call.functionName === 'getInfo') {
      call.result = rawProposal(call.params[0]);
    }
  });
};

beforeEach(() => {
  mockTimestamp = 1000;
  mockTotal = 2;
  mockProposalContract = {
    address: '0xproposal',
    interface: {},
    callStatic: {
      getNum: jest.fn(async () => BigNumber.from(mockTotal)),
      getMineNum: jest.fn(async () => BigNumber.from(mockTotal)),
      getAll: jest.fn(async () => [BigNumber.from(2), BigNumber.from(1)]),
      getMines: jest.fn(async () => [BigNumber.from(2), BigNumber.from(1)]),
      getInfo: jest.fn(async (id: number) => rawProposal(id)),
    },
  };
  mockMulticall = { address: '0xmulticall' };
  tableProps = undefined;
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCalls(calls);
  });
});

const renderList = (queryMyProposals = false) =>
  render(<ProposalList queryMyProposals={queryMyProposals} />);

test('shows loading for the first page and then renders the rows', async () => {
  renderList();
  expect(tableProps.loading).toBe(true);

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(tableProps.dataSource).toHaveLength(2);
  expect(tableProps.dataSource[0].id).toBe(2);
});

test('refreshes the current page silently on a new block timestamp', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));
  const firstData = tableProps.dataSource;

  let resolveCount: (value: any) => void = () => {};
  mockProposalContract.callStatic.getNum.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveCount = resolve;
      }),
  );

  mockTimestamp = 1001;
  rerender(<ProposalList queryMyProposals={false} />);

  await waitFor(() =>
    expect(mockProposalContract.callStatic.getNum).toHaveBeenCalledTimes(2),
  );
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);

  await act(async () => {
    resolveCount(BigNumber.from(2));
  });
  await waitFor(() =>
    expect(mockProposalContract.callStatic.getAll).toHaveBeenCalledTimes(2),
  );
  expect(tableProps.loading).toBe(false);
});

test('clears the table and spins when the page changes', async () => {
  mockTotal = 20;
  mockProposalContract.callStatic.getAll.mockImplementation(
    async (position: number) =>
      position === 0 ? [BigNumber.from(20)] : [BigNumber.from(10)],
  );
  renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));

  act(() => {
    tableProps.onChange({ current: 2, pageSize: 10, total: 20 });
  });

  expect(tableProps.loading).toBe(true);
  expect(tableProps.dataSource).toHaveLength(0);

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(tableProps.dataSource).toHaveLength(1);
});

test('keeps the rows and reports an error when a refresh fails', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));
  const firstData = tableProps.dataSource;

  mockSync.mockRejectedValueOnce(new Error('rpc down'));
  mockTimestamp = 1001;
  rerender(<ProposalList queryMyProposals={false} />);

  await waitFor(() => expect(screen.getByText('rpc down')).toBeTruthy());
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);
});

test('silently refreshes the same search result', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));

  const input = screen.getByTestId('search') as HTMLInputElement;
  fireEvent.change(input, { target: { value: '7' } });
  fireEvent.keyDown(input, { key: 'Enter' });

  await waitFor(() => expect(tableProps.dataSource).toHaveLength(1));
  const firstData = tableProps.dataSource;

  let resolveInfo: (value: any) => void = () => {};
  mockProposalContract.callStatic.getInfo.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveInfo = resolve;
      }),
  );
  mockTimestamp = 1001;
  rerender(<ProposalList queryMyProposals={false} />);
  await waitFor(() =>
    expect(mockProposalContract.callStatic.getInfo).toHaveBeenCalledTimes(2),
  );
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);

  await act(async () => {
    resolveInfo(rawProposal(7));
  });
  await waitFor(() => expect(tableProps.dataSource).toHaveLength(1));
});
