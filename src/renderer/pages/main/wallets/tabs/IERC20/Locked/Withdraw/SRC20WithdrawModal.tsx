import { Alert, Button, Divider, Modal, Row, Space } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import { SRC20LockRecord } from '../../../../../../../structs/SRC20Locked';
import TransactionHashAlert from '../../../../../../components/TransactionHashAlert';
import TransactionErrorAlert from '../../../../../../components/TransactionErrorAlert';
import useSRC20WithdrawTransaction from './useSRC20WithdrawTransaction';
import SRC20WithdrawTokenTitle from './SRC20WithdrawTokenTitle';
import SRC20WithdrawRecordHeader from './SRC20WithdrawRecordHeader';
import SRC20WithdrawRecordRow from './SRC20WithdrawRecordRow';

export default function SRC20WithdrawModal({
  token,
  record,
  open,
  setOpen,
  onWithdrawn,
}: {
  token: Token;
  record: SRC20LockRecord;
  open: boolean;
  setOpen: (open: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  onWithdrawn?: () => void;
}) {
  const { t } = useTranslation();
  const { withdraw } = useSRC20WithdrawTransaction();
  const [sending, setSending] = useState(false);
  const [txHash, setTxHash] = useState<string>();
  const [error, setError] = useState<any>();

  useEffect(() => {
    if (!open) {
      setSending(false);
      setTxHash(undefined);
      setError(undefined);
    }
  }, [open]);

  const doWithdraw = async () => {
    setSending(true);
    setError(undefined);
    try {
      const hash = await withdraw(token, [record], {
        waitForReceipt: false,
      });
      if (hash) {
        setTxHash(hash);
        if (onWithdrawn) {
          onWithdrawn();
        }
      }
    } catch (cause: any) {
      setError(cause);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      destroyOnClose
      footer={null}
      title={
        <SRC20WithdrawTokenTitle token={token} title={t('wallet_withdraw')} />
      }
      closable={!sending}
      maskClosable={!sending}
      keyboard={!sending}
      onCancel={() => {
        if (!sending) {
          setOpen(false);
        }
      }}
      width={700}
    >
      <Divider style={{ marginTop: 0 }} />
      {txHash && <TransactionHashAlert hash={txHash} />}
      <Alert
        type="info"
        showIcon
        message={t('wallet_withdraw_lock_tip', {
          symbol: token.symbol,
        })}
      />
      <div style={{ marginTop: '16px' }}>
        <SRC20WithdrawRecordHeader />
        <div style={{ marginTop: '8px' }}>
          <SRC20WithdrawRecordRow record={record} symbol={token.symbol ?? ''} />
        </div>
      </div>
      <TransactionErrorAlert error={error} />
      <Divider />
      <Row justify="end">
        <Space>
          {!txHash && (
            <Button onClick={() => setOpen(false)} disabled={sending}>
              {t('wallet_src20_lock_cancel')}
            </Button>
          )}
          {!txHash && (
            <Button
              type="primary"
              loading={sending}
              disabled={sending}
              onClick={doWithdraw}
            >
              {t('wallet_withdraw')}
            </Button>
          )}
          {txHash && (
            <Button type="primary" onClick={() => setOpen(false)}>
              {t('wallet_send_status_close')}
            </Button>
          )}
        </Space>
      </Row>
    </Modal>
  );
}
