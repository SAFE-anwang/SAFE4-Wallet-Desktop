import { Alert, Divider, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import Safescan from './Safescan';

const { Text } = Typography;

export default function TransactionHashAlert({ hash }: { hash: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Alert
        style={{ marginTop: '12px' }}
        type="success"
        showIcon
        message={t('transactionHash')}
        description={
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <Text copyable={{ text: hash }} style={{ wordBreak: 'break-all' }}>
              {hash}
            </Text>
            <Safescan url={`/tx/${hash}`} />
          </span>
        }
      />
      <Divider />
    </>
  );
}
