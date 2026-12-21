import { render, screen } from '@testing-library/react';
import { BigNumber } from 'ethers';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import SupernodeBaseInfo from '../renderer/pages/main/supernodes/SupernodeBaseInfo';
import { formatSupernodeInfo } from '../renderer/structs/Supernode';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));
jest.mock('../renderer/pages/main/supernodes/NodeState', () => ({
  RenderNodeState: (state: number) => `state-${state}`,
}));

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

const createInfo = () => {
  const info = formatSupernodeInfo({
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
  });
  info.totalAmount = CurrencyAmount.ether(
    JSBI.BigInt('3000000000000000000000'),
  );
  return info;
};

test('renders the supernode fields and incentive plan', () => {
  render(
    <SupernodeBaseInfo
      supernodeInfo={createInfo()}
      totalVoteAmount={CurrencyAmount.ether(
        JSBI.BigInt('2000000000000000000000'),
      )}
    />,
  );
  expect(screen.getByText('7')).toBeTruthy();
  expect(screen.getByText('state-1')).toBeTruthy();
  expect(screen.getByText('0xsn')).toBeTruthy();
  expect(screen.getByText('SN')).toBeTruthy();
  expect(screen.getByText('0xcreator')).toBeTruthy();
  expect(screen.getByText('1000.000000 SAFE')).toBeTruthy();
  expect(screen.getByText('2000.000000 SAFE')).toBeTruthy();
  expect(screen.getByText('enode://node')).toBeTruthy();
  expect(screen.getByText('supernode')).toBeTruthy();
  expect(screen.getByText(/10%/)).toBeTruthy();
  expect(screen.getAllByText(/45%/)).toHaveLength(2);
});

test('falls back to the snapshot vote amount', () => {
  render(<SupernodeBaseInfo supernodeInfo={createInfo()} />);
  expect(screen.getByText('3000.000000 SAFE')).toBeTruthy();
});
