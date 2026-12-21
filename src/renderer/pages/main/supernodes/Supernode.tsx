import { useMemo, useState } from 'react';
import { Alert, Card, Divider, TabsProps, Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import { SupernodeInfo } from '../../../structs/Supernode';
import useSupernodeDetail from '../../../hooks/useSupernodeDetail';
import useSupernodeVoters from '../../../hooks/useSupernodeVoters';
import Members from '../../components/Members';
import SupernodeBaseInfo from './SupernodeBaseInfo';
import SupernodeVoters from './SupernodeVoters';

export default ({ supernodeInfo }: { supernodeInfo: SupernodeInfo }) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('1');
  // The list refreshes every block and hands us a snapshot, so reload the node
  // record here instead of relying on the props staying up to date.
  const {
    info: syncedInfo,
    totalVoteAmount,
    error: detailError,
  } = useSupernodeDetail(supernodeInfo.addr, supernodeInfo);
  const node = syncedInfo ?? supernodeInfo;
  const votersData = useSupernodeVoters(node.addr, {
    // Both tabs depend on voter data: the voters table itself and the per-member
    // vote share shown on the members tab. Keep it in sync while the modal is open.
    autoRefresh: true,
  });

  const items: TabsProps['items'] = useMemo(() => {
    return [
      {
        key: '1',
        label: (
          <>
            {t('wallet_supernodes_incentiveplan_creator')}{' '}
            <Divider type="vertical" />{' '}
            {t('wallet_supernodes_incentiveplan_members')}
          </>
        ),
        children: (
          <Members
            memberInfos={node.founders}
            // 移除合伙人的合约执行函数尚未确定，暂时隐藏操作列。
            removable={false}
            votersData={votersData}
          />
        ),
      },
      {
        key: '2',
        label: `${t('wallet_supernodes_incentiveplan_voters')}(${votersData.totalVoterCount})`,
        children: <SupernodeVoters votersData={votersData} />,
      },
    ];
  }, [node, votersData, t]);

  return (
    <Card
      title={t('wallet_supernodes_detail')}
      style={{ width: '100%', marginTop: '50px' }}
    >
      {detailError && (
        <Alert
          style={{ marginBottom: '10px' }}
          type="error"
          showIcon
          message={detailError}
        />
      )}
      <SupernodeBaseInfo
        supernodeInfo={node}
        totalVoteAmount={totalVoteAmount}
      />
      <Divider />
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={items} />
    </Card>
  );
};
