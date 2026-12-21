import { Button, Progress, Table, Tooltip, Typography } from 'antd';
import { ColumnsType } from 'antd/es/table';
import { MemberInfo } from '../../structs/Supernode';
import AddressComponent from './AddressComponent';
import { useTranslation } from 'react-i18next';
import {
  useAccountManagerContract,
  useMulticallContract,
} from '../../hooks/useContracts';
import { useEffect, useMemo, useState } from 'react';
import {
  AccountRecord,
  formatAccountRecord,
  formatRecordUseInfo,
} from '../../structs/AccountManager';
import { useBlockNumber, useTimestamp } from '../../state/application/hooks';
import { DateTimeFormat } from '../../utils/DateUtils';
import {
  LockOutlined,
  UnlockOutlined,
  ClockCircleOutlined,
  DeleteFilled,
} from '@ant-design/icons';
import { useWalletsActiveAccount } from '../../state/wallets/hooks';
import SafeAddLockDaysModal from '../main/wallets/tabs/Locked/addLockDays/SafeAddLockDaysModal';
import MemberRemoveModal from './MemberRemoveModal';
import {
  getVoterShare,
  SupernodeVotersData,
} from '../../hooks/useSupernodeVoters';

const { Text } = Typography;

export function isNodeCreator(
  memberInfos: MemberInfo[],
  activeAccount?: string,
) {
  const creator = memberInfos[0]?.addr;
  return (
    !!creator &&
    !!activeAccount &&
    creator.toLowerCase() === activeAccount.toLowerCase()
  );
}

export function canRemoveMember({
  memberInfos,
  activeAccount,
  index,
  removable,
}: {
  memberInfos: MemberInfo[];
  activeAccount?: string;
  index: number;
  member: MemberInfo;
  removable?: boolean;
}) {
  if (!removable || !activeAccount || index <= 0) {
    return false;
  }
  if (!isNodeCreator(memberInfos, activeAccount)) {
    return false;
  }
  // Creator may remove any row except the index-0 record (that would dissolve
  // the node); this includes the creator's own additional lock records.
  return index > 0;
}

