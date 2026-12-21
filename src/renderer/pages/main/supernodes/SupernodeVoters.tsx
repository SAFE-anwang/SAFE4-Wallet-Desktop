import { Alert, Progress, Table, Typography } from 'antd';
import { useMemo } from 'react';
import { ColumnsType } from 'antd/es/table';
import { useTranslation } from 'react-i18next';
import AddressComponent from '../../components/AddressComponent';
import {
  getVoterShare,
  SupernodeVoter,
  SupernodeVotersData,
} from '../../../hooks/useSupernodeVoters';

const { Text } = Typography;

const PAGE_SIZE = 10;

export default function SupernodeVoters({
  votersData,
}: {
  votersData: SupernodeVotersData;
}) {
  const { t } = useTranslation();
  const { voters, totalVotes, loading, error } = votersData;
  const sortedVoters = useMemo(
    () =>
      [...voters].sort(
        (a, b) => Number(b.votes.toFixed(2)) - Number(a.votes.toFixed(2)),
      ),
    [voters],
  );
  const columns: ColumnsType<SupernodeVoter> = [
    {
      title: t('address'),
      dataIndex: 'address',
      key: 'address',
      render: (addr) => (
        <div style={{ width: '70%' }}>
          <AddressComponent address={addr} qrcode copyable />
        </div>
      ),
    },
    {
      title: t('votes'),
      dataIndex: 'votes',
      key: 'votes',
      render: (votes) => <Text strong>{votes.toFixed(2)}</Text>,
    },
    {
      title: t('wallet_members_vote_share'),
      key: 'voteShare',
      render: (_, voter) => {
        const { percent } = getVoterShare(voters, totalVotes, voter.address);
        return (
          <div>
            <Text type="secondary">{percent.toFixed(2)}%</Text>
            <Progress
              style={{ marginBottom: 0, marginTop: '4px' }}
              percent={Math.min(100, percent)}
              size="small"
              showInfo={false}
              strokeColor="#52c41a"
            />
          </div>
        );
      },
    },
  ];
  return (
    <>
      {error && (
        <Alert
          style={{ marginTop: '10px' }}
          type="error"
          showIcon
          message={error}
        />
      )}
      <Table
        style={{ marginTop: '10px' }}
        loading={loading}
        dataSource={sortedVoters}
        columns={columns}
        rowKey="address"
        pagination={{
          pageSize: PAGE_SIZE,
          showSizeChanger: false,
          total: voters.length,
        }}
      />
    </>
  );
}
