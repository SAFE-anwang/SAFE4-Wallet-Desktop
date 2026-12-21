import { render, screen, waitFor } from '@testing-library/react';
import { BigNumber } from 'ethers';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import Supernode from '../renderer/pages/main/supernodes/Supernode';
import { formatSupernodeInfo } from '../renderer/structs/Supernode';

const mockSync = jest.fn();
let mockBlockNumber = 1;
let mockStorageContract: any;
let mockVoteContract: any;
let mockMulticallContract: any;
let mockAccountManagerContract: any;
let mockInfo: any;
let mockTotalVoteAmount: BigNumber;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/state/application/hooks', () => ({
  useBlockNumber: () => mockBlockNumber,
}));
jest.mock('../renderer/hooks/useContracts', () => ({
  useSupernodeStorageContract: () => mockStorageContract,
  useSupernodeVoteContract: () => mockVoteContract,
  useMulticallContract: () => mockMulticallContract,
  useAccountManagerContract: () => mockAccountManagerContract,
}));
jest.mock('../renderer/state/multicall/CallMulticallAggregate', () => ({
  SyncCallMulticallAggregate: (...args: any[]) => mockSync(...args),
}));
jest.mock('../renderer/hooks/useSupernodeVoters', () => ({
  __esModule: true,
  default: () => ({
    voters: [],
    totalVotes: undefined,
    totalVoterCount: 0,
    loading: false,
    refreshing: false,
    refresh: () => {},
  }),
}));
jest.mock('../renderer/pages/main/supernodes/NodeState', () => ({
  RenderNodeState: (state: number) => `state-${state}`,
}));
jest.mock('../renderer/pages/main/supernodes/SupernodeVoters', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../renderer/pages/components/Members', () => ({
  __esModule: true,
  default: ({ memberInfos, removable }: any) => (
    <div data-testid="members" data-removable={String(Boolean(removable))}>
      {memberInfos.map((m: any) => m.addr).join(',')}
    </div>
  ),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));

const createRawInfo = (overrides: any = {}) => ({
  id: BigNumber.from(7),
  name: 'SN',
  addr: '0xsn',
  creator: '0xcreator',
  enode: 'enode://node',
  description: 'supernode',
  isOfficial: false,
  state: BigNumber.from(1),
  lastRewardHeight: BigNumber.from(10),
  createHeight: BigNumber.from(5),
  updateHeight: BigNumber.from(6),
  founders: [
    {
      lockID: BigNumber.from(1),
      addr: '0xcreator',
      amount: BigNumber.from('1000000000000000000000'),
    },
  ],
  incentivePlan: {
    creator: BigNumber.from(10),
    partner: BigNumber.from(45),
    voter: BigNumber.from(45),
  },
  ...overrides,
});

const createInitialInfo = (info: any = createRawInfo()) => {
  const formatted = formatSupernodeInfo(info);
  formatted.totalVoteNum = CurrencyAmount.ether(
    JSBI.BigInt('100000000000000000000'),
  );
  formatted.totalAmount = CurrencyAmount.ether(
    JSBI.BigInt('200000000000000000000'),
  );
  return formatted;
};

// antd Grid subscribes to matchMedia, which jsdom does not implement.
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
  mockBlockNumber = 1;
  mockStorageContract = { address: '0xstorage' };
  mockVoteContract = { address: '0xvote' };
  mockMulticallContract = {};
  mockAccountManagerContract = { address: '0xaccountmanager' };
  mockInfo = createRawInfo();
  mockTotalVoteAmount = BigNumber.from('2000000000000000000000');
  mockSync.mockReset();
  mockSync.mockImplementation(async (_multicall: any, calls: any[]) => {
    calls.forEach((call) => {
      if (call.functionName === 'getInfo') {
        call.result = mockInfo;
      } else if (call.functionName === 'getTotalVoteNum') {
        call.result = BigNumber.from('1000000000000000000000');
      } else if (call.functionName === 'getTotalAmount') {
        call.result = mockTotalVoteAmount;
      } else if (call.functionName === 'getRecordByID') {
        call.result = {
          id: BigNumber.from(call.params[0]),
          addr: '0xcreator',
          amount: BigNumber.from('1000000000000000000000'),
          lockDay: BigNumber.from(720),
          startHeight: BigNumber.from(1),
          unlockHeight: BigNumber.from(100),
        };
      } else if (call.functionName === 'getRecordUseInfo') {
        call.result = {
          frozenAddr: '0xsn',
          freezeHeight: BigNumber.from(2),
          unfreezeHeight: BigNumber.from(3),
          votedAddr: '0x0000000000000000000000000000000000000000',
          voteHeight: BigNumber.from(0),
          releaseHeight: BigNumber.from(0),
        };
      }
    });
  });
});

test('refreshes the modal record and members when a new block arrives', async () => {
  const initial = createInitialInfo();
  const { rerender } = render(<Supernode supernodeInfo={initial} />);

  await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(2));
  expect(screen.getByText('SN')).toBeTruthy();
  expect(screen.getByTestId('members').textContent).toBe('0xcreator');
  expect(screen.getByTestId('members').getAttribute('data-removable')).toBe(
    'false',
  );

  mockInfo = createRawInfo({
    name: 'SN-2',
    state: BigNumber.from(3),
    founders: [
      {
        lockID: BigNumber.from(1),
        addr: '0xcreator',
        amount: BigNumber.from('1000000000000000000000'),
      },
      {
        lockID: BigNumber.from(2),
        addr: '0xpartner',
        amount: BigNumber.from('500000000000000000000'),
      },
    ],
  });
  mockTotalVoteAmount = BigNumber.from('4000000000000000000000');
  mockBlockNumber = 2;
  rerender(<Supernode supernodeInfo={initial} />);

  await waitFor(() => expect(screen.getByText('SN-2')).toBeTruthy());
  expect(screen.getByText('state-3')).toBeTruthy();
  expect(screen.getByTestId('members').textContent).toBe('0xcreator,0xpartner');
  expect(screen.getByText('4000.000000 SAFE')).toBeTruthy();
});
