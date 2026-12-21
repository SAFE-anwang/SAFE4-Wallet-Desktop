import {
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Row,
  Tooltip,
  Typography,
} from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { SRC20LockRecord } from '../../../../../../structs/SRC20Locked';
import { DateTimeFormat } from '../../../../../../utils/DateUtils';

const { Text } = Typography;

export default function SRC20LockedRecordRender({
  record,
  blockNumber,
  timestamp,
  symbol,
  available,
  selectable = false,
  checked = false,
  onToggle,
  onWithdraw,
}: {
  record: SRC20LockRecord;
  blockNumber: number;
  timestamp: number;
  symbol: string;
  available: boolean;
  // eslint-disable-next-line react/require-default-props
  selectable?: boolean;
  // eslint-disable-next-line react/require-default-props
  checked?: boolean;
  // eslint-disable-next-line react/require-default-props
  onToggle?: (record: SRC20LockRecord) => void;
  // eslint-disable-next-line react/require-default-props
  onWithdraw?: (record: SRC20LockRecord) => void;
}) {
  const { t } = useTranslation();
  const locked = !available;
  const unlockDateTime = locked
    ? DateTimeFormat(
        ((record.unlockHeight - blockNumber) * 30 + timestamp) * 1000,
      )
    : undefined;

  return (
    <Card size="small">
      <Row>
        <Col span={24}>
          <Text strong type="secondary">
            # {record.id}
          </Text>
          {selectable && (
            <Checkbox
              checked={checked}
              style={{ float: 'right' }}
              onChange={() => onToggle?.(record)}
            />
          )}
          <br />
          {locked && <LockOutlined />}
          <Text strong>
            {record.amount.toFixed(2)} {symbol}
          </Text>
        </Col>
        <Divider style={{ margin: '4px 0' }} />
        <Col span={24}>
          <Tooltip title={unlockDateTime}>
            <Button
              style={{ float: 'right' }}
              disabled={!available}
              size="small"
              type="primary"
              onClick={() => onWithdraw?.(record)}
            >
              {t('wallet_withdraw')}
            </Button>
          </Tooltip>
        </Col>
      </Row>
    </Card>
  );
}
