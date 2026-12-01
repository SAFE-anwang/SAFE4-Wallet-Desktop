import {
  Alert,
  Button,
  Col,
  Divider,
  InputNumber,
  List,
  Modal,
  Progress,
  Row,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import {
  CheckCircleFilled,
  CloseCircleFilled,
  LockOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { ethers } from 'ethers';
import { ReactElement, useEffect, useMemo, useState } from 'react';
import { useWeb3React } from '@web3-react/core';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import { useAccountManagerContract } from '../../../../../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../state/transactions/hooks';
import { assetsAddPendingAccountRecord } from '../../../../../../state/assets/actions';
import { toPendingAccountRecordSnapshot } from '../../../../../../state/assets/reducer';
import { AppDispatch } from '../../../../../../state';
import {
  useBlockNumber,
  useTimestamp,
} from '../../../../../../state/application/hooks';
import EstimateTx from '../../../../../../utils/EstimateTx';
import { DateTimeFormat } from '../../../../../../utils/DateUtils';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import Safescan, {
  SafescanComponentType,
} from '../../../../../components/Safescan';

const { Text } = Typography;

// Every record must be broadcast one by one so the node keeps the nonce order.
/* eslint-disable no-await-in-loop */

const MAX_ADD_LOCK_DAYS = 3666;

interface BatchTxStatus {
  status: 0 | 1 | 2;
  txHash?: string;
  error?: string;
}

export default function BatchAddLockDays({
  open,
  accountRecords,
  onClose,
  linear = false,
  presetDays,
  linearPreset,
}: {
  open: boolean;
  accountRecords: AccountRecord[];
  // The argument tells the parent whether at least one transaction was sent,
  // so an untouched modal does not discard the current selection.
  onClose: (executed: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  linear?: boolean;
  // Node lock records always append the same amount of days.
  // eslint-disable-next-line react/require-default-props
  presetDays?: number;
  // Node lock linear records start at `start` and grow by `step` per record.
  // eslint-disable-next-line react/require-default-props
  linearPreset?: { start: number; step: number };
}) {
  const { t } = useTranslation();
  const { provider, chainId } = useWeb3React();
  const activeAccount = useWalletsActiveAccount();
  const accountManagerContract = useAccountManagerContract(true);
  const addTransaction = useTransactionAdder();
  const dispatch = useDispatch<AppDispatch>();
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const [days, setDays] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [failedIndex, setFailedIndex] = useState<number>();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [statuses, setStatuses] = useState<Record<number, BatchTxStatus>>({});
  const daysForIndex = (index: number) => {
    if (linear) {
      if (linearPreset) {
        return linearPreset.start + linearPreset.step * index;
      }
      return (days ?? 0) * (index + 1);
    }
    return presetDays ?? days ?? 0;
  };
  const totalAmount = useMemo(
    () =>
      accountRecords
        .reduce(
          (total, record) => (record.amount ? total.add(record.amount) : total),
          ZERO,
        )
        .toFixed(6),
    [accountRecords],
  );
  const presetLinearStep = linearPreset?.step;
  useEffect(() => {
    if (open) {
      setDays(presetDays ?? presetLinearStep ?? null);
      setError(undefined);
      setFailedIndex(undefined);
      setSending(false);
      setSent(0);
      setCompleted(false);
      setStatuses({});
    }
  }, [open, presetDays, presetLinearStep]);
  const updateStatus = (id: number, status: BatchTxStatus) =>
    setStatuses((previous) => ({ ...previous, [id]: status }));
  const run = async (startIndex: number) => {
    if (!accountManagerContract || !provider || !chainId || !days) {
      return;
    }
    setSending(true);
    setError(undefined);
    setCompleted(false);
    setSent(startIndex);
    for (let index = startIndex; index < accountRecords.length; index += 1) {
      const record = accountRecords[index];
      const addDays = daysForIndex(index);
      updateStatus(record.id, { status: 2 });
      try {
        const data = accountManagerContract.interface.encodeFunctionData(
          'addLockDay',
          [record.id, addDays],
        );
        let tx: ethers.providers.TransactionRequest = {
          to: accountManagerContract.address,
          data,
          chainId,
        };
        // The node keeps its own nonce sequence; every record is broadcast in
        // order and awaited one by one.
        tx = await EstimateTx(activeAccount, chainId, tx, provider, {
          doubleGasLimit: true,
        });
        const { signedTx, error: signError } =
          await window.electron.wallet.signTransaction(activeAccount, tx);
        if (signError) {
          throw signError;
        }
        if (!signedTx) {
          throw new Error('签名失败');
        }
        const response = await provider.sendTransaction(signedTx);
        addTransaction({ to: accountManagerContract.address }, response, {
          call: {
            from: activeAccount,
            to: accountManagerContract.address,
            input: data,
            value: '0',
          },
        });
        updateStatus(record.id, { status: 1, txHash: response.hash });
        dispatch(
          assetsAddPendingAccountRecord({
            chainId,
            id: record.id,
            accountRecord: toPendingAccountRecordSnapshot(record),
            action: 'addLockDays',
            timestamp: Date.now(),
          }),
        );
        setSent(index + 1);
        setFailedIndex(undefined);
      } catch (cause) {
        updateStatus(record.id, {
          status: 0,
          error: cause instanceof Error ? cause.message : String(cause),
        });
        setFailedIndex(index);
        setError(cause instanceof Error ? cause.message : String(cause));
        setSending(false);
        return;
      }
    }
    setSending(false);
    setCompleted(true);
  };
  const confirm = () => {
    if (days === null || days === undefined) {
      setError(t('please_enter') + t('wallet_locked_addLockDay'));
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > MAX_ADD_LOCK_DAYS) {
      setError(t('enter_correct') + t('days'));
      return;
    }
    if (
      linear &&
      !linearPreset &&
      days * accountRecords.length > MAX_ADD_LOCK_DAYS
    ) {
      setError(
        `线性追加后第 ${accountRecords.length} 条将达到 ${
          days * accountRecords.length
        } 天，超过 ${MAX_ADD_LOCK_DAYS} 天上限`,
      );
      return;
    }
    run(0);
  };
  const total = accountRecords.length;
  const canClose = !sending;
  let actionButton: ReactElement;
  if (failedIndex !== undefined && !sending && !completed) {
    actionButton = (
      <Button type="primary" onClick={() => run(failedIndex)}>
        重试剩余
      </Button>
    );
  } else if (completed) {
    actionButton = (
      <Button type="primary" onClick={() => onClose(sent > 0)}>
        关闭
      </Button>
    );
  } else {
    actionButton = (
      <Button
        type="primary"
        loading={sending}
        disabled={sending || total === 0}
        onClick={confirm}
      >
        确认批量追加
      </Button>
    );
  }
  return (
    <Modal
      open={open}
      width={750}
      title={linear ? '追加线性锁仓天数' : '批量追加锁仓天数'}
      footer={null}
      closable={canClose}
      maskClosable={canClose}
      onCancel={() => {
        if (canClose) onClose(sent > 0);
      }}
    >
      <Divider />
      <Row>
        <Col span={24}>
          <Text style={{ float: 'right' }} type="secondary">
            共 {total} 笔 · 合计 {totalAmount} SAFE
          </Text>
        </Col>
      </Row>

      <List
        size="small"
        style={{ marginTop: '10px', maxHeight: '300px', overflowY: 'auto' }}
        dataSource={accountRecords}
        renderItem={(record: AccountRecord) => {
          const locked = record.unlockHeight > blockNumber;
          const unlockTime =
            ((record.unlockHeight - blockNumber) * 30 + timestamp) * 1000;
          const status = statuses[record.id];
          return (
            <List.Item>
              <div style={{ width: '100%' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: linear
                      ? '130px 175px 90px minmax(0, 1fr)'
                      : '130px 175px minmax(0, 1fr)',
                    alignItems: 'center',
                    columnGap: '12px',
                    width: '100%',
                  }}
                >
                  <Text strong style={{ textAlign: 'left' }}>
                    ID {record.id}
                  </Text>
                  <div style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                    {locked ? (
                      <Tooltip title={`解锁高度: ${record.unlockHeight}`}>
                        <Text type="secondary">
                          {DateTimeFormat(unlockTime)}
                        </Text>
                      </Tooltip>
                    ) : (
                      <Text type="success">已解锁</Text>
                    )}
                  </div>
                  {linear && (
                    <Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
                      +{daysForIndex(accountRecords.indexOf(record))} 天
                    </Text>
                  )}
                  <Text
                    strong
                    style={{
                      textAlign: 'right',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {locked && (
                      <>
                        <LockOutlined />{' '}
                      </>
                    )}
                    {record.amount ? record.amount.toFixed(6) : '0.000000'} SAFE
                  </Text>
                </div>
                {status && (
                  <div style={{ marginTop: '4px' }}>
                    {status.status === 2 && (
                      <Text type="secondary">
                        <SyncOutlined spin /> 发送中…
                      </Text>
                    )}
                    {status.status === 1 && (
                      <Alert
                        style={{ marginTop: '4px' }}
                        type="success"
                        message={
                          <Space size={4}>
                            <CheckCircleFilled style={{ color: '#0bc50b' }} />
                            <Text copyable>{status.txHash}</Text>
                            <Safescan
                              type={SafescanComponentType.Link}
                              url={`/tx/${status.txHash}`}
                            />
                          </Space>
                        }
                      />
                    )}
                    {status.status === 0 && (
                      <Text type="danger">
                        <CloseCircleFilled /> {status.error}
                      </Text>
                    )}
                  </div>
                )}
              </div>
            </List.Item>
          );
        }}
      />
      <Divider style={{ margin: '12px 0' }} />
      <Text strong>
        {linear
          ? `${t('wallet_locked_addLockDay')}（线性基数）`
          : t('wallet_locked_addLockDay')}
      </Text>
      <InputNumber
        style={{ width: '100%', marginTop: '8px' }}
        min={1}
        max={MAX_ADD_LOCK_DAYS}
        precision={0}
        value={days}
        disabled={sending || completed || !!presetDays || !!linearPreset}
        placeholder={`1 ~ ${MAX_ADD_LOCK_DAYS} ${t('days')}`}
        onChange={(value) => {
          setDays(value as number);
          setError(undefined);
        }}
      />
      {(sending || sent > 0) && (
        <Progress
          style={{ marginTop: '12px' }}
          percent={total > 0 ? Math.round((sent * 100) / total) : 0}
          format={() => `${sent}/${total}`}
        />
      )}
      {completed && (
        <Alert
          style={{ marginTop: '12px' }}
          type="success"
          showIcon
          message={`已完成 ${total} 笔追加锁仓天数`}
        />
      )}
      {error && (
        <Alert
          style={{ marginTop: '12px' }}
          type="error"
          showIcon
          message={error}
          description={
            failedIndex !== undefined
              ? `ID ${accountRecords[failedIndex]?.id} 发送失败，已发送 ${sent}/${total} 笔`
              : undefined
          }
        />
      )}
      <div style={{ marginTop: '16px', textAlign: 'right' }}>
        <Button
          style={{ marginRight: '8px' }}
          disabled={sending}
          onClick={() => onClose(sent > 0)}
        >
          取消
        </Button>
        {actionButton}
      </div>
    </Modal>
  );
}
