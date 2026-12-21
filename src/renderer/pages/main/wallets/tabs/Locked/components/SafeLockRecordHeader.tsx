import { Col, Row, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

const { Text } = Typography;

export default function SafeLockRecordHeader({
  showDays = false,
}: {
  // eslint-disable-next-line react/require-default-props
  showDays?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Row gutter={16}>
      <Col span={showDays ? 7 : 8}>
        <Text type="secondary">{t('wallet_locked_accountRecordLockId')}</Text>
      </Col>
      <Col span={showDays ? 7 : 8}>
        <Text type="secondary">{t('wallet_locked_unlockHeight')}</Text>
      </Col>
      {showDays && (
        <Col span={4}>
          <Text type="secondary">{t('wallet_locked_addDays')}</Text>
        </Col>
      )}
      <Col span={showDays ? 6 : 8} style={{ textAlign: 'right' }}>
        <Text type="secondary">{t('wallet_send_amount')}</Text>
      </Col>
    </Row>
  );
}
