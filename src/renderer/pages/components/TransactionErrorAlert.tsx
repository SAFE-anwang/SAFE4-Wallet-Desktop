import { Alert, Button, Divider, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const { Text } = Typography;

export default function TransactionErrorAlert({ error }: { error: any }) {
  const { t } = useTranslation();
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    setShowDetail(false);
  }, [error]);

  if (!error) {
    return null;
  }

  const reason = error?.reason ?? error?.message ?? String(error);
  const detail = typeof error === 'string' ? undefined : error?.message;

  return (
    <Alert
      style={{ marginTop: '12px' }}
      message={t('error')}
      description={
        <>
          <Text strong type="danger">
            {reason}
          </Text>
          {detail && (
            <>
              <br />
              {!showDetail && (
                <Button
                  type="link"
                  style={{ padding: 0 }}
                  onClick={() => setShowDetail(true)}
                >
                  [{t('error_view')}]
                </Button>
              )}
              {showDetail && (
                <>
                  <Divider style={{ margin: '8px 0px' }} />
                  <div
                    style={{
                      maxHeight: '200px',
                      overflowY: 'scroll',
                    }}
                  >
                    {detail}
                  </div>
                </>
              )}
            </>
          )}
        </>
      }
      type="error"
      showIcon
    />
  );
}
