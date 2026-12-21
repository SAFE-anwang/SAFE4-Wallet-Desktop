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
import { CheckCircleFilled } from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import { SRC20LockRecord } from '../../../../../../../structs/SRC20Locked';
import { ZERO } from '../../../../../../../utils/CurrentAmountUtils';
import Safescan from '../../../../../../components/Safescan';
import { groupSRC20WithdrawRecords } from './src20WithdrawGrouping';
import useSRC20WithdrawTransaction from './useSRC20WithdrawTransaction';
import SRC20WithdrawTokenTitle from './SRC20WithdrawTokenTitle';
import SRC20WithdrawRecordHeader from './SRC20WithdrawRecordHeader';
import SRC20WithdrawRecordRow from './SRC20WithdrawRecordRow';

const { Text } = Typography;

type GroupStatus = 'pending' | 'sending' | 'success' | 'error';

interface GroupState {
  status: GroupStatus;
  hash?: string;
  error?: string;
}

export default function BatchSRC20WithdrawModal({
  token,
  records,
  open,
  setOpen,
}: {
  token: Token;
  records: SRC20LockRecord[];
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { withdraw } = useSRC20WithdrawTransaction();
  const groups = useMemo(() => groupSRC20WithdrawRecords(records), [records]);
  const [stage, setStage] = useState<'list' | 'grouped'>('list');
  const [statuses, setStatuses] = useState<GroupState[]>([]);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string>();

  const totalAmount = useMemo(
    () =>
      records
        .reduce((total, record) => total.add(record.amount), ZERO)
        .toFixed(6),
    [records],
  );

  useEffect(() => {
    if (!open) {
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
  }, [open, groups]);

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
          // Sequential submission: wait for each receipt so group order and
          // partial failures stay predictable.
          // eslint-disable-next-line no-await-in-loop
          const hash = await withdraw(token, groups[index].records, {
            waitForReceipt: false,
          });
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
      <Button type="primary" onClick={() => setOpen(false)}>
        {t('wallet_send_status_close')}
      </Button>
    );
  } else if (running) {
    action = (
      <Button type="primary" loading disabled>
        {t('wallet_src20_lock_withdraw_sending')}
      </Button>
    );
  } else if (paused || hasStarted) {
    action = (
      <Button type="primary" onClick={run}>
        {t('wallet_src20_lock_withdraw_continue')}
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
      return t('wallet_src20_lock_withdraw_sending');
    }
    if (status === 'success') {
      return t('wallet_src20_lock_withdraw_success');
    }
    if (status === 'error') {
      return t('wallet_src20_lock_withdraw_failed');
    }
    return t('wallet_src20_lock_withdraw_pending');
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
      open={open}
      destroyOnClose
      footer={null}
      title={
        <SRC20WithdrawTokenTitle
          token={token}
          title={t('wallet_src20_lock_batch_withdraw')}
        />
      }
      closable={!running}
      maskClosable={!running}
      keyboard={!running}
      onCancel={() => {
        if (!running) {
          setOpen(false);
        }
      }}
      width={720}
    >
      <Divider style={{ marginTop: 0 }} />
      {stage === 'list' ? (
        <>
          <div style={{ marginTop: '16px' }}>
            <SRC20WithdrawRecordHeader />
          </div>
          <div
            style={{
              maxHeight: '320px',
              overflowY: 'auto',
              marginTop: '8px',
            }}
          >
            {records.map((record, index) => (
              <div key={record.id}>
                {index > 0 && <Divider style={{ margin: '8px 0' }} />}
                <SRC20WithdrawRecordRow
                  record={record}
                  symbol={token.symbol ?? ''}
                />
              </div>
            ))}
          </div>
        </>
      ) : (
        <Row gutter={[0, 8]} style={{ marginTop: '16px' }}>
          {groups.map((group, index) => {
            const state = statuses[index] ?? { status: 'pending' as const };
            const amount = group.records
              .reduce((total, record) => total.add(record.amount), ZERO)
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
                        {t('wallet_src20_lock_withdraw_group', {
                          index: index + 1,
                          total: groups.length,
                        })}
                      </Text>
                      <br />
                      <Text type="secondary">
                        {t('wallet_src20_lock_group_summary', {
                          count: group.records.length,
                          amount,
                          symbol: token.symbol,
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
        <Text type="secondary">{t('wallet_src20_lock_total')}:&nbsp;</Text>
        <Text strong>
          {t('wallet_src20_lock_group_summary', {
            count: records.length,
            amount: totalAmount,
            symbol: token.symbol,
          })}
        </Text>
      </Row>
      {stage === 'grouped' && (
        <Row justify="end" style={{ marginTop: '8px' }}>
          <Text type="secondary">
            {t('wallet_src20_lock_withdraw_progress', {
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
            <Button onClick={() => setOpen(false)} disabled={running}>
              {t('wallet_src20_lock_cancel')}
            </Button>
          )}
          {action}
        </Space>
      </Row>
    </Modal>
  );
}
