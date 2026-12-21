import { act, render, screen, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import SupernodeList from '../renderer/pages/main/supernodes/SupernodeList';

const mockSync = jest.fn();
let mockBlockNumber = 1;
let mockStorage: any;
let mockVote: any;
let mockAccountManager: any;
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
  useBlockNumber: () => mockBlockNumber,
  useTimestamp: () => 0,
  useSNAddresses: () => [],
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
}));
jest.mock('../renderer/hooks/useAddrIsNode', () => ({
  __esModule: true,
  default: () => ({ isSN: false }),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeStorageContract: () => mockStorage,
  useSupernodeVoteContract: () => mockVote,
  useAccountManagerContract: () => mockAccountManager,
  useMulticallContract: () => mockMulticall,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));
jest.mock('../renderer/pages/main/supernodes/NodeState', () => ({
  RenderNodeState: (state: number) => `state-${state}`,
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/main/supernodes/Supernode', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/main/supernodes/SwitchVoteModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/main/supernodes/RemoveVoteModal', () => ({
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
    Space: Box,
    Divider: Box,
    Alert: ({ message }: any) => <div>{message}</div>,
    Button: ({ children, onClick }: any) => (
      <button type="button" onClick={onClick}>
        {children}
      </button>
    ),
    Progress: () => null,
    Modal: ({ open, children }: any) => (open ? <div>{children}</div> : null),
    Input: { Search: () => <input /> },
    Typography: { Text: Box },
    Table: (props: any) => {
      tableProps = props;
      return <div data-testid="table" />;
    },
  };
});

const rawInfo = {
  id: BigNumber.from(1),
  name: 'SN',
  addr: '0xsn',
  creator: '0xcreator',
  enode: 'enode',
  description: 'desc',
  isOfficial: false,
  state: BigNumber.from(1),
  lastRewardHeight: BigNumber.from(10),
  createHeight: BigNumber.from(5),
  updateHeight: BigNumber.from(6),
  founders: [
    {
      lockID: BigNumber.from(1),
      addr: '0xcreator',
      amount: BigNumber.from('100'),
    },
  ],
  incentivePlan: {
    creator: BigNumber.from(10),
    partner: BigNumber.from(45),
    voter: BigNumber.from(45),
  },
};

const fillCoreCalls = (calls: any[]) => {
  calls.forEach((call) => {
    if (call.functionName === 'getInfo') {
      call.result = rawInfo;
    } else if (call.functionName === 'getTotalVoteNum') {
      call.result = BigNumber.from('1000');
    } else if (call.functionName === 'getTotalAmount') {
      call.result = BigNumber.from('2000');
    } else if (call.functionName === 'getRecordByID') {
      call.result = {
        id: BigNumber.from(1),
        addr: '0xcreator',
        amount: BigNumber.from('100'),
        lockDay: BigNumber.from(720),
        startHeight: BigNumber.from(1),
        unlockHeight: BigNumber.from(100),
      };
    } else if (call.functionName === 'getRecordUseInfo') {
      call.result = {
        frozenAddr: '0x0000000000000000000000000000000000000000',
        freezeHeight: BigNumber.from(0),
        unfreezeHeight: BigNumber.from(0),
        votedAddr: '0x0000000000000000000000000000000000000000',
        voteHeight: BigNumber.from(0),
        releaseHeight: BigNumber.from(0),
      };
    }
  });
};

beforeEach(() => {
  mockBlockNumber = 1;
  mockStorage = {
    address: '0xstorage',
    interface: {},
    callStatic: {
      getNum: jest.fn(async () => BigNumber.from(1)),
      getAll: jest.fn(async () => ['0xsn']),
    },
  };
  mockVote = {
    address: '0xvote',
    interface: {},
    callStatic: {
      getAllVoteNum: jest.fn(async () => BigNumber.from(0)),
      getSNNum4Voter: jest.fn(async () => BigNumber.from(1)),
    },
  };
  mockAccountManager = { address: '0xaccountmanager', interface: {} };
  mockMulticall = {};
  tableProps = undefined;
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCoreCalls(calls);
  });
});

const renderList = () =>
  render(
    <SupernodeList
      queryMySupernodes={false}
      queryJoinSupernodes={false}
      queryVotedSupernodes={false}
    />,
  );

test('shows loading for the first page and then renders the rows', async () => {
  renderList();
  expect(tableProps.loading).toBe(true);

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(tableProps.dataSource).toHaveLength(1);
  expect(tableProps.dataSource[0].accountRecord.id).toBe(1);
});

test('refreshes the current page silently on a new block', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));
  const firstData = tableProps.dataSource;

  let resolveCore: () => void = () => {};
  mockSync.mockImplementationOnce(async (_multicall: any, calls: any[]) => {
    fillCoreCalls(calls);
    await new Promise<void>((resolve) => {
      resolveCore = resolve;
    });
  });

  mockBlockNumber = 2;
  rerender(
    <SupernodeList
      queryMySupernodes={false}
      queryJoinSupernodes={false}
      queryVotedSupernodes={false}
    />,
  );

  await waitFor(() =>
    expect(mockStorage.callStatic.getNum).toHaveBeenCalledTimes(2),
  );
  // While the refresh is in flight the table keeps the old rows and no spinner.
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);

  await act(async () => {
    resolveCore();
  });
  await waitFor(() => expect(tableProps.dataSource).not.toBe(firstData));
  expect(tableProps.loading).toBe(false);
});

test('clears the table and spins when the page changes', async () => {
  mockStorage.callStatic.getNum.mockResolvedValue(BigNumber.from(20));
  mockStorage.callStatic.getAll.mockImplementation(async (position: number) =>
    position === 0 ? ['0xsn1'] : ['0xsn2'],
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

test('keeps the rows and skips the spinner when a refresh fails', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));
  const firstData = tableProps.dataSource;

  mockSync.mockRejectedValueOnce(new Error('rpc down'));
  mockBlockNumber = 2;
  rerender(
    <SupernodeList
      queryMySupernodes={false}
      queryJoinSupernodes={false}
      queryVotedSupernodes={false}
    />,
  );

  await waitFor(() => expect(screen.getByText('rpc down')).toBeTruthy());
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);
});

test('keeps the previous lock records when enrichment fails', async () => {
  const { rerender } = renderList();
  await waitFor(() => expect(tableProps.loading).toBe(false));
  const firstData = tableProps.dataSource;
  const firstRecord = firstData[0].accountRecord;

  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCoreCalls(calls);
    if (calls.some((call) => call.functionName === 'getRecordByID')) {
      throw new Error('records down');
    }
  });
  mockBlockNumber = 2;
  rerender(
    <SupernodeList
      queryMySupernodes={false}
      queryJoinSupernodes={false}
      queryVotedSupernodes={false}
    />,
  );

  await waitFor(() => expect(tableProps.dataSource).not.toBe(firstData));
  expect(tableProps.dataSource[0].accountRecord).toBe(firstRecord);
  expect(tableProps.loading).toBe(false);
});

test('reports a total-count failure without leaving the spinner on', async () => {
  mockStorage.callStatic.getNum.mockRejectedValueOnce(new Error('count down'));
  renderList();

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(screen.getByText('count down')).toBeTruthy();
});

test('renders the node list when the account manager is unavailable', async () => {
  mockAccountManager = null;
  renderList();

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(tableProps.dataSource).toHaveLength(1);
  // Only the core aggregate runs; lock records are skipped.
  expect(mockSync).toHaveBeenCalledTimes(1);
});
