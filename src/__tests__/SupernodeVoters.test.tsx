import { render, screen } from '@testing-library/react';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import { utils } from 'ethers';
import SupernodeVoters from '../renderer/pages/main/supernodes/SupernodeVoters';

let tableProps: any;
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../renderer/pages/components/AddressComponent', () => ({
  __esModule: true,
  default: ({ address }: any) => <span>{address}</span>,
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Alert: ({ message }: any) => <div>{message}</div>,
    Progress: () => null,
    Table: (props: any) => {
      tableProps = props;
      return <div data-testid="table" />;
    },
    Typography: { Text: Box },
  };
});

const amount = (value: number) =>
  CurrencyAmount.ether(JSBI.BigInt(utils.parseEther(String(value)).toString()));

const voters = Array.from({ length: 12 }, (_, index) => ({
  address: `0xvoter${index}`,
  votes: amount(index + 1),
}));

const votersData: any = {
  voters,
  totalVotes: amount(78),
  totalVoterCount: 12,
  loading: false,
};

test('uses 10 rows per page without sortable columns', () => {
  render(<SupernodeVoters votersData={votersData} />);
  expect(tableProps.dataSource).toHaveLength(12);
  expect(tableProps.pagination.pageSize).toBe(10);
  tableProps.columns.forEach((column: any) => {
    expect(column.sorter).toBeUndefined();
    expect(column.defaultSortOrder).toBeUndefined();
  });
  expect(Number(tableProps.dataSource[0].votes.toFixed(2))).toBeGreaterThan(
    Number(tableProps.dataSource[11].votes.toFixed(2)),
  );
});

test('renders the voter share percentage', () => {
  render(<SupernodeVoters votersData={votersData} />);
  const shareColumn = tableProps.columns.find(
    (column: any) => column.key === 'voteShare',
  );
  render(<>{shareColumn.render(null, voters[0])}</>);
  expect(screen.getByText('1.28%')).toBeTruthy();
});
