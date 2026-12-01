import { useEffect, useState } from 'react';
import { Button, Col, Divider, Input, Row, Typography } from 'antd';
import Checkbox from 'antd/es/checkbox';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import BatchWithdrawModal from '../withdraws/BatchWithdrawModal';
import AccountRecordListView, {
  AccountRecordsModeProps,
} from '../AccountRecordListView';
import useContractAccountRecords from '../useContractAccountRecords';
import useRecordActions from '../useRecordActions';

const { Text } = Typography;

export default function AvailableQueryModeView({
  contract,
  normal,
  renderType,
}: AccountRecordsModeProps) {
  const { t } = useTranslation();
  const account = useWalletsActiveAccount();
  const page = useContractAccountRecords({ contract, normal, available: true });
  const { actions, modals } = useRecordActions(contract);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [batch, setBatch] = useState<AccountRecord[]>();
  const { records, queryId } = page;
  const { current, pageSize } = page.pagination;
  const checked = records.filter((record) => checkedIds.includes(record.id));

  useEffect(() => {
    setCheckedIds([]);
  }, [records, current, pageSize, queryId]);

  useEffect(() => {
    setBatch(undefined);
  }, [current, pageSize, queryId]);

  const openBatch = () => {
    const valid = checked.filter(
      (record) =>
        record.addr.toLowerCase() === account.toLowerCase() &&
        record.contractAddress?.toLowerCase() ===
          contract?.address.toLowerCase(),
    );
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
          <Checkbox
            checked={records.length > 0 && checked.length === records.length}
            indeterminate={
              checked.length > 0 && checked.length < records.length
            }
            onClick={() =>
              setCheckedIds(
                checked.length === records.length
                  ? []
                  : records.map((record) => record.id),
              )
            }
          />
          <Text>勾选所有</Text>
          <Divider type="vertical" />
          <Button
            disabled={checked.length === 0 || page.loading}
            onClick={openBatch}
          >
            批量提现
          </Button>
        </Col>
      </Row>
      <AccountRecordListView
        records={records}
        loading={page.loading}
        error={page.error}
        pagination={page.pagination}
        renderType={renderType}
        checkedIds={checkedIds}
        actions={{
          ...actions,
          checked: (record) => {
            setCheckedIds((previous) =>
              previous.includes(record.id)
                ? previous.filter((id) => id !== record.id)
                : [...previous, record.id],
            );
          },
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
