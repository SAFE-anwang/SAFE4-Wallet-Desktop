import {
  Button,
  List,
  Pagination,
  Space,
  Timeline,
  Typography,
  message,
} from 'antd';
import Checkbox from 'antd/es/checkbox';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../structs/AccountManager';
import {
  useBlockNumber,
  useTimestamp,
} from '../../../../../state/application/hooks';
import useSupernodeAddresses from '../../../../../hooks/useSupernodeAddresses';
import { UnlockGroup } from '../../../../../utils/LockTimeline';
import { ZERO } from '../../../../../utils/CurrentAmountUtils';
import AccountRecordRender, {
  AccountRecordRenderType,
} from './AccountRecordRender';

const { Text } = Typography;

export const GROUP_PAGE_SIZE = 16;
// Any batch add-lock-days operation is limited to this many records.
export const MAX_BATCH_SELECT = 80;
const MAX_BATCH_SELECT_MESSAGE = '最多支持80个锁仓记录进行批量追加锁仓。';

const groupColor = (group: UnlockGroup) => {
  if (group.unlocked) return 'green';
  if (group.beyond) return 'gray';
  return 'blue';
};

export default function AccountRecordTimeline({
  groups,
  renderType,
  actions,
  selectable = false,
  selectionKey,
  onSelectionChange,
  pendingAccountRecordIds,
  onLinearAddLockDays,
}: {
  groups: UnlockGroup[];
  renderType: AccountRecordRenderType;
  actions: {
    addLockDay: (record: AccountRecord) => void;
    withdraw: (record: AccountRecord) => void;
  };
  // eslint-disable-next-line react/require-default-props
  selectable?: boolean;
  // eslint-disable-next-line react/require-default-props
  selectionKey?: string;
  // eslint-disable-next-line react/require-default-props
  onSelectionChange?: (ids: number[]) => void;
  // eslint-disable-next-line react/require-default-props
  pendingAccountRecordIds?: number[];
  // eslint-disable-next-line react/require-default-props
  onLinearAddLockDays?: (groupKey: string, records: AccountRecord[]) => void;
}) {
  const { t } = useTranslation();
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const supernodeAddresses = useSupernodeAddresses();
  const pendingIdSet = useMemo(
    () => new Set(pendingAccountRecordIds ?? []),
    [pendingAccountRecordIds],
  );
  const [pages, setPages] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const allIds = useMemo(
    () =>
      new Set(groups.flatMap((group) => group.records.map((item) => item.id))),
    [groups],
  );
  const effectiveSelectedIds = useMemo(
    () => selectedIds.filter((id) => allIds.has(id)),
    [selectedIds, allIds],
  );
  const selectedIdSet = useMemo(
    () => new Set(effectiveSelectedIds),
    [effectiveSelectedIds],
  );
  useEffect(() => {
    setSelectedIds([]);
  }, [selectionKey]);
  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;
  useEffect(() => {
    onSelectionChangeRef.current?.(effectiveSelectedIds);
  }, [effectiveSelectedIds]);
  const updateSelection = (ids: number[], selected: boolean) =>
    setSelectedIds((previous) => {
      const next = new Set(previous);
      ids.forEach((id) => {
        if (selected) next.add(id);
        else next.delete(id);
      });
      return [...next];
    });
  const clearSelection = (ids: number[]) =>
    setSelectedIds((previous) => {
      const removed = new Set(ids);
      return previous.filter((id) => !removed.has(id));
    });
  const toggleRecord = (record: AccountRecord) => {
    if (pendingIdSet.has(record.id)) {
      return;
    }
    const selected = selectedIdSet.has(record.id);
    if (!selected && effectiveSelectedIds.length >= MAX_BATCH_SELECT) {
      message.warning(MAX_BATCH_SELECT_MESSAGE);
      return;
    }
    updateSelection([record.id], !selected);
  };
  const recordActions = selectable
    ? { ...actions, checked: toggleRecord }
    : actions;
  const grid =
    renderType === AccountRecordRenderType.Small
      ? { gutter: 6, column: 8 }
      : { gutter: 6, column: 4 };
  const renderRecord = (record: AccountRecord) => (
    <List.Item key={record.id}>
      {AccountRecordRender({
        accountRecord: record,
        renderType,
        blockNumber,
        timestamp,
        t,
        supernodeAddresses,
        actions: recordActions,
        checkedAccountRecordIds: selectable ? effectiveSelectedIds : undefined,
        pendingAccountRecordIds,
      })}
    </List.Item>
  );
  return (
    <Timeline
      style={{ marginTop: '20px' }}
      items={groups.map((group) => {
        const totalPages = Math.max(
          1,
          Math.ceil(group.records.length / GROUP_PAGE_SIZE),
        );
        const page = Math.min(pages[group.key] ?? 1, totalPages);
        const pageRecords = group.records.slice(
          (page - 1) * GROUP_PAGE_SIZE,
          page * GROUP_PAGE_SIZE,
        );
        const pageIds = pageRecords
          .map((record) => record.id)
          .filter((id) => !pendingIdSet.has(id));
        const selectedOnPage = pageIds.filter((id) =>
          selectedIdSet.has(id),
        ).length;
        const selectedInGroup = group.records.filter((record) =>
          selectedIdSet.has(record.id),
        ).length;
        const amount = group.records
          .reduce(
            (total, record) =>
              record.amount ? total.add(record.amount) : total,
            ZERO,
          )
          .toFixed(6);
        const selectedAmount = group.records
          .reduce(
            (total, record) =>
              selectedIdSet.has(record.id) && record.amount
                ? total.add(record.amount)
                : total,
            ZERO,
          )
          .toFixed(6);
        return {
          key: group.key,
          color: groupColor(group),
          children: (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <Space size={8} wrap>
                  <Text strong>{group.title}</Text>
                  <Text type="secondary">
                    {group.records.length} 笔 · {amount} SAFE
                  </Text>
                </Space>
                {selectable && (
                  <Space size={8} wrap>
                    <Checkbox
                      checked={
                        pageIds.length > 0 && selectedOnPage === pageIds.length
                      }
                      indeterminate={
                        selectedOnPage > 0 && selectedOnPage < pageIds.length
                      }
                      onChange={(event) => {
                        if (!event.target.checked) {
                          updateSelection(pageIds, false);
                          return;
                        }
                        const remaining =
                          MAX_BATCH_SELECT - effectiveSelectedIds.length;
                        const selectableIds = pageIds.filter(
                          (id) => !selectedIdSet.has(id),
                        );
                        if (selectableIds.length > remaining) {
                          message.warning(MAX_BATCH_SELECT_MESSAGE);
                        }
                        updateSelection(
                          selectableIds.slice(0, Math.max(0, remaining)),
                          true,
                        );
                      }}
                    >
                      全选
                    </Checkbox>
                    <Button
                      type="link"
                      size="small"
                      disabled={selectedInGroup === 0}
                      style={{ padding: 0 }}
                      onClick={() =>
                        clearSelection(group.records.map((record) => record.id))
                      }
                    >
                      取消全部
                    </Button>
                    <Text type="secondary">
                      已选 {selectedInGroup}/{group.records.length}
                    </Text>
                    {(group.unlocked || !group.beyond) && (
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0 }}
                        disabled={selectedInGroup === 0}
                        onClick={() =>
                          onLinearAddLockDays?.(
                            group.key,
                            group.records.filter((record) =>
                              selectedIdSet.has(record.id),
                            ),
                          )
                        }
                      >
                        追加线性锁仓天数
                      </Button>
                    )}
                    <Text type="secondary">
                      {selectedAmount} / {amount} SAFE
                    </Text>
                  </Space>
                )}
              </div>
              <List
                dataSource={pageRecords}
                grid={grid}
                style={{ marginTop: '10px' }}
                renderItem={renderRecord}
              />
              {group.records.length > GROUP_PAGE_SIZE && (
                <Pagination
                  size="small"
                  current={page}
                  pageSize={GROUP_PAGE_SIZE}
                  total={group.records.length}
                  showSizeChanger={false}
                  style={{
                    marginTop: '8px',
                    display: 'flex',
                    justifyContent: 'flex-end',
                  }}
                  onChange={(nextPage) =>
                    setPages((previous) => ({
                      ...previous,
                      [group.key]: nextPage,
                    }))
                  }
                />
              )}
            </>
          ),
        };
      })}
    />
  );
}
