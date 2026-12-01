import { Alert, Button, Empty, List } from 'antd';
import { Contract } from 'ethers';
import { ReactElement, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../structs/AccountManager';
import {
  useBlockNumber,
  useTimestamp,
} from '../../../../../state/application/hooks';
import useSupernodeAddresses from '../../../../../hooks/useSupernodeAddresses';
import { groupRecordsByUnlock } from '../../../../../utils/LockTimeline';
import { usePendingAccountRecordIds } from '../../../../../state/assets/hooks';
import AccountRecordRender, {
  AccountRecordRenderType,
} from './AccountRecordRender';
import AccountRecordTimeline from './AccountRecordTimeline';

export interface AccountRecordsModeProps {
  contract: Contract | null | undefined;
  normal: boolean;
  renderType: AccountRecordRenderType;
}

export default function AccountRecordListView({
  records,
  loading,
  error,
  pagination,
  renderType,
  actions,
  checkedIds,
  groupByUnlock = false,
  selectable = false,
  selectionKey,
  onSelectionChange,
  onLinearAddLockDays,
}: {
  records: AccountRecord[];
  loading: boolean;
  error: string | undefined;
  pagination:
    | false
    | {
        total: number;
        current: number;
        pageSize: number;
        pageSizeOptions: number[];
        showSizeChanger: boolean;
        onChange: (page: number, pageSize: number) => void;
      };
  renderType: AccountRecordRenderType;
  actions: {
    addLockDay: (record: AccountRecord) => void;
    withdraw: (record: AccountRecord) => void;
    checked?: (record: AccountRecord) => void;
  };
  checkedIds: number[] | undefined;
  // eslint-disable-next-line react/require-default-props
  groupByUnlock?: boolean;
  // eslint-disable-next-line react/require-default-props
  selectable?: boolean;
  // eslint-disable-next-line react/require-default-props
  selectionKey?: string;
  // eslint-disable-next-line react/require-default-props
  onSelectionChange?: (ids: number[]) => void;
  // eslint-disable-next-line react/require-default-props
  onLinearAddLockDays?: (groupKey: string, records: AccountRecord[]) => void;
}) {
  const { t } = useTranslation();
  const [showErrorDetail, setShowErrorDetail] = useState(false);
  useEffect(() => {
    setShowErrorDetail(false);
  }, [error]);
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const supernodeAddresses = useSupernodeAddresses();
  const pendingAccountRecordIds = usePendingAccountRecordIds(records);
  const groups = useMemo(
    () =>
      groupByUnlock
        ? groupRecordsByUnlock(records, blockNumber, timestamp)
        : [],
    [groupByUnlock, records, blockNumber, timestamp],
  );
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
        actions,
        checkedAccountRecordIds: checkedIds,
        pendingAccountRecordIds,
      })}
    </List.Item>
  );
  let content: ReactElement;
  if (!groupByUnlock) {
    content = (
      <List
        dataSource={records}
        loading={loading}
        pagination={pagination}
        style={{ marginTop: '10px' }}
        grid={grid}
        renderItem={renderRecord}
      />
    );
  } else if (loading && groups.length === 0) {
    content = <List loading dataSource={[]} style={{ marginTop: '10px' }} />;
  } else if (groups.length === 0) {
    content = (
      <Empty style={{ marginTop: '20px' }} description="暂无锁仓记录" />
    );
  } else {
    content = (
      <AccountRecordTimeline
        groups={groups}
        renderType={renderType}
        actions={actions}
        selectable={selectable}
        selectionKey={selectionKey}
        onSelectionChange={onSelectionChange}
        pendingAccountRecordIds={pendingAccountRecordIds}
        onLinearAddLockDays={onLinearAddLockDays}
      />
    );
  }
  return (
    <>
      {error && (
        <Alert
          style={{ marginTop: '10px' }}
          type="error"
          showIcon
          message="网络异常，通过合约加载数据失败"
          action={
            <Button
              type="link"
              size="small"
              onClick={() => setShowErrorDetail((previous) => !previous)}
            >
              {showErrorDetail ? '收起详情' : '错误详情'}
            </Button>
          }
          description={
            showErrorDetail ? (
              <pre
                style={{
                  margin: 0,
                  maxHeight: '200px',
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                  fontSize: '12px',
                }}
              >
                {error}
              </pre>
            ) : undefined
          }
        />
      )}
      {content}
    </>
  );
}
