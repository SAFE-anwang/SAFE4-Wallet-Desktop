import { Col, Row, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { SRC20LockRecord } from '../../../../../../../structs/SRC20Locked';

const { Text } = Typography;

export default function SRC20WithdrawRecordRow({
  record,
  symbol,
}: {
  record: SRC20LockRecord;
  symbol: string;
}) {
  const { t } = useTranslation();

  return (
    <Row gutter={16} align="middle">
      <Col span={8}>
        <Text strong>{record.id}</Text>
      </Col>
      <Col span={8}>
        <Text type="success" style={{ fontWeight: 400 }}>
          {t('wallet_src20_lock_group_unlocked')}
        </Text>
      </Col>
      <Col span={8} style={{ textAlign: 'right' }}>
        <Text strong>
          {record.amount.toFixed(6)} {symbol}
        </Text>
      </Col>
    </Row>
  );
}
