import { Alert, Button, Col, Divider, Row, Typography } from 'antd';
import { ethers } from 'ethers';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb3React } from '@web3-react/core';
import { Token } from '@uniswap/sdk';
import TransactionHashAlert from '../../../../../../components/TransactionHashAlert';
import { useSRC20LockFactoryContract } from '../../../../../../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../../state/transactions/hooks';
import EstimateTx from '../../../../../../../utils/EstimateTx';
import { GetDiffInDays } from '../../../../../../../utils/DateUtils';
import AddressComponent from '../../../../../../components/AddressComponent';
import useSRC20LockApproval from './useSRC20LockApproval';

const { Text } = Typography;

export default function SRC20BatchLockModalConfirm({
  token,
  perLockAmount,
  lockTimes,
  startLockMonth,
  periodMonth,
  toAddress,
  close,
  onLocked,
}: {
  token: Token;
  perLockAmount: string;
  lockTimes: number;
  startLockMonth: string;
  periodMonth: number;
  toAddress: string;
  close: () => void;
  // eslint-disable-next-line react/require-default-props
  onLocked?: () => void;
}) {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const factory = useSRC20LockFactoryContract();
  const addTransaction = useTransactionAdder();
  const [lockSending, setLockSending] = useState(false);
  const [lockHash, setLockHash] = useState<string>();
  const [lockError, setLockError] = useState<string>();

  const perAmountRaw = useMemo(
    () => ethers.utils.parseUnits(perLockAmount, token.decimals),
    [perLockAmount, token.decimals],
  );
  const totalAmountRaw = useMemo(
    () => perAmountRaw.mul(lockTimes),
    [perAmountRaw, lockTimes],
  );
  const totalLockAmount = ethers.utils.formatUnits(
    totalAmountRaw,
    token.decimals,
  );
  const approval = useSRC20LockApproval({ token, amountRaw: totalAmountRaw });

  const doBatchLock = useCallback(async () => {
    if (!factory || !provider || !chainId) {
      return;
    }
    setLockSending(true);
    setLockError(undefined);
    try {
      const startDay = GetDiffInDays(new Date(`${startLockMonth}-01`));
      const data = factory.interface.encodeFunctionData('batchLock', [
        token.address,
        toAddress,
        totalAmountRaw,
        lockTimes,
        periodMonth * 30,
        startDay,
      ]);
      let tx: ethers.providers.TransactionRequest = {
        to: factory.address,
        data,
        chainId,
      };
      tx = await EstimateTx(activeAccount, chainId, tx, provider);
      const { signedTx, error: signError } =
        await window.electron.wallet.signTransaction(activeAccount, tx);
      if (signError) {
        setLockError(signError.reason ?? signError.message);
        return;
      }
      if (!signedTx) {
        return;
      }
      const response = await provider.sendTransaction(signedTx);
      setLockHash(response.hash);
      addTransaction({ to: factory.address }, response, {
        call: {
          from: activeAccount,
          to: factory.address,
          input: data,
          value: '0',
        },
      });
      if (onLocked) {
        onLocked();
      }
    } catch (cause: any) {
      setLockError(cause?.reason ?? cause?.message ?? String(cause));
    } finally {
      setLockSending(false);
    }
  }, [
    activeAccount,
    addTransaction,
    chainId,
    factory,
    lockTimes,
    onLocked,
    periodMonth,
    provider,
    startLockMonth,
    toAddress,
    token.address,
    totalAmountRaw,
  ]);

  let action = null;
  if (lockHash) {
    action = (
      <Button type="primary" onClick={close}>
        {t('wallet_send_status_close')}
      </Button>
    );
  } else if (lockSending) {
    action = (
      <Button type="primary" loading disabled>
        {t('wallet_send_status_sending')}
      </Button>
    );
  } else if (approval.phase === 'checking') {
    action = (
      <Button type="primary" loading disabled>
        {t('wallet_src20_lock_checking_approval')}
      </Button>
    );
  } else if (approval.phase === 'approving') {
    action = (
      <Button type="primary" loading disabled>
        {t('wallet_src20_lock_approving')}
      </Button>
    );
  } else if (approval.phase === 'needApproval') {
    action = (
      <Button type="primary" onClick={approval.approve}>
        {t('wallet_src20_lock_approve')}
      </Button>
    );
  } else {
    action = (
      <Button type="primary" onClick={doBatchLock}>
        {t('wallet_src20_lock_action')}
      </Button>
    );
  }

  return (
    <div style={{ minHeight: '300px' }}>
      {lockHash && <TransactionHashAlert hash={lockHash} />}
      <Row>
        <Col span={24}>
          <Text style={{ fontSize: '28px' }} strong>
            {totalLockAmount} {token.symbol}
          </Text>
        </Col>
      </Row>
      <br />
      <Row>
        <Col span={24}>
          <Text type="secondary">{t('wallet_send_from')}</Text>
        </Col>
        <Col span={24} style={{ paddingLeft: '5px' }}>
          <Text>
            {activeAccount === toAddress
              ? t('wallet_account_normal')
              : activeAccount}
          </Text>
        </Col>
      </Row>
      <br />
      <Row>
        <Col span={24}>
          <Text type="secondary">{t('wallet_send_to')}</Text>
        </Col>
        <Col span={24} style={{ paddingLeft: '5px' }}>
          {activeAccount === toAddress ? (
            <Text>{t('wallet_account_locked')}</Text>
          ) : (
            <AddressComponent address={toAddress} />
          )}
        </Col>
      </Row>
      <Divider />
      <Alert
        type="warning"
        message={
          <>
            <div>
              {t('wallet_src20_lock_batch_desc0', {
                startLockMonth,
                periodMonth,
                perLockAmount,
                symbol: token.symbol,
              })}
            </div>
            <div>
              {t('wallet_src20_lock_batch_desc1', {
                lockTimes,
                totalLockAmount,
                symbol: token.symbol,
              })}
            </div>
          </>
        }
      />
      {(approval.error || lockError) && (
        <Alert
          style={{ marginTop: '10px' }}
          type="error"
          showIcon
          message={approval.error || lockError}
        />
      )}
      <Divider />
      <Row style={{ width: '100%', textAlign: 'right' }}>
        <Col span={24}>{action}</Col>
      </Row>
    </div>
  );
}
