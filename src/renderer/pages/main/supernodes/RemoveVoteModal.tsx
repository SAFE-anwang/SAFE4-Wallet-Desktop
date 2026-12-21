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
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWeb3React } from '@web3-react/core';
import { ethers } from 'ethers';
import { SupernodeInfo } from '../../../structs/Supernode';
import { useSupernodeVoteContract } from '../../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../state/transactions/hooks';
import EstimateTx from '../../../utils/EstimateTx';
import Safescan from '../../components/Safescan';
import useAddrNodeInfo from '../../../hooks/useAddrIsNode';
import { TxExecuteStatus } from '../safe3/Safe3';
import VotersAccountRecords from './SwitchVote/VotersAccountRecords';
import SupernodeBaseInfo from './SupernodeBaseInfo';

const { Text } = Typography;

export default function RemoveVoteModal({
  supernodeInfo,
  openRemoveVoteModal,
  setOpenRemoveVoteModal,
}: {
  supernodeInfo: SupernodeInfo;
  openRemoveVoteModal: boolean;
  setOpenRemoveVoteModal: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const supernodeVoteContract = useSupernodeVoteContract(true);
  const activeAccount = useWalletsActiveAccount();
  const addTransaction = useTransactionAdder();
  const { provider, chainId } = useWeb3React();
  const activeAccountNodeInfo = useAddrNodeInfo(activeAccount);
  const isSupernode = !!activeAccountNodeInfo?.isSN;
  const [selectAccountRecordIds, setSelectAccountRecords] =
    useState<number[]>();
  const [usedRemovedIdsCache, setUsedRemovedIdsCache] = useState<number[]>([]);
  const [txStatus, setTxStatus] = useState<TxExecuteStatus>();
  const [sending, setSending] = useState<boolean>(false);

  const canRemove =
    !txStatus && !sending && !isSupernode && !!selectAccountRecordIds?.length;

  const removeVote = async () => {
    if (
      !supernodeVoteContract ||
      !selectAccountRecordIds ||
      selectAccountRecordIds.length === 0 ||
      !provider ||
      !chainId ||
      isSupernode
    ) {
      return;
    }
    setSending(true);
    try {
      // function removeVoteOrApproval(uint256[] memory _recordIDs) external;
      const data = supernodeVoteContract.interface.encodeFunctionData(
        'removeVoteOrApproval',
        [selectAccountRecordIds],
      );
      let tx: ethers.providers.TransactionRequest = {
        to: supernodeVoteContract.address,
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
        setTxStatus({ status: 0, error });
        return;
      }
      if (!signedTx) {
        return;
      }
      const response = await provider.sendTransaction(signedTx);
      addTransaction({ to: supernodeVoteContract.address }, response, {
        call: {
          from: activeAccount,
          to: supernodeVoteContract.address,
          input: data,
          value: '0',
        },
      });
      setTxStatus({ txHash: response.hash, status: 1 });
      // Hide the removed records immediately; the chain list catches up on the
      // next block.
      setUsedRemovedIdsCache((previous) => [
        ...previous,
        ...selectAccountRecordIds,
      ]);
      setSelectAccountRecords([]);
    } catch (err) {
      setTxStatus({ status: 0, error: err });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      width={1200}
      destroyOnClose
      title={t('wallet_supernodes_remove_vote_title')}
      open={openRemoveVoteModal}
      footer={null}
      onCancel={() => setOpenRemoveVoteModal(false)}
    >
      <Divider />
      <VotersAccountRecords
        supernodeInfo={supernodeInfo}
        usedVotedIdsCache={usedRemovedIdsCache}
        actionText="撤票"
        selectAccountRecordIdCallback={(ids) => {
          setSelectAccountRecords(ids);
          if (ids.length > 0) {
            setTxStatus(undefined);
          }
        }}
      />
      <Card style={{ width: '100%', marginTop: '20px' }}>
        <SupernodeBaseInfo supernodeInfo={supernodeInfo} />
        {isSupernode && (
          <Alert
            style={{ marginTop: '10px' }}
            type="error"
            showIcon
            message={t('wallet_supernodes_remove_vote_sn_forbidden')}
          />
        )}
        {txStatus?.txHash && (
          <Alert
            style={{ marginTop: '20px' }}
            showIcon
            type="success"
            message={
              <Row>
                <Col span={24}>
                  <Text type="secondary">{t('transactionHash')}</Text>
                </Col>
                <Col span={16}>{txStatus.txHash}</Col>
                <Col span={8} style={{ textAlign: 'right' }}>
                  <Safescan url={`/tx/${txStatus.txHash}`} />
                </Col>
              </Row>
            }
          />
        )}
        {txStatus?.error && (
          <Alert
            style={{ marginTop: '20px' }}
            showIcon
            type="error"
            message={
              <Row>
                <Col span={24}>
                  <Text type="secondary">{t('error')}</Text>
                </Col>
                <Col span={24}>{txStatus.error.reason}</Col>
              </Row>
            }
          />
        )}
        <Divider />
        <Row justify="end">
          <Space>
            <Button onClick={() => setOpenRemoveVoteModal(false)}>
              {t('wallet_supernodes_remove_vote_cancel')}
            </Button>
            <Button
              danger
              type="primary"
              loading={sending}
              disabled={!canRemove}
              onClick={removeVote}
            >
              {t('wallet_supernodes_remove_vote_confirm')}
            </Button>
          </Space>
        </Row>
      </Card>
    </Modal>
  );
}
