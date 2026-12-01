import { useEffect, useState } from 'react';
import { Alert, Button, Col, Input, Row, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import { useBlockNumber } from '../../../../../../state/application/hooks';
import {
  AccountRecord,
  formatAccountRecord,
} from '../../../../../../structs/AccountManager';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import AccountRecordListView, {
  AccountRecordsModeProps,
} from '../AccountRecordListView';
import useContractAccountRecords from '../useContractAccountRecords';
import useRecordActions from '../useRecordActions';

const { Text } = Typography;

export default function AllQueryModeView({
  contract,
  normal,
  renderType,
}: AccountRecordsModeProps) {
  const { t } = useTranslation();
  const account = useWalletsActiveAccount();
  const blockNumber = useBlockNumber();
  const page = useContractAccountRecords({ contract, normal });
  const { actions, modals } = useRecordActions(contract);
  const [reward, setReward] = useState<AccountRecord>();

  useEffect(() => {
    let cancelled = false;
    const loadReward = async () => {
      if (!normal || !contract || !account) {
        return;
      }
      try {
        const raw = await contract.callStatic.getRecord0(account);
        if (!cancelled) {
          setReward({
            ...formatAccountRecord(raw),
            contractAddress: contract.address,
          });
        }
      } catch {
        // Keep the previous reward until the next successful refresh.
      }
    };
    loadReward();
    return () => {
      cancelled = true;
    };
  }, [normal, contract, account, blockNumber]);

  return (
    <>
      <Input.Search
        value={page.search.value}
        onChange={page.search.onChange}
        onSearch={page.search.onSearch}
        size="large"
        placeholder={t('wallet_locked_placehold_inputAccountRecordId')}
      />
      {reward && page.pagination.current === 1 && !page.queryId && normal && (
        <Alert
          style={{ marginTop: '20px' }}
          type="info"
          message={
            <Row>
              <Col span={20}>
                <Text strong>挖矿奖励: {reward.amount.toFixed(6)} SAFE</Text>
                <br />
                <Text type="secondary">
                  通过创建超级节点以及主节点来参与 SAFE4
                  网络治理,对超级节点进行投票,获取挖矿奖励.您可以随时从锁仓账户中提现当前累计的奖励.
                </Text>
              </Col>
              <Col span={4}>
                <Button
                  disabled={!reward.amount.greaterThan(ZERO)}
                  type="primary"
                  style={{ float: 'right', marginTop: '5px' }}
                  onClick={() => actions.withdraw(reward)}
                >
                  提现
                </Button>
              </Col>
            </Row>
          }
        />
      )}
      <AccountRecordListView
        checkedIds={undefined}
        records={page.records}
        loading={page.loading}
        error={page.error}
        pagination={page.pagination}
        renderType={renderType}
        actions={actions}
      />
      {modals}
    </>
  );
}
