import { Alert, Button, Col, Divider, Row, Typography } from 'antd';
import { ethers } from 'ethers';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb3React } from '@web3-react/core';
import { Token } from '@uniswap/sdk';
import TransactionHashAlert from '../../../../../../components/TransactionHashAlert';
import { useSRC20LockFactoryContract } from '../../../../../../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../../state/transactions/hooks';
import EstimateTx from '../../../../../../../utils/EstimateTx';
import useSRC20LockApproval from './useSRC20LockApproval';

const { Text } = Typography;

export default function SRC20LockModalConfirm({
  token,
  amount,
  lockDay,
  close,
  onLocked,
}: {
  token: Token;
  amount: string;
  lockDay: number;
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

  const amountRaw = ethers.utils.parseUnits(amount, token.decimals);
  const approval = useSRC20LockApproval({ token, amountRaw });

  const doLock = useCallback(async () => {
    if (!factory || !provider || !chainId) {
      return;
    }
    setLockSending(true);
    setLockError(undefined);
    try {
      const data = factory.interface.encodeFunctionData('lock', [
        token.address,
        activeAccount,
        amountRaw,
        lockDay,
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
    amountRaw,
    chainId,
    factory,
    lockDay,
    onLocked,
    provider,
    token.address,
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
      <Button type="primary" onClick={doLock}>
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
            {amount} {token.symbol}
          </Text>
        </Col>
      </Row>
      <br />
      <Row>
        <Col span={24}>
          <Text type="secondary">{t('wallet_send_from')}</Text>
        </Col>
        <Col span={24} style={{ paddingLeft: '5px' }}>
          <Text>{t('wallet_account_normal')}</Text>
        </Col>
      </Row>
      <br />
      <Row>
        <Col span={24}>
          <Text type="secondary">{t('wallet_send_to')}</Text>
        </Col>
        <Col span={24} style={{ paddingLeft: '5px' }}>
          <Text>{t('wallet_account_locked')}</Text>
        </Col>
      </Row>
      <Divider />
      <Row>
        <Col span={24}>
          <Text type="secondary">{t('wallet_lock_lockday')}</Text>
          <br />
          <Text style={{ fontSize: '18px' }}>
            {lockDay} {t('days')}
          </Text>
        </Col>
      </Row>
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
