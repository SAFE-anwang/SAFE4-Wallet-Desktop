import { Col, Divider, Row, Space, Tooltip, Typography } from 'antd';
import {
  ApartmentOutlined,
  ClusterOutlined,
  ContainerOutlined,
  LockOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import {
  useBlockNumber,
  useTimestamp,
} from '../../../../../../state/application/hooks';
import { DateTimeFormat } from '../../../../../../utils/DateUtils';
import { EmptyContract } from '../../../../../../constants/SystemContracts';
import useSupernodeAddresses from '../../../../../../hooks/useSupernodeAddresses';

const { Text } = Typography;

export default function SafeLockRecordRow({
  record,
  mode = 'withdraw',
  days,
}: {
  record: AccountRecord;
  // eslint-disable-next-line react/require-default-props
  mode?: 'withdraw' | 'addLockDays';
  // eslint-disable-next-line react/require-default-props
  days?: number | null;
}) {
  const { t } = useTranslation();
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const supernodeAddresses = useSupernodeAddresses();
  const locked = record.unlockHeight > blockNumber;
  const showDays = days !== undefined;
  const frozenAddr = record.recordUseInfo?.frozenAddr;
  const votedAddr = record.recordUseInfo?.votedAddr;
  const isNode = !!frozenAddr && frozenAddr !== EmptyContract.EMPTY;
  const isVoted = !!votedAddr && votedAddr !== EmptyContract.EMPTY;
  const isSupernode = supernodeAddresses.includes(frozenAddr ?? '');
  const secondColumn =
    mode === 'withdraw' || !locked ? (
      <Text type="success" style={{ fontWeight: 400 }}>
        {t('wallet_unlocked')}
      </Text>
    ) : (
      <Tooltip title={record.unlockHeight}>
        <Text type="secondary">
          {DateTimeFormat(
            ((record.unlockHeight - blockNumber) * 30 + timestamp) * 1000,
          )}
        </Text>
      </Tooltip>
    );

  return (
    <Row gutter={16} align="middle">
      <Col span={showDays ? 7 : 8}>
        <Space size={4} align="center">
          {locked && <LockOutlined />}
          <Text strong>{record.id}</Text>
          {(isVoted || isNode) && (
            <Divider type="vertical" style={{ margin: '0 2px' }} />
          )}
          {isVoted && (
            <Tooltip title={t('wallet_locked_voted')}>
              <ContainerOutlined />
            </Tooltip>
          )}
          {isNode && (
            <Tooltip
              title={`用于创建${isSupernode ? '超级节点' : '主节点'}:${frozenAddr}`}
            >
              {isSupernode ? <ClusterOutlined /> : <ApartmentOutlined />}
            </Tooltip>
          )}
        </Space>
      </Col>
      <Col span={showDays ? 7 : 8}>{secondColumn}</Col>
      {showDays && (
        <Col span={4}>
          <Text type="secondary">
            {days === null ? '-' : `+${days} ${t('days')}`}
          </Text>
        </Col>
      )}
      <Col span={showDays ? 6 : 8} style={{ textAlign: 'right' }}>
        <Text strong>{record.amount.toFixed(6)} SAFE</Text>
      </Col>
    </Row>
  );
}
