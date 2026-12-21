import {
  Alert,
  Button,
  Col,
  Divider,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Typography,
} from 'antd';
import { JSBI } from '@uniswap/sdk';
import { ethers } from 'ethers';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb3React } from '@web3-react/core';
import { useDispatch } from 'react-redux';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import { EmptyContract } from '../../../../../../constants/SystemContracts';
import {
  useAccountManagerContract,
  useBatchLockOneCentContract,
  useBatchLockTenCentsContract,
} from '../../../../../../hooks/useContracts';
import EstimateTx from '../../../../../../utils/EstimateTx';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../state/transactions/hooks';
import { assetsAddPendingAccountRecord } from '../../../../../../state/assets/actions';
import { toPendingAccountRecordSnapshot } from '../../../../../../state/assets/reducer';
import { AppDispatch } from '../../../../../../state';
import TokenLogo from '../../../../../components/TokenLogo';
import TransactionHashAlert from '../../../../../components/TransactionHashAlert';
import TransactionErrorAlert from '../../../../../components/TransactionErrorAlert';
import SafeLockRecordHeader from '../components/SafeLockRecordHeader';
import SafeLockRecordRow from '../components/SafeLockRecordRow';

const { Text } = Typography;

function SafeAddLockDaysInput({
  selectedAccountRecord,
  close,
  setTxHash,
  onSendingChange,
}: {
  selectedAccountRecord: AccountRecord;
  close: () => void;
  setTxHash: (txHash: string) => void;
  // eslint-disable-next-line react/require-default-props
  onSendingChange?: (sending: boolean) => void;
}) {
  const { t } = useTranslation();
  const { id, recordUseInfo } = selectedAccountRecord;
  const isMemberOfNode = useMemo(() => {
    if (
      recordUseInfo &&
      recordUseInfo.frozenAddr &&
      recordUseInfo.frozenAddr !== EmptyContract.EMPTY
    ) {
      return true;
    }
    return false;
  }, [recordUseInfo]);
  const [addLockDay, setAddLockDay] = useState<string>(
    isMemberOfNode ? '360' : '',
  );
  const [addLockDayError, setAddLockDayError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [txHash, setLocalTxHash] = useState<string>();
  const [txError, setTxError] = useState<any>();

  const { contractAddress } = selectedAccountRecord;
  const accountManagerContractCandidate = useAccountManagerContract();
  const batchLockTencentsContract = useBatchLockTenCentsContract();
  const batchLockOnecentContract = useBatchLockOneCentContract();
  const accountManaggerContract = useMemo(() => {
    if (batchLockTencentsContract?.address === contractAddress) {
      return batchLockTencentsContract;
    }
    if (batchLockOnecentContract?.address === contractAddress) {
      return batchLockOnecentContract;
    }
    return accountManagerContractCandidate;
  }, [
    contractAddress,
    accountManagerContractCandidate,
    batchLockTencentsContract,
    batchLockOnecentContract,
  ]);
  const { provider, chainId } = useWeb3React();
  const activeAccount = useWalletsActiveAccount();
  const addTransaction = useTransactionAdder();
  const dispatch = useDispatch<AppDispatch>();

  const updateSending = (value: boolean) => {
    setSending(value);
    if (onSendingChange) {
      onSendingChange(value);
    }
  };

  const goNext = async () => {
    let errorMessage: string | undefined;
    if (!addLockDay) {
      errorMessage = t('please_enter') + t('wallet_locked_addLockDay');
    } else {
      try {
        const days = JSBI.BigInt(addLockDay);
        if (JSBI.greaterThan(JSBI.BigInt(1), days)) {
          errorMessage = t('enter_correct') + t('days');
        }
        if (JSBI.greaterThan(days, JSBI.BigInt(3666))) {
          errorMessage = t('enter_correct') + t('days');
        }
      } catch {
        errorMessage = t('enter_correct') + t('days');
      }
    }
    if (errorMessage) {
      setAddLockDayError(errorMessage);
      return;
    }
    if (!accountManaggerContract || !provider || !chainId) {
      return;
    }

    updateSending(true);
    setTxError(undefined);
    try {
      const data = accountManaggerContract.interface.encodeFunctionData(
        'addLockDay',
        [id, addLockDay],
      );
      let tx: ethers.providers.TransactionRequest = {
        to: accountManaggerContract.address,
        data,
        chainId,
      };
      tx = await EstimateTx(activeAccount, chainId, tx, provider, {
        doubleGasLimit: true,
      });
      const { signedTx, error } = await window.electron.wallet.signTransaction(
        activeAccount,
        tx,
      );
      if (error) {
        throw error;
      }
      if (!signedTx) {
        return;
      }
      const response = await provider.sendTransaction(signedTx);
      const { hash } = response;
      const input = response.data ?? data;
      addTransaction({ to: accountManaggerContract.address }, response, {
        call: {
          from: activeAccount,
          to: accountManaggerContract.address,
          input,
          value: '0',
        },
      });
      dispatch(
        assetsAddPendingAccountRecord({
          chainId,
          id: selectedAccountRecord.id,
          accountRecord: toPendingAccountRecordSnapshot(selectedAccountRecord),
          action: 'addLockDays',
          timestamp: Date.now(),
        }),
      );
      setLocalTxHash(hash);
      setTxHash(hash);
    } catch (cause: any) {
      setTxError(cause);
    } finally {
      updateSending(false);
    }
  };

  return (
    <Row>
      {txHash && (
        <Col span={24}>
          <TransactionHashAlert hash={txHash} />
        </Col>
      )}
      <Col span={24} style={{ marginTop: '16px' }}>
        <SafeLockRecordHeader />
        <div style={{ marginTop: '8px' }}>
          <SafeLockRecordRow
            record={selectedAccountRecord}
            mode="addLockDays"
          />
        </div>
      </Col>
      <Col span={24}>
        <Divider style={{ margin: '16px 0' }} />
        {isMemberOfNode && (
          <Alert
            style={{ marginBottom: '16px' }}
            showIcon
            type="info"
            message={t('wallet_addlockdays_tipfornode')}
          />
        )}
        <Text type="secondary" strong>
          {t('wallet_locked_addLockDay')}
        </Text>
        <br />
        {!isMemberOfNode && (
          <Input
            size="large"
            placeholder={t('enter') + t('wallet_locked_addLockDay')}
            style={{ width: '240px' }}
            onChange={(event) => {
              const input = event.target.value.trim();
              setAddLockDay(input);
              setAddLockDayError(undefined);
            }}
          />
        )}
        {isMemberOfNode && (
          <InputNumber
            size="large"
            defaultValue={360}
            step={360}
            min={360}
            max={3600}
            onKeyPress={(event) => event.preventDefault()}
            style={{ width: '240px' }}
            onChange={(value) => {
              setAddLockDay(String(value));
            }}
          />
        )}
        {addLockDayError && (
          <Alert
            style={{ marginTop: '8px' }}
            type="error"
            showIcon
            message={addLockDayError}
          />
        )}
      </Col>
      <Col span={24}>
        <TransactionErrorAlert error={txError} />
      </Col>
      <Col span={24}>
        <Divider />
        <Row justify="end">
          <Space>
            {!txHash && (
              <Button onClick={close} disabled={sending}>
                {t('wallet_cancel')}
              </Button>
            )}
            {!txHash && (
              <Button
                type="primary"
                loading={sending}
                disabled={sending}
                onClick={goNext}
              >
                {t('wallet_confirm_add')}
              </Button>
            )}
            {txHash && (
              <Button type="primary" onClick={close}>
                {t('wallet_send_status_close')}
              </Button>
            )}
          </Space>
        </Row>
      </Col>
    </Row>
  );
}

export default function SafeAddLockDaysModal({
  openAddModal,
  setOpenAddModal,
  selectedAccountRecord,
}: {
  openAddModal: boolean;
  setOpenAddModal: (open: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  selectedAccountRecord?: AccountRecord;
}) {
  const { t } = useTranslation();
  const [txHash, setTxHash] = useState<string>();
  const [sending, setSending] = useState(false);

  const cancel = useCallback(() => {
    if (sending) {
      return;
    }
    setOpenAddModal(false);
    if (txHash) {
      setTxHash(undefined);
    }
  }, [sending, setOpenAddModal, txHash]);

  return (
    <Modal
      footer={null}
      destroyOnClose
      width={720}
      title={
        <Space align="center" size={8}>
          <TokenLogo width={32} height={32} />
          <Text strong style={{ fontSize: '22px' }}>
            {t('wallet_locked_addLockDay')}
          </Text>
        </Space>
      }
      open={openAddModal}
      closable={!sending}
      maskClosable={!sending}
      keyboard={!sending}
      onCancel={cancel}
    >
      <Divider style={{ marginTop: 0 }} />
      {selectedAccountRecord && (
        <SafeAddLockDaysInput
          selectedAccountRecord={selectedAccountRecord}
          close={cancel}
          setTxHash={setTxHash}
          onSendingChange={setSending}
        />
      )}
    </Modal>
  );
}
