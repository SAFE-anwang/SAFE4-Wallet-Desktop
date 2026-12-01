import { Col, Row, Statistic } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  useSafe4Balance,
  useWalletsActiveAccount,
} from '../../../../../state/wallets/hooks';

export default function LockAmountOverview() {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const balance = useSafe4Balance([activeAccount])[activeAccount];

  return (
    <>
      <Statistic
        title={t('wallet_balanceOfAccountManager')}
        value={balance?.total?.amount?.toFixed(6)}
      />
      <Row style={{ marginTop: '50px' }}>
        <Col span={8}>
          <Statistic
            title={t('wallet_accountManager_avaiable')}
            value={balance?.avaiable?.amount?.toFixed(6)}
          />
        </Col>
        <Col span={8}>
          <Statistic
            title={t('wallet_accountManager_locked')}
            value={balance?.locked?.amount?.toFixed(6)}
          />
        </Col>
        <Col span={8}>
          <Statistic
            title={t('wallet_accountManager_freeze')}
            value={balance?.used?.amount?.toFixed(6)}
          />
        </Col>
      </Row>
    </>
  );
}
