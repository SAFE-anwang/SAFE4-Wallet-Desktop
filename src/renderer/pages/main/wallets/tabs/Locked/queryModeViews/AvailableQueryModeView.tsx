import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Col,
  Divider,
  Input,
  Row,
  Space,
  Typography,
  message,
} from 'antd';
import Checkbox from 'antd/es/checkbox';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import { ZERO } from '../../../../../../utils/CurrentAmountUtils';
import BatchWithdrawModal from '../withdraws/BatchWithdrawModal';
import AccountRecordListView, {
  AccountRecordsModeProps,
} from '../AccountRecordListView';
import useContractAccountRecords from '../useContractAccountRecords';
import useRecordActions from '../useRecordActions';

const { Text } = Typography;

const MAX_SELECTED_RECORDS = 100;

export default function AvailableQueryModeView({
  contract,
  normal,
  renderType,
}: AccountRecordsModeProps) {
  const { t } = useTranslation();
  const account = useWalletsActiveAccount();
  const page = useContractAccountRecords({ contract, normal, available: true });
  const { actions, modals } = useRecordActions(contract);
  const [selectedRecords, setSelectedRecords] = useState<
    Record<number, AccountRecord>
  >({});
  const [batch, setBatch] = useState<AccountRecord[]>();
  const { records, queryId } = page;
  const { current, pageSize } = page.pagination;
  const selected = useMemo(
    () => Object.values(selectedRecords),
    [selectedRecords],
  );
  const selectedIds = useMemo(
    () => selected.map((record) => record.id),
    [selected],
  );
  const selectedAmount = useMemo(
    () =>
      selected
        .reduce(
          (total, record) => (record.amount ? total.add(record.amount) : total),
          ZERO,
        )
        .toFixed(6),
    [selected],
  );
  const selectedOnPage = records.filter(
    (record) => selectedRecords[record.id],
  ).length;
  const allPageSelected =
    records.length > 0 && selectedOnPage === records.length;
  const partiallyPageSelected =
    selectedOnPage > 0 && selectedOnPage < records.length;

  const pageKey = [
    current,
    pageSize,
    queryId ?? '',
    contract?.address ?? '',
    normal,
    account,
  ].join(':');
  const previousPageRef = useRef<{ key: string; ids: number[] }>({
    key: '',
    ids: [],
  });

  useEffect(() => {
    setSelectedRecords({});
    setBatch(undefined);
  }, [queryId, contract?.address, normal, account]);

  useEffect(() => {
    const previousPage = previousPageRef.current;
    setSelectedRecords((previous) => {
      let changed = false;
      const next = { ...previous };
      if (previousPage.key === pageKey) {
        previousPage.ids.forEach((id) => {
          if (!records.some((record) => record.id === id) && next[id]) {
            delete next[id];
            changed = true;
          }
        });
      }
      records.forEach((record) => {
        if (next[record.id] && next[record.id] !== record) {
          next[record.id] = record;
          changed = true;
        }
      });
      return changed ? next : previous;
    });
    previousPageRef.current = {
      key: pageKey,
      ids: records.map((record) => record.id),
    };
  }, [records, pageKey]);

  const toggleRecord = (record: AccountRecord) => {
    if (selectedRecords[record.id]) {
      setSelectedRecords((previous) => {
        const next = { ...previous };
        delete next[record.id];
        return next;
      });
      return;
    }
    if (selected.length >= MAX_SELECTED_RECORDS) {
      message.warning(t('wallet_batch_max_selection'));
      return;
    }
    setSelectedRecords((previous) => ({
      ...previous,
      [record.id]: record,
    }));
  };

  const togglePage = (checked: boolean) => {
    if (!checked) {
      setSelectedRecords((previous) => {
        const next = { ...previous };
        records.forEach((record) => {
          delete next[record.id];
        });
        return next;
      });
      return;
    }
    const unselectedPageRecords = records.filter(
      (record) => !selectedRecords[record.id],
    );
    const remaining = Math.max(0, MAX_SELECTED_RECORDS - selected.length);
    if (unselectedPageRecords.length > remaining) {
      message.warning(t('wallet_batch_max_selection'));
    }
    if (remaining === 0) {
      return;
    }
    setSelectedRecords((previous) => {
      const next = { ...previous };
      unselectedPageRecords.slice(0, remaining).forEach((record) => {
        next[record.id] = record;
      });
      return next;
    });
  };

  const openBatch = () => {
    const valid = selected
      .filter(
        (record) =>
          record.addr.toLowerCase() === account.toLowerCase() &&
          record.contractAddress?.toLowerCase() ===
            contract?.address.toLowerCase(),
      )
      .sort((left, right) => right.id - left.id);
    if (valid.length) {
      setBatch(valid);
    }
  };

  return (
    <>
      <Row>
        <Col span={12}>
          <Input.Search
            value={page.search.value}
            onChange={page.search.onChange}
            onSearch={page.search.onSearch}
            size="large"
            placeholder={t('wallet_locked_placehold_inputAccountRecordId')}
          />
        </Col>
        <Col span={12} style={{ textAlign: 'right' }}>
          <Button
            disabled={selected.length === 0 || page.loading}
            onClick={openBatch}
          >
            {t('wallet_batch_withdraw')}
          </Button>
        </Col>
      </Row>
      <Row justify="end" align="middle" style={{ marginTop: '10px' }}>
        <Space align="center">
          <Checkbox
            checked={allPageSelected}
            indeterminate={partiallyPageSelected}
            onChange={(event) => togglePage(event.target.checked)}
          >
            {t('wallet_batch_select_all')}
          </Checkbox>
          <Divider type="vertical" style={{ margin: 0 }} />
          <Button
            type="link"
            size="small"
            disabled={selected.length === 0}
            onClick={() => setSelectedRecords({})}
          >
            {t('wallet_batch_cancel_all')}
          </Button>
          <Divider type="vertical" style={{ margin: 0 }} />
          <Text type="secondary">
            {t('wallet_batch_selected', {
              selected: selected.length,
              total: page.pagination.total,
            })}
          </Text>
          <Divider type="vertical" style={{ margin: 0 }} />
          <Text type="secondary">{selectedAmount} SAFE</Text>
        </Space>
      </Row>
      <AccountRecordListView
        records={records}
        loading={page.loading}
        error={page.error}
        pagination={page.pagination}
        renderType={renderType}
        checkedIds={selectedIds}
        actions={{
          ...actions,
          checked: toggleRecord,
        }}
      />
      {modals}
      {batch && contract && (
        <BatchWithdrawModal
          accountRecords={batch}
          accountManagerContract={contract}
          openBatchWithdrawModal
          setOpenBatchWithdrawModal={(isOpen) => {
            if (!isOpen) setBatch(undefined);
          }}
        />
      )}
    </>
  );
}
