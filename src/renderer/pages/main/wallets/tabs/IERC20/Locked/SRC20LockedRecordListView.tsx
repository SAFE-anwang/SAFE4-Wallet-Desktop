import {
  Alert,
  Button,
  Checkbox,
  Col,
  Divider,
  Empty,
  List,
  Pagination,
  Radio,
  Row,
  Space,
  Timeline,
  Typography,
  message,
} from 'antd';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import {
  useBlockNumber,
  useTimestamp,
} from '../../../../../../state/application/hooks';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import { SRC20LockRecord } from '../../../../../../structs/SRC20Locked';
import SRC20LockedRecordRender from './SRC20LockedRecordRender';
import {
  groupSRC20LockRecords,
  SRC20_GROUP_PAGE_SIZE,
  SRC20LockGroup,
} from './src20LockGrouping';

const { Text } = Typography;

type SRC20LockFilter = 'all' | 'locked' | 'available';

const MAX_SELECTED_LOCK_RECORDS = 100;

const groupColor = (group: SRC20LockGroup) => {
  if (group.kind === 'unlocked') {
    return 'green';
  }
  if (group.kind === 'beyond') {
    return 'gray';
  }
  return 'blue';
};

export default function SRC20LockedRecordListView({
  token,
  records,
  loading,
  renderProgress,
  error,
  onWithdraw,
  onBatchWithdraw,
}: {
  token: Token;
  records: SRC20LockRecord[];
  loading: boolean;
  renderProgress: () => ReactNode;
  // eslint-disable-next-line react/require-default-props
  error?: string;
  // eslint-disable-next-line react/require-default-props
  onWithdraw?: (record: SRC20LockRecord) => void;
  // eslint-disable-next-line react/require-default-props
  onBatchWithdraw?: (records: SRC20LockRecord[]) => void;
}) {
  const { t } = useTranslation();
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const [filter, setFilter] = useState<SRC20LockFilter>('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [pages, setPages] = useState<Record<string, number>>({});

  const filteredRecords = useMemo(
    () =>
      records.filter((record) => {
        if (filter === 'locked') {
          return record.unlockHeight > blockNumber;
        }
        if (filter === 'available') {
          return record.unlockHeight <= blockNumber;
        }
        return true;
      }),
    [records, filter, blockNumber],
  );

  const filteredAmount = useMemo(
    () =>
      filteredRecords
        .reduce((total, record) => total.add(record.amount), ZERO)
        .toFixed(6),
    [filteredRecords],
  );

  const groups = useMemo(
    () => groupSRC20LockRecords(filteredRecords, blockNumber, timestamp),
    [filteredRecords, blockNumber, timestamp],
  );

  const selectedRecords = useMemo(
    () => filteredRecords.filter((record) => selectedIds.includes(record.id)),
    [filteredRecords, selectedIds],
  );
  const selectedAmount = useMemo(
    () =>
      selectedRecords
        .reduce((total, record) => total.add(record.amount), ZERO)
        .toFixed(6),
    [selectedRecords],
  );

  const availablePageRecords = useMemo(() => {
    const group = groups.find((item) => item.kind === 'unlocked');
    if (!group) {
      return [];
    }
    const totalPages = Math.max(
      1,
      Math.ceil(group.records.length / SRC20_GROUP_PAGE_SIZE),
    );
    const page = Math.min(pages[group.key] ?? 1, totalPages);
    return group.records.slice(
      (page - 1) * SRC20_GROUP_PAGE_SIZE,
      page * SRC20_GROUP_PAGE_SIZE,
    );
  }, [groups, pages]);

  useEffect(() => {
    setSelectedIds([]);
    setPages({});
  }, [filter]);

  useEffect(() => {
    setSelectedIds((previous) =>
      previous.filter((id) =>
        records.some(
          (record) => record.id === id && record.unlockHeight <= blockNumber,
        ),
      ),
    );
  }, [records, blockNumber]);

  const pageIds = useMemo(
    () => availablePageRecords.map((record) => record.id),
    [availablePageRecords],
  );
  const selectedOnPage = pageIds.filter((id) =>
    selectedIds.includes(id),
  ).length;
  const allPageSelected =
    pageIds.length > 0 && selectedOnPage === pageIds.length;
  const partiallyPageSelected = selectedOnPage > 0 && !allPageSelected;

  const toggleRecord = (record: SRC20LockRecord) => {
    if (selectedIds.includes(record.id)) {
      setSelectedIds((previous) => previous.filter((id) => id !== record.id));
      return;
    }
    if (selectedIds.length >= MAX_SELECTED_LOCK_RECORDS) {
      message.warning(t('wallet_src20_lock_max_selection'));
      return;
    }
    setSelectedIds((previous) => [...previous, record.id]);
  };

  const togglePage = (checked: boolean) => {
    if (!checked) {
      const pageIdSet = new Set(pageIds);
      setSelectedIds((previous) => previous.filter((id) => !pageIdSet.has(id)));
      return;
    }
    const unselectedPageIds = pageIds.filter((id) => !selectedIds.includes(id));
    const remaining = Math.max(
      0,
      MAX_SELECTED_LOCK_RECORDS - selectedIds.length,
    );
    if (unselectedPageIds.length > remaining) {
      message.warning(t('wallet_src20_lock_max_selection'));
    }
    setSelectedIds([...selectedIds, ...unselectedPageIds.slice(0, remaining)]);
  };

  const groupTitle = (group: SRC20LockGroup) => {
    if (group.kind === 'unlocked') {
      return t('wallet_src20_lock_group_unlocked');
    }
    if (group.kind === 'beyond') {
      return t('wallet_src20_lock_group_beyond');
    }
    return group.title ?? '';
  };

  const emptyContent =
    loading && records.length === 0 ? (
      <List loading dataSource={[]} style={{ marginTop: '10px' }} />
    ) : (
      <Empty
        style={{ marginTop: '20px' }}
        description={t('wallet_src20_lock_empty')}
      />
    );

  return (
    <>
      {error && (
        <Alert
          style={{ marginBottom: '10px' }}
          type="error"
          showIcon
          message={error}
        />
      )}
      <Row gutter={12} align="middle">
        <Col flex="none">{renderProgress()}</Col>
        <Col flex="none">
          <Divider type="vertical" style={{ margin: 0, height: 24 }} />
        </Col>
        <Col flex="auto">
          <Radio.Group
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            style={{
              display: 'flex',
              alignItems: 'center',
              columnGap: '24px',
            }}
            options={[
              { label: t('wallet_src20_lock_filter_all'), value: 'all' },
              { label: t('wallet_src20_lock_filter_locked'), value: 'locked' },
              {
                label: t('wallet_src20_lock_filter_available'),
                value: 'available',
              },
            ]}
          />
        </Col>
        {filter === 'available' && (
          <Col flex="none">
            <Button
              type="primary"
              disabled={selectedRecords.length === 0 || !onBatchWithdraw}
              onClick={() => onBatchWithdraw?.(selectedRecords)}
            >
              {t('wallet_src20_lock_batch_withdraw')}
            </Button>
          </Col>
        )}
      </Row>
      <Row justify="space-between" align="middle" style={{ marginTop: '10px' }}>
        <Text type="secondary">
          {t('wallet_src20_lock_result', {
            count: filteredRecords.length,
            amount: filteredAmount,
            symbol: token.symbol,
          })}
        </Text>
        {filter === 'available' && (
          <Space>
            <Checkbox
              checked={allPageSelected}
              indeterminate={partiallyPageSelected}
              onChange={(event) => togglePage(event.target.checked)}
            >
              {t('wallet_src20_lock_select_all')}
            </Checkbox>
            <Divider type="vertical" style={{ margin: 0 }} />
            <Button
              type="link"
              size="small"
              disabled={selectedRecords.length === 0}
              onClick={() => setSelectedIds([])}
            >
              {t('wallet_src20_lock_cancel_all')}
            </Button>
            <Divider type="vertical" style={{ margin: 0 }} />
            <Text type="secondary">
              {t('wallet_src20_lock_selected', {
                selected: selectedRecords.length,
                total: filteredRecords.length,
              })}
            </Text>
            <Divider type="vertical" style={{ margin: 0 }} />
            <Text type="secondary">
              {selectedAmount} {token.symbol}
            </Text>
          </Space>
        )}
      </Row>
      {filteredRecords.length === 0 ? (
        emptyContent
      ) : (
        <Timeline
          style={{ marginTop: '20px' }}
          items={groups.map((group) => {
            const totalPages = Math.max(
              1,
              Math.ceil(group.records.length / SRC20_GROUP_PAGE_SIZE),
            );
            const page = Math.min(pages[group.key] ?? 1, totalPages);
            const pageRecords = group.records.slice(
              (page - 1) * SRC20_GROUP_PAGE_SIZE,
              page * SRC20_GROUP_PAGE_SIZE,
            );
            const amount = group.records
              .reduce((total, record) => total.add(record.amount), ZERO)
              .toFixed(6);
            return {
              key: group.key,
              color: groupColor(group),
              children: (
                <>
                  <Row justify="space-between" align="middle">
                    <Space size={8} wrap>
                      <Text strong>{groupTitle(group)}</Text>
                      <Text type="secondary">
                        {t('wallet_src20_lock_group_summary', {
                          count: group.records.length,
                          amount,
                          symbol: token.symbol,
                        })}
                      </Text>
                    </Space>
                  </Row>
                  <List
                    dataSource={pageRecords}
                    grid={{ gutter: 6, column: 8 }}
                    style={{ marginTop: '10px' }}
                    renderItem={(record) => (
                      <List.Item key={record.id}>
                        <SRC20LockedRecordRender
                          record={record}
                          blockNumber={blockNumber}
                          timestamp={timestamp}
                          symbol={token.symbol ?? ''}
                          available={record.unlockHeight <= blockNumber}
                          selectable={filter === 'available'}
                          checked={selectedIds.includes(record.id)}
                          onToggle={toggleRecord}
                          onWithdraw={(target) => onWithdraw?.(target)}
                        />
                      </List.Item>
                    )}
                  />
                  {group.records.length > SRC20_GROUP_PAGE_SIZE && (
                    <Pagination
                      size="small"
                      current={page}
                      pageSize={SRC20_GROUP_PAGE_SIZE}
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
      )}
    </>
  );
}
