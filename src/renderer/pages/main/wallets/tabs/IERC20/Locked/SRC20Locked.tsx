import { Alert, Card, Col, Empty, Row, Typography } from 'antd';
import { Token } from '@uniswap/sdk';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlockNumber } from '../../../../../../state/application/hooks';
import AddressComponent from '../../../../../components/AddressComponent';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import useSRC20LockedRecords from '../../../../../../hooks/useSRC20LockedRecords';
import { SRC20LockRecord } from '../../../../../../structs/SRC20Locked';
import SRC20LockedRecordListView from './SRC20LockedRecordListView';
import SRC20WithdrawModal from './Withdraw/SRC20WithdrawModal';
import BatchSRC20WithdrawModal from './Withdraw/BatchSRC20WithdrawModal';

const { Text } = Typography;

// Placeholder subview: the SRC20 lock contract is read when it exists, but the
// write form is not wired up yet.
export default function SRC20Locked({
  token,
  refreshSignal,
}: {
  token: Token;
  // eslint-disable-next-line react/require-default-props
  refreshSignal?: number;
}) {
  const { t } = useTranslation();
  const blockNumber = useBlockNumber();
  const { created, lockAddress, records, loading, error, refresh, Render } =
    useSRC20LockedRecords(token.address);

  useEffect(() => {
    if (refreshSignal) {
      refresh();
    }
  }, [refreshSignal, refresh]);
  const [openSingleWithdrawModal, setOpenSingleWithdrawModal] = useState(false);
  const [singleWithdrawRecord, setSingleWithdrawRecord] =
    useState<SRC20LockRecord>();
  const [openBatchWithdrawModal, setOpenBatchWithdrawModal] = useState(false);
  const [batchWithdrawRecords, setBatchWithdrawRecords] = useState<
    SRC20LockRecord[]
  >([]);

  const lockedAmount = useMemo(
    () =>
      records
        .filter((record) => record.unlockHeight > blockNumber)
        .reduce((total, record) => total.add(record.amount), ZERO)
        .toFixed(6),
    [records, blockNumber],
  );

  const availableAmount = useMemo(
    () =>
      records
        .filter((record) => record.unlockHeight <= blockNumber)
        .reduce((total, record) => total.add(record.amount), ZERO)
        .toFixed(6),
    [records, blockNumber],
  );

  return (
    <>
      <Row gutter={16} style={{ marginBottom: '20px' }}>
        <Col span={12}>
          <Text type="secondary">{t('wallet_src20_lock_locked')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '24px' }}>
              {lockedAmount} {token.symbol}
            </Text>
          </div>
        </Col>
        <Col span={12}>
          <Text type="secondary">{t('wallet_src20_lock_available')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '24px' }}>
              {availableAmount} {token.symbol}
            </Text>
          </div>
        </Col>
      </Row>
      <Card
        id="src20-lock-records"
        title={
          <Row justify="space-between" align="middle" style={{ width: '100%' }}>
            <Col>{t('wallet_src20_lock_records')}</Col>
            {lockAddress && (
              <Col style={{ textAlign: 'right' }}>
                <div style={{ display: 'inline-block', textAlign: 'left' }}>
                  <Text type="secondary">
                    {t('wallet_src20_lock_contract_address')}
                  </Text>
                  <div style={{ marginTop: '4px' }}>
                    <AddressComponent address={lockAddress} copyable qrcode />
                  </div>
                </div>
              </Col>
            )}
          </Row>
        }
        style={{ marginBottom: '20px' }}
      >
        {(loading || created) && (
          <SRC20LockedRecordListView
            token={token}
            records={records}
            loading={loading}
            error={error}
            renderProgress={Render}
            onWithdraw={(record) => {
              setSingleWithdrawRecord(record);
              setOpenSingleWithdrawModal(true);
            }}
            onBatchWithdraw={(selected) => {
              setBatchWithdrawRecords(selected);
              setOpenBatchWithdrawModal(true);
            }}
          />
        )}
        {!loading && !created && (
          <div style={{ marginTop: '12px' }}>
            {error && (
              <Alert
                style={{ marginBottom: '10px' }}
                type="error"
                showIcon
                message={error}
              />
            )}
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('wallet_src20_lock_not_created')}
            />
          </div>
        )}
      </Card>
      {openSingleWithdrawModal && singleWithdrawRecord && (
        <SRC20WithdrawModal
          token={token}
          record={singleWithdrawRecord}
          open={openSingleWithdrawModal}
          setOpen={setOpenSingleWithdrawModal}
          onWithdrawn={refresh}
        />
      )}
      {openBatchWithdrawModal && batchWithdrawRecords.length > 0 && (
        <BatchSRC20WithdrawModal
          token={token}
          records={batchWithdrawRecords}
          open={openBatchWithdrawModal}
          setOpen={setOpenBatchWithdrawModal}
        />
      )}
    </>
  );
}
