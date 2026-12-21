import { Col, Row, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

const { Text } = Typography;

export default function SRC20WithdrawRecordHeader() {
  const { t } = useTranslation();
  return (
    <Row gutter={16}>
      <Col span={8}>
        <Text type="secondary">{t('wallet_locked_accountRecordLockId')}</Text>
      </Col>
      <Col span={8}>
        <Text type="secondary">{t('wallet_locked_unlockHeight')}</Text>
      </Col>
      <Col span={8} style={{ textAlign: 'right' }}>
        <Text type="secondary">{t('wallet_send_amount')}</Text>
      </Col>
    </Row>
  );
}
