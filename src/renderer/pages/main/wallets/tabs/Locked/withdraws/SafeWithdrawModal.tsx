import { Alert, Button, Divider, Modal, Row, Space, Typography } from 'antd';
import { Contract } from 'ethers';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import TokenLogo from '../../../../../components/TokenLogo';
import TransactionHashAlert from '../../../../../components/TransactionHashAlert';
import TransactionErrorAlert from '../../../../../components/TransactionErrorAlert';
import SafeLockRecordHeader from '../components/SafeLockRecordHeader';
import SafeLockRecordRow from '../components/SafeLockRecordRow';
import useSafeWithdrawTransaction from './useSafeWithdrawTransaction';

const { Text } = Typography;

export default function SafeWithdrawModal({
  openWithdrawModal,
  setOpenWithdrawModal,
  selectedAccountRecord,
  accountManagerContract,
}: {
  openWithdrawModal: boolean;
  setOpenWithdrawModal: (open: boolean) => void;
  selectedAccountRecord: AccountRecord;
  accountManagerContract: Contract;
}) {
  const { t } = useTranslation();
  const { withdraw } = useSafeWithdrawTransaction(accountManagerContract);
  const [sending, setSending] = useState(false);
  const [txHash, setTxHash] = useState<string>();
  const [error, setError] = useState<any>();

  useEffect(() => {
    if (!openWithdrawModal) {
      setSending(false);
      setTxHash(undefined);
      setError(undefined);
    }
  }, [openWithdrawModal]);

  const doWithdraw = async () => {
    setSending(true);
    setError(undefined);
    try {
      const hash = await withdraw(selectedAccountRecord);
      if (hash) {
        setTxHash(hash);
      }
    } catch (cause: any) {
      setError(cause);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={openWithdrawModal}
      width={720}
      destroyOnClose
      footer={null}
      title={
        <Space align="center" size={8}>
          <TokenLogo width={32} height={32} />
          <Text strong style={{ fontSize: '22px' }}>
            {t('wallet_withdraw')} SAFE
          </Text>
        </Space>
      }
      closable={!sending}
      maskClosable={!sending}
      keyboard={!sending}
      onCancel={() => {
        if (!sending) {
          setOpenWithdrawModal(false);
        }
      }}
    >
      <Divider style={{ marginTop: 0 }} />
      {txHash && <TransactionHashAlert hash={txHash} />}
      <Alert
        type="info"
        showIcon
        message={
          <>
            {t('wallet_withdraw_lock_tip_prefix')}
            <Text strong>SAFE</Text>
            {t('wallet_withdraw_lock_tip_suffix')}
          </>
        }
      />
      <div style={{ marginTop: '16px' }}>
        <SafeLockRecordHeader />
        <div style={{ marginTop: '8px' }}>
          <SafeLockRecordRow record={selectedAccountRecord} mode="withdraw" />
        </div>
      </div>
      <TransactionErrorAlert error={error} />
      <Divider />
      <Row justify="end">
        <Space>
          {!txHash && (
            <Button
              onClick={() => setOpenWithdrawModal(false)}
              disabled={sending}
            >
              {t('wallet_cancel')}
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
            <Button type="primary" onClick={() => setOpenWithdrawModal(false)}>
              {t('wallet_send_status_close')}
            </Button>
          )}
        </Space>
      </Row>
    </Modal>
  );
}
