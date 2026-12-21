import { act, render, screen, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import MasternodeList from '../renderer/pages/main/masternodes/MasternodeList';

const mockSync = jest.fn();
let mockBlockNumber = 1;
let mockStorage: any;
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
}));
jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsActiveAccount: () => '0xaccount',
  useWalletsActiveWallet: () => ({ path: "m/44'/60'/0'/0/0" }),
}));
jest.mock('../renderer/hooks/useAddrIsNode', () => ({
  __esModule: true,
  default: () => ({ isNode: false }),
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useMasternodeStorageContract: () => mockStorage,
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
jest.mock('../renderer/pages/main/masternodes/Masternode', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/main/masternodes/BatchSyncNodeModal', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('antd/es/table', () => ({
  __esModule: true,
  default: (props: any) => {
    tableProps = props;
    return <div data-testid="table" />;
  },
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Row: Box,
    Col: Box,
    Space: Box,
    Modal: ({ open, children }: any) => (open ? <div>{children}</div> : null),
    Alert: ({ message }: any) => <div>{message}</div>,
    Button: ({ children, onClick, disabled }: any) => (
      <button type="button" onClick={onClick} disabled={disabled}>
        {children}
      </button>
    ),
    Checkbox: () => null,
    Input: { Search: () => <input /> },
    Typography: { Text: Box, Link: Box },
  };
});

const rawInfo = {
  id: BigNumber.from(1),
  addr: '0xmn',
  creator: '0xaccount',
  enode: 'enode://1.2.3.4:30303',
  description: 'desc',
  isOfficial: false,
  state: BigNumber.from(1),
  lastRewardHeight: BigNumber.from(10),
  createHeight: BigNumber.from(5),
  updateHeight: BigNumber.from(6),
  founders: [
    {
      lockID: BigNumber.from(1),
      addr: '0xaccount',
      amount: BigNumber.from('100'),
    },
  ],
  incentivePlan: {
    creator: BigNumber.from(10),
    partner: BigNumber.from(45),
    voter: BigNumber.from(45),
  },
};

const fillCalls = (calls: any[]) => {
  calls.forEach((call) => {
    if (call.functionName === 'getInfo') {
      call.result = rawInfo;
    } else if (call.functionName === 'getRecordByID') {
      call.result = {
        id: BigNumber.from(1),
        addr: '0xaccount',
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
      getAll: jest.fn(async () => ['0xmn']),
    },
  };
  mockAccountManager = { address: '0xaccountmanager', interface: {} };
  mockMulticall = {};
  tableProps = undefined;
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    fillCalls(calls);
  });
});

const renderList = () =>
  render(
    <MasternodeList queryMyMasternodes={false} queryJoinMasternodes={false} />,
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
    fillCalls(calls);
    await new Promise<void>((resolve) => {
      resolveCore = resolve;
    });
  });

  mockBlockNumber = 2;
  rerender(
    <MasternodeList queryMyMasternodes={false} queryJoinMasternodes={false} />,
  );

  await waitFor(() =>
    expect(mockStorage.callStatic.getNum).toHaveBeenCalledTimes(2),
  );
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
    position === 0 ? ['0xmn1'] : ['0xmn2'],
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
    <MasternodeList queryMyMasternodes={false} queryJoinMasternodes={false} />,
  );

  await waitFor(() => expect(screen.getByText('rpc down')).toBeTruthy());
  expect(tableProps.loading).toBe(false);
  expect(tableProps.dataSource).toBe(firstData);
});

test('renders the node list when the account manager is unavailable', async () => {
  mockAccountManager = null;
  renderList();

  await waitFor(() => expect(tableProps.loading).toBe(false));
  expect(tableProps.dataSource).toHaveLength(1);
  expect(mockSync).toHaveBeenCalledTimes(1);
});
