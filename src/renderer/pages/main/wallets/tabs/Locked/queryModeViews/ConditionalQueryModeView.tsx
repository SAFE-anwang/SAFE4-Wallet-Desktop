import { useMemo, useState } from 'react';
import { Button, Col, Divider, Radio, Row, Typography } from 'antd';
import { useSupernodeAddressesState } from '../../../../../../hooks/useSupernodeAddresses';
import classifyAccountRecordUsage, {
  AccountRecordUsage,
} from './classifyAccountRecordUsage';
import useAccountRecords, {
  AccountRecordUseType,
} from '../../../../../../hooks/useAccountRecords';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import { usePendingAccountRecordIds } from '../../../../../../state/assets/hooks';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import AccountRecordListView, {
  AccountRecordsModeProps,
} from '../AccountRecordListView';
import useRecordActions from '../useRecordActions';
import SafeBatchAddLockDaysModal from '../addLockDays/SafeBatchAddLockDaysModal';

const { Text } = Typography;

// Node lock records use fixed add-lock-days values.
const NODE_LOCK_DAYS = 360;
const NODE_LINEAR_START = 360;
const NODE_LINEAR_STEP = 30;

export default function ConditionalQueryModeView({
  contract,
  normal,
  renderType,
}: AccountRecordsModeProps) {
  const { result, Render, refresh } = useAccountRecords({
    type: AccountRecordUseType.Total,
    contract,
  });
  const { actions, modals, close } = useRecordActions(contract);
  const supernodes = useSupernodeAddressesState();
  const [usage, setUsage] = useState(AccountRecordUsage.Normal);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchRecords, setBatchRecords] = useState<AccountRecord[]>([]);
  const [linearOpen, setLinearOpen] = useState(false);
  const [linearRecords, setLinearRecords] = useState<AccountRecord[]>([]);
  const [selectionReset, setSelectionReset] = useState(0);
  // Small lock contracts carry no record use info, so only 未使用 applies.
  const activeUsage = normal ? usage : AccountRecordUsage.Normal;
  const isNodeLock =
    activeUsage === AccountRecordUsage.Supernode ||
    activeUsage === AccountRecordUsage.Masternode;
  const needsNodes =
    normal &&
    (activeUsage === AccountRecordUsage.Supernode ||
      activeUsage === AccountRecordUsage.Masternode);
  const nodeAddresses = useMemo(
    () => new Set(supernodes.addresses.map((address) => address.toLowerCase())),
    [supernodes.addresses],
  );
  const records = useMemo(
    () =>
      (result.accountRecords ?? []).filter(
        (record) =>
          classifyAccountRecordUsage(
            record,
            nodeAddresses,
            supernodes.ready,
          ) === activeUsage,
      ),
    [result.accountRecords, nodeAddresses, supernodes.ready, activeUsage],
  );
  const filteredRecords = useMemo(
    () => records.filter((record) => record.id !== 0),
    [records],
  );
  const filteredAmount = useMemo(
    () =>
      filteredRecords
        .reduce(
          (total, record) => (record.amount ? total.add(record.amount) : total),
          ZERO,
        )
        .toFixed(6),
    [filteredRecords],
  );
  const pendingAccountRecordIds = usePendingAccountRecordIds(records);
  // The modal keeps the records chosen when it opened, but always renders the
  // latest chain data for those ids so a confirmed transaction shows the new
  // unlock height without the row disappearing while pending.
  const currentBatchRecords = useMemo(
    () =>
      batchRecords.map(
        (snapshot) =>
          filteredRecords.find((record) => record.id === snapshot.id) ??
          snapshot,
      ),
    [batchRecords, filteredRecords],
  );
  const selectedRecords = useMemo(
    () =>
      filteredRecords.filter(
        (record) =>
          selectedIds.includes(record.id) &&
          !pendingAccountRecordIds.includes(record.id),
      ),
    [filteredRecords, selectedIds, pendingAccountRecordIds],
  );
  const selectedAmount = useMemo(
    () =>
      selectedRecords
        .reduce(
          (total, record) => (record.amount ? total.add(record.amount) : total),
          ZERO,
        )
        .toFixed(6),
    [selectedRecords],
  );
  return (
    <>
      <Row gutter={12} align="middle">
        <Col flex="none">{Render()}</Col>
        <Col flex="none">
          <Divider type="vertical" style={{ margin: 0, height: 24 }} />
        </Col>
        <Col flex="auto">
          <Radio.Group
            value={activeUsage}
            onChange={(event) => {
              setUsage(event.target.value);
              close();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              columnGap: '24px',
            }}
            options={[
              { label: '未使用', value: AccountRecordUsage.Normal },
              {
                label: '投票锁仓',
                value: AccountRecordUsage.Voted,
                disabled: !normal,
              },
              {
                label: '超级节点锁仓',
                value: AccountRecordUsage.Supernode,
                disabled: !normal,
              },
              {
                label: '主节点锁仓',
                value: AccountRecordUsage.Masternode,
                disabled: !normal,
              },
            ]}
          />
        </Col>
        <Col flex="none" style={{ whiteSpace: 'nowrap' }}>
          {normal && (
            <Button
              type="primary"
              disabled={selectedRecords.length === 0}
              onClick={() => {
                setBatchRecords(selectedRecords);
                setBatchOpen(true);
              }}
            >
              批量追加锁仓天数
            </Button>
          )}
        </Col>
      </Row>
      <Row justify="space-between" align="middle" style={{ marginTop: '10px' }}>
        <Text type="secondary">
          筛选结果：{filteredRecords.length} 笔 · {filteredAmount} SAFE
        </Text>
        {normal && (
          <Text type="secondary">
            已选 {selectedRecords.length} 笔 · {selectedAmount} SAFE
          </Text>
        )}
      </Row>
      <Divider />
      <AccountRecordListView
        checkedIds={undefined}
        records={records}
        loading={
          (result.loading && records.length === 0) ||
          (needsNodes && !supernodes.ready && !supernodes.error)
        }
        error={
          [result.error, needsNodes ? supernodes.error : undefined]
            .filter(Boolean)
            .join('；') || undefined
        }
        renderType={renderType}
        actions={actions}
        pagination={false}
        groupByUnlock
        selectable={normal}
        selectionKey={`${contract?.address ?? ''}:${activeUsage}:${selectionReset}`}
        onSelectionChange={setSelectedIds}
        onLinearAddLockDays={(_groupKey, groupRecords) => {
          setLinearRecords(groupRecords);
          setLinearOpen(true);
        }}
      />
      {modals}
      <SafeBatchAddLockDaysModal
        open={linearOpen}
        accountRecords={linearRecords}
        linear
        linearPreset={
          isNodeLock
            ? { start: NODE_LINEAR_START, step: NODE_LINEAR_STEP }
            : undefined
        }
        onClose={(executed) => {
          setLinearOpen(false);
          setLinearRecords([]);
          if (executed) {
            setSelectedIds([]);
            setSelectionReset((previous) => previous + 1);
            refresh();
          }
        }}
      />
      <SafeBatchAddLockDaysModal
        open={batchOpen}
        accountRecords={currentBatchRecords}
        presetDays={isNodeLock ? NODE_LOCK_DAYS : undefined}
        onClose={(executed) => {
          setBatchOpen(false);
          setBatchRecords([]);
          if (executed) {
            setSelectedIds([]);
            setSelectionReset((previous) => previous + 1);
            refresh();
          }
        }}
      />
    </>
  );
}
