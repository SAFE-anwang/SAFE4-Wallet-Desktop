import {
  Alert,
  Button,
  Col,
  Divider,
  Modal,
  Progress,
  Row,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb3React } from '@web3-react/core';
import { ethers } from 'ethers';
import { CurrencyAmount } from '@uniswap/sdk';
import { MemberInfo } from '../../structs/Supernode';
import { useAccountManagerContract } from '../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../state/wallets/hooks';
import { useTransactionAdder } from '../../state/transactions/hooks';
import EstimateTx from '../../utils/EstimateTx';
import AddressComponent from './AddressComponent';
import useTransactionResponseRender from './useTransactionResponseRender';

const { Text } = Typography;

// TODO: the supernode partner-removal contract call is not defined yet. Until it
// is, confirming the removal extends the partner's lock record by this many days
// so the button still broadcasts a real transaction. Replace the call below once
// the removal entry point is available.
export const FAKE_REMOVE_ADD_LOCK_DAYS = 360;

export interface MemberVoterShare {
  votes: CurrencyAmount;
  percent: number;
}

function MemberRemoveContent({
  member,
  voterShare,
  onCancel,
}: {
  member: MemberInfo;
  // eslint-disable-next-line react/require-default-props
  voterShare?: MemberVoterShare;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const accountManagerContract = useAccountManagerContract();
  const addTransaction = useTransactionAdder();
  const { provider, chainId } = useWeb3React();
  const [sending, setSending] = useState<boolean>(false);
  const { render, setTransactionResponse, setErr } =
    useTransactionResponseRender();

  const confirm = async () => {
    if (!accountManagerContract || !provider || !chainId || !activeAccount) {
      return;
    }
    setSending(true);
    try {
      // TODO: replace with the partner-removal contract call.
      const data = accountManagerContract.interface.encodeFunctionData(
        'addLockDay',
        [member.lockID, FAKE_REMOVE_ADD_LOCK_DAYS],
      );
      let tx: ethers.providers.TransactionRequest = {
        to: accountManagerContract.address,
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
        setErr(error);
        return;
      }
      if (!signedTx) {
        return;
      }
      const response = await provider.sendTransaction(signedTx);
      setTransactionResponse(response);
      addTransaction({ to: accountManagerContract.address }, response, {
        call: {
          from: activeAccount,
          to: accountManagerContract.address,
          input: data,
          value: '0',
        },
      });
    } catch (err) {
      setErr(err);
    } finally {
      setSending(false);
    }
  };

  const percent = voterShare
    ? Math.min(100, Math.max(0, voterShare.percent))
    : 0;

  return (
    <>
      {render}
      <Row style={{ marginBottom: '16px' }}>
        <Col span={24}>
          <Text type="secondary">{t('wallet_members_partner_address')}</Text>
          <div style={{ marginTop: '4px' }}>
            <AddressComponent address={member.addr} copyable qrcode />
          </div>
        </Col>
      </Row>
      <Row gutter={24}>
        <Col span={12}>
          <Text type="secondary">{t('wallet_locked_accountRecordLockId')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '16px' }}>
              {member.lockID}
            </Text>
          </div>
        </Col>
        <Col span={12}>
          <Text type="secondary">{t('wallet_supernodes_createstake')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '16px' }}>
              {member.amount.toFixed(6)} SAFE
            </Text>
          </div>
        </Col>
      </Row>
      <Divider style={{ margin: '16px 0' }} />
      <Row gutter={24}>
        <Col span={12}>
          <Text type="secondary">{t('wallet_members_vote_share')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '20px' }}>
              {voterShare ? `${voterShare.percent.toFixed(2)}%` : '-'}
            </Text>
          </div>
        </Col>
        <Col span={12}>
          <Text type="secondary">{t('wallet_members_voted_amount')}</Text>
          <div style={{ marginTop: '4px' }}>
            <Text strong style={{ fontSize: '16px' }}>
              {voterShare ? voterShare.votes.toFixed(2) : '-'}
            </Text>
          </div>
        </Col>
      </Row>
      <Progress
        percent={percent}
        showInfo={false}
        strokeColor="#52c41a"
        style={{ marginTop: '8px', marginBottom: 0 }}
      />
      <Alert
        style={{ marginTop: '20px' }}
        type="warning"
        showIcon
        message={t('wallet_members_remove_stake_warning')}
      />
      <Divider />
      <Row justify="end">
        <Space>
          <Button onClick={onCancel} disabled={sending}>
            {t('wallet_members_remove_cancel')}
          </Button>
          {!render && (
            <Button danger type="primary" loading={sending} onClick={confirm}>
              {t('wallet_members_remove_confirm')}
            </Button>
          )}
          {render && (
            <Button onClick={onCancel}>{t('wallet_send_status_close')}</Button>
          )}
        </Space>
      </Row>
    </>
  );
}

export default function MemberRemoveModal({
  open,
  member,
  voterShare,
  onCancel,
}: {
  open: boolean;
  // eslint-disable-next-line react/require-default-props
  member?: MemberInfo;
  // eslint-disable-next-line react/require-default-props
  voterShare?: MemberVoterShare;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      title={t('wallet_members_remove_title')}
      footer={null}
      destroyOnClose
      onCancel={onCancel}
    >
      <Divider />
      {/* Mounting the form only while open also resets the transaction state. */}
      {open && member && (
        <MemberRemoveContent
          member={member}
          voterShare={voterShare}
          onCancel={onCancel}
        />
      )}
    </Modal>
  );
}
