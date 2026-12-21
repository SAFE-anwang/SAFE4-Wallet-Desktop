import { CheckCircleFilled } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Modal,
  Row,
  Space,
  Typography,
} from 'antd';
import { CurrencyAmount } from '@uniswap/sdk';
import { Contract } from 'ethers';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import Safescan from '../../../../../components/Safescan';
import TokenLogo from '../../../../../components/TokenLogo';
import SafeLockRecordHeader from '../components/SafeLockRecordHeader';
import SafeLockRecordRow from '../components/SafeLockRecordRow';
import { groupSAFEWithdrawRecords } from './safeWithdrawGrouping';
import useSafeBatchWithdrawTransaction from './useSafeBatchWithdrawTransaction';

const { Text } = Typography;

type GroupStatus = 'pending' | 'sending' | 'success' | 'error';

interface GroupState {
  status: GroupStatus;
  hash?: string;
  error?: string;
}

export default function BatchWithdrawModal({
  openBatchWithdrawModal,
  setOpenBatchWithdrawModal,
  accountRecords,
  accountManagerContract,
}: {
  openBatchWithdrawModal: boolean;
  setOpenBatchWithdrawModal: (openBatchWithdrawModal: boolean) => void;
  accountRecords: AccountRecord[];
  accountManagerContract: Contract;
}) {
  const { t } = useTranslation();
  const { withdraw } = useSafeBatchWithdrawTransaction(accountManagerContract);
  const groups = useMemo(
    () => groupSAFEWithdrawRecords(accountRecords),
    [accountRecords],
  );
  const [stage, setStage] = useState<'list' | 'grouped'>('list');
  const [statuses, setStatuses] = useState<GroupState[]>([]);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string>();

  const totalAmount = useMemo(
    () =>
      accountRecords
        .reduce(
          (total, record) => total.add(record.amount),
          CurrencyAmount.ether('0'),
        )
        .toFixed(6),
    [accountRecords],
  );

  useEffect(() => {
    if (!openBatchWithdrawModal) {
      setStage('list');
      setStatuses([]);
      setRunning(false);
      setPaused(false);
      setError(undefined);
      return;
    }
    setStage('list');
    setStatuses(groups.map(() => ({ status: 'pending' })));
    setRunning(false);
    setPaused(false);
    setError(undefined);
  }, [openBatchWithdrawModal, groups]);

  const run = async () => {
    if (running || groups.length === 0) {
      return;
    }
    setStage('grouped');
    setRunning(true);
    setPaused(false);
    setError(undefined);
    let next: GroupState[] = groups.map(
      (_, index) => statuses[index] ?? { status: 'pending' },
    );
    for (let index = 0; index < groups.length; index += 1) {
      if (next[index].status !== 'success') {
        next = next.map((state, stateIndex) =>
          stateIndex === index ? { status: 'sending' as const } : state,
        );
        setStatuses(next);
        try {
          // Sequential submission keeps group order and partial failures
          // predictable. Withdrawals intentionally do not wait for receipts.
          // eslint-disable-next-line no-await-in-loop
          const hash = await withdraw(groups[index].records);
          if (!hash) {
            next = next.map((state, stateIndex) =>
              stateIndex === index ? { status: 'pending' as const } : state,
            );
            setStatuses(next);
            setPaused(true);
            break;
          }
          next = next.map((state, stateIndex) =>
            stateIndex === index ? { status: 'success' as const, hash } : state,
          );
          setStatuses(next);
        } catch (cause: any) {
          const message = cause?.reason ?? cause?.message ?? String(cause);
          next = next.map((state, stateIndex) =>
            stateIndex === index
              ? { status: 'error' as const, error: message }
              : state,
          );
          setStatuses(next);
          setError(message);
          setPaused(true);
          break;
        }
      }
    }
    setRunning(false);
  };

  const completed = statuses.filter(
    (state) => state.status === 'success',
  ).length;
  const allSuccess = groups.length > 0 && completed === groups.length;
  const hasStarted = statuses.some(
    (state) => state.status === 'success' || state.status === 'error',
  );

  let action = null;
  if (stage === 'list') {
    action = (
      <Button type="primary" onClick={run}>
        {t('wallet_withdraw')}
      </Button>
    );
  } else if (allSuccess) {
    action = (
      <Button type="primary" onClick={() => setOpenBatchWithdrawModal(false)}>
        {t('wallet_send_status_close')}
      </Button>
    );
  } else if (running) {
    action = (
      <Button type="primary" loading disabled>
        {t('wallet_batch_sending')}
      </Button>
    );
  } else if (paused || hasStarted) {
    action = (
      <Button type="primary" onClick={run}>
        {t('wallet_batch_continue')}
      </Button>
    );
  } else {
    action = (
      <Button type="primary" onClick={run}>
        {t('wallet_withdraw')}
      </Button>
    );
  }

  const statusLabel = (status: GroupStatus) => {
    if (status === 'sending') {
      return t('wallet_batch_sending');
    }
    if (status === 'success') {
      return t('wallet_batch_success');
    }
    if (status === 'error') {
      return t('wallet_batch_failed');
    }
    return t('wallet_batch_pending');
  };

  const statusColor = (status: GroupStatus) => {
    if (status === 'success') {
      return 'success';
    }
    if (status === 'error') {
      return 'danger';
    }
    return 'secondary';
  };

  return (
    <Modal
      open={openBatchWithdrawModal}
      destroyOnClose
      footer={null}
      title={
        <Space align="center" size={8}>
          <TokenLogo width={32} height={32} />
          <Text strong style={{ fontSize: '22px' }}>
            {t('wallet_batch_withdraw')} SAFE
          </Text>
        </Space>
      }
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      onCancel={() => {
        if (!running) {
          setOpenBatchWithdrawModal(false);
        }
      }}
      width={720}
    >
      <Divider style={{ marginTop: 0 }} />
      {stage === 'list' ? (
        <div style={{ marginTop: '16px' }}>
          <SafeLockRecordHeader />
          <div
            style={{
              maxHeight: '320px',
              overflowY: 'auto',
              marginTop: '8px',
            }}
          >
            {accountRecords.map((record, index) => (
              <div key={record.id}>
                {index > 0 && <Divider style={{ margin: '8px 0' }} />}
                <SafeLockRecordRow record={record} mode="withdraw" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <Row gutter={[0, 8]} style={{ marginTop: '16px' }}>
          {groups.map((group, index) => {
            const state = statuses[index] ?? { status: 'pending' as const };
            const amount = group.records
              .reduce(
                (total, record) => total.add(record.amount),
                CurrencyAmount.ether('0'),
              )
              .toFixed(6);
            const ids = group.records
              .map((groupRecord) => `${groupRecord.id}`)
              .join(', ');
            return (
              <Col span={24} key={group.key}>
                <Card size="small">
                  <Row justify="space-between" align="middle">
                    <div>
                      <Text strong>
                        {t('wallet_batch_group', {
                          index: index + 1,
                          total: groups.length,
                        })}
                      </Text>
                      <br />
                      <Text type="secondary">
                        {t('wallet_batch_group_summary', {
                          count: group.records.length,
                          amount,
                          symbol: 'SAFE',
                        })}
                      </Text>
                    </div>
                    <Text type={statusColor(state.status)}>
                      {statusLabel(state.status)}
                    </Text>
                  </Row>
                  <Text
                    type="secondary"
                    ellipsis={{ tooltip: ids }}
                    style={{ display: 'block', marginTop: '4px' }}
                  >
                    {ids}
                  </Text>
                  {state.hash && (
                    <Alert
                      style={{ marginTop: '8px' }}
                      type="success"
                      message={
                        <Space size={4}>
                          <CheckCircleFilled style={{ color: '#0bc50b' }} />
                          <Text copyable={{ text: state.hash }}>
                            {state.hash}
                          </Text>
                          <Safescan url={`/tx/${state.hash}`} />
                        </Space>
                      }
                    />
                  )}
                  {state.error && (
                    <Alert
                      style={{ marginTop: '8px' }}
                      type="error"
                      showIcon
                      message={state.error}
                    />
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
      <Row justify="end" align="middle" style={{ marginTop: '12px' }}>
        <Text type="secondary">{t('wallet_batch_total')}:&nbsp;</Text>
        <Text strong>
          {t('wallet_batch_group_summary', {
            count: accountRecords.length,
            amount: totalAmount,
            symbol: 'SAFE',
          })}
        </Text>
      </Row>
      {stage === 'grouped' && (
        <Row justify="end" style={{ marginTop: '8px' }}>
          <Text type="secondary">
            {t('wallet_batch_progress', {
              completed,
              total: groups.length,
            })}
          </Text>
        </Row>
      )}
      {error && (
        <Alert
          style={{ marginTop: '10px' }}
          type="error"
          showIcon
          message={error}
        />
      )}
      <Divider />
      <Row justify="end">
        <Space>
          {!allSuccess && (
            <Button
              onClick={() => setOpenBatchWithdrawModal(false)}
              disabled={running}
            >
              {t('wallet_cancel')}
            </Button>
          )}
          {action}
        </Space>
      </Row>
    </Modal>
  );
}