export default ({
  memberInfos,
  removable = false,
  votersData,
}: {
  memberInfos: MemberInfo[];
  // eslint-disable-next-line react/require-default-props
  removable?: boolean;
  // eslint-disable-next-line react/require-default-props
  votersData?: SupernodeVotersData;
}) => {
  const { t } = useTranslation();
  const timestamp = useTimestamp();
  const blockNumber = useBlockNumber();
  const multicallContract = useMulticallContract();
  const accountManagerContract = useAccountManagerContract();
  const [_memberInfos, setMemberInfos] = useState<MemberInfo[]>();
  const activeAccount = useWalletsActiveAccount();
  const voters = votersData?.voters ?? [];
  const votersLoading = votersData?.loading ?? false;

  const [openAddModal, setOpenAddModal] = useState(false);
  const [selectedAccountRecord, setSelectedAccountRecord] =
    useState<AccountRecord>();
  const [removeMember, setRemoveMember] = useState<MemberInfo>();
  const removeVoterShare = useMemo(() => {
    if (!removeMember || !votersData || votersData.loading) {
      return undefined;
    }
    return getVoterShare(
      votersData.voters,
      votersData.totalVotes,
      removeMember.addr,
    );
  }, [removeMember, votersData]);

  const columns: ColumnsType<MemberInfo> = [
    {
      title: t('wallet_locked_accountRecordLockId'),
      dataIndex: 'lockID',
      key: 'lockID',
      render: (lockID, memberInfo) => {
        let unlockHeight = memberInfo.accountRecord?.unlockHeight;
        let locked = true;
        let unlockDateTime = undefined;
        if (unlockHeight) {
          locked = unlockHeight > blockNumber;
          unlockDateTime =
            unlockHeight - blockNumber > 0
              ? DateTimeFormat(
                  ((unlockHeight - blockNumber) * 30 + timestamp) * 1000,
                )
              : undefined;
        }
        return (
          <>
            {locked && <LockOutlined />}
            {!locked && <UnlockOutlined />}
            <Text strong style={{ marginLeft: '5px' }}>
              {lockID}
            </Text>
          </>
        );
      },
    },
    {
      title: t('wallet_locked_unlockHeight'),
      dataIndex: 'lockID',
      key: 'unlockHeight',
      render: (_, memberInfo) => {
        let locked = true;
        let unlockDateTime = undefined;
        let unlockHeight = memberInfo.accountRecord?.unlockHeight;
        if (unlockHeight) {
          locked = unlockHeight > blockNumber;
          unlockDateTime =
            unlockHeight - blockNumber > 0
              ? DateTimeFormat(
                  ((unlockHeight - blockNumber) * 30 + timestamp) * 1000,
                )
              : undefined;
        }
        return (
          <Text strong type={locked ? 'secondary' : 'warning'}>
            {unlockDateTime && (
              <Tooltip title={unlockHeight}>
                <Text strong style={{ float: 'left' }} type="secondary">
                  {unlockDateTime}
                </Text>
              </Tooltip>
            )}
            {!unlockDateTime && <Text type="warning">{unlockHeight}</Text>}
            {activeAccount == memberInfo.addr && (
              <Button
                onClick={() => {
                  setSelectedAccountRecord(memberInfo.accountRecord);
                  setOpenAddModal(true);
                }}
                title={t('wallet_locked_addLockDay')}
                aria-label={t('wallet_locked_addLockDay')}
                icon={<ClockCircleOutlined />}
                style={{ float: 'right' }}
                size="small"
              />
            )}
          </Text>
        );
      },
    },
    {
      title: t('address'),
      dataIndex: 'addr',
      key: 'addr',
      render: (addr) => {
        return (
          <>
            <div style={{ width: '100%' }}>
              <AddressComponent address={addr} ellipsis copyable qrcode />
            </div>
          </>
        );
      },
    },
    {
      title: '创建质押',
      dataIndex: 'amount',
      key: 'amount',
      render: (amount) => {
        return <Text strong>{amount.toFixed(2)} SAFE</Text>;
      },
    },
  ];

  // Vote share is only meaningful for supernodes, where voters are recorded
  // on chain. Masternode pages do not pass supernodeAddr.
  if (votersData) {
    columns.push({
      title: t('wallet_members_vote_share'),
      key: 'voteShare',
      render: (_, memberInfo) => {
        if (votersLoading) {
          return <Text type="secondary">-</Text>;
        }
        const { votes, percent } = getVoterShare(
          voters,
          votersData.totalVotes,
          memberInfo.addr,
        );
        return (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Text strong>{votes.toFixed(2)}</Text>
              <Text type="secondary">{percent.toFixed(2)}%</Text>
            </div>
            <Progress
              style={{ marginBottom: 0, marginTop: '4px' }}
              percent={Math.min(100, percent)}
              size="small"
              showInfo={false}
              strokeColor="#52c41a"
            />
          </div>
        );
      },
    });
  }

  // The actions column is only rendered when the current account is the
  // creator of the node and the removal feature is enabled for this page.
  if (removable && isNodeCreator(memberInfos, activeAccount)) {
    columns.push({
      title: t('wallet_members_actions'),
      key: 'actions',
      render: (_, memberInfo, index) => {
        if (
          !canRemoveMember({
            memberInfos,
            activeAccount,
            index,
            member: memberInfo,
            removable,
          })
        ) {
          return null;
        }
        return (
          <Button
            danger
            size="small"
            icon={<DeleteFilled />}
            onClick={() => setRemoveMember(memberInfo)}
          >
            {t('wallet_members_remove')}
          </Button>
        );
      },
    });
  }

  useEffect(() => {
    setMemberInfos(memberInfos);
    // Supernode details already load every founder's lock record; only fetch
    // here when the caller did not provide them (e.g. masternode pages).
    const missingRecords = memberInfos.some(
      (memberInfo) => !memberInfo.accountRecord,
    );
    if (!missingRecords || !multicallContract || !accountManagerContract) {
      return;
    }
    const getRecordByIDFragment =
      accountManagerContract.interface.getFunction('getRecordByID');
    const getRecordUseInfoFragment =
      accountManagerContract?.interface?.getFunction('getRecordUseInfo');
    const getRecordByIDCalls = [];
    const getRecordUseInfoCalls = [];
    for (let i = 0; i < memberInfos.length; i++) {
      getRecordByIDCalls.push([
        accountManagerContract.address,
        accountManagerContract?.interface.encodeFunctionData(
          getRecordByIDFragment,
          [memberInfos[i].lockID],
        ),
      ]);
      getRecordUseInfoCalls.push([
        accountManagerContract.address,
        accountManagerContract?.interface.encodeFunctionData(
          getRecordUseInfoFragment,
          [memberInfos[i].lockID],
        ),
      ]);
    }
    const accountRecords: AccountRecord[] = [];
    multicallContract.callStatic
      .aggregate(getRecordByIDCalls.concat(getRecordUseInfoCalls))
      .then((data) => {
        const raws = data[1];
        const half = raws.length / 2;
        for (let i = half - 1; i >= 0; i--) {
          const _accountRecord =
            accountManagerContract?.interface.decodeFunctionResult(
              getRecordByIDFragment,
              raws[i],
            )[0];
          const _recordUseInfo =
            accountManagerContract?.interface.decodeFunctionResult(
              getRecordUseInfoFragment,
              raws[half + i],
            )[0];
          const accountRecord = formatAccountRecord(_accountRecord);
          accountRecord.recordUseInfo = formatRecordUseInfo(_recordUseInfo);
          accountRecords.push(accountRecord);
        }
        accountRecords.forEach((accountRecord) => {
          memberInfos.forEach((memberInfo) => {
            if (memberInfo.lockID == accountRecord.id) {
              memberInfo.accountRecord = accountRecord;
            }
          });
        });
        setMemberInfos([...memberInfos]);
      });
  }, [memberInfos, multicallContract, accountManagerContract]);

  return (
    <>
      <Table dataSource={_memberInfos} columns={columns} />
      <SafeAddLockDaysModal
        selectedAccountRecord={selectedAccountRecord}
        openAddModal={openAddModal}
        setOpenAddModal={setOpenAddModal}
      />
      <MemberRemoveModal
        open={!!removeMember}
        member={removeMember}
        voterShare={removeVoterShare}
        onCancel={() => setRemoveMember(undefined)}
      />
    </>
  );
};
