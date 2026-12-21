import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import { Col, Progress, Row, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { SupernodeInfo } from '../../../structs/Supernode';
import AddressComponent from '../../components/AddressComponent';
import { RenderNodeState } from './NodeState';

const { Text } = Typography;

export interface SupernodeBaseInfoProps {
  supernodeInfo: SupernodeInfo;
  // Vote stake loaded by the caller when it differs from the list snapshot.
  // eslint-disable-next-line react/require-default-props
  totalVoteAmount?: CurrencyAmount;
}

export default function SupernodeBaseInfo({
  supernodeInfo,
  totalVoteAmount,
}: SupernodeBaseInfoProps) {
  const { t } = useTranslation();
  const creationStake = supernodeInfo.founders.reduce<CurrencyAmount>(
    (total, founder) => total.add(founder.amount),
    CurrencyAmount.ether(JSBI.BigInt('0')),
  );
  const voteAmount = totalVoteAmount ?? supernodeInfo.totalAmount;

  return (
    <>
      <Row>
        <Col span={16}>
          <Row>
            <Col span={6}>
              <Text type="secondary">{t('node_id')}</Text>
            </Col>
            <Col span={18}>
              <Text strong>{supernodeInfo.id}</Text>
            </Col>
          </Row>
          <Row style={{ marginTop: '5px' }}>
            <Col span={6}>
              <Text type="secondary">{t('node_state')}</Text>
            </Col>
            <Col span={18}>
              <Text strong>{RenderNodeState(supernodeInfo.state, t)}</Text>
            </Col>
          </Row>
          <Row style={{ marginTop: '5px' }}>
            <Col span={6}>
              <Text type="secondary">{t('node_address')}</Text>
            </Col>
            <Col span={16}>
              <Text strong>
                <AddressComponent
                  address={supernodeInfo.addr}
                  qrcode
                  copyable
                />
              </Text>
            </Col>
          </Row>
          <Row style={{ marginTop: '5px' }}>
            <Col span={6}>
              <Text type="secondary">{t('node_name')}</Text>
            </Col>
            <Col span={18}>
              <Text strong>{supernodeInfo.name}</Text>
            </Col>
          </Row>
          <Row style={{ marginTop: '5px' }}>
            <Col span={6}>
              <Text type="secondary">{t('node_creator')}</Text>
            </Col>
            <Col span={16}>
              <Text strong>
                <AddressComponent
                  address={supernodeInfo.creator}
                  qrcode
                  copyable
                />
              </Text>
            </Col>
          </Row>
        </Col>
        <Col span={8}>
          <Text type="secondary">{t('wallet_supernodes_incentiveplan')}</Text>
          <br />
          <br />
          <Row>
            <Col span={10}>
              <Text strong>
                {t('wallet_supernodes_incentiveplan_creator')}{' '}
                {supernodeInfo.incentivePlan.creator}%
              </Text>
            </Col>
            <Col span={14}>
              <Progress
                percent={supernodeInfo.incentivePlan.creator}
                showInfo={false}
              />
            </Col>
          </Row>
          <Row>
            <Col span={10}>
              <Text strong>
                {t('wallet_supernodes_incentiveplan_members')}{' '}
                {supernodeInfo.incentivePlan.partner}%
              </Text>
            </Col>
            <Col span={14}>
              <Progress
                percent={supernodeInfo.incentivePlan.partner}
                showInfo={false}
              />
            </Col>
          </Row>
          <Row>
            <Col span={10}>
              <Text strong>
                {t('wallet_supernodes_incentiveplan_voters')}{' '}
                {supernodeInfo.incentivePlan.voter}%
              </Text>
            </Col>
            <Col span={14}>
              <Progress
                percent={supernodeInfo.incentivePlan.voter}
                showInfo={false}
              />
            </Col>
          </Row>
        </Col>
      </Row>
      <Row style={{ marginTop: '5px' }}>
        <Col span={4}>
          <Text type="secondary">{t('wallet_supernodes_createstake')}</Text>
        </Col>
        <Col span={20}>
          <Text strong>{creationStake.toFixed(6)} SAFE</Text>
        </Col>
      </Row>
      <Row style={{ marginTop: '5px' }}>
        <Col span={4}>
          <Text type="secondary">{t('wallet_supernodes_votestake')}</Text>
        </Col>
        <Col span={20}>
          <Text strong>
            {voteAmount ? `${voteAmount.toFixed(6)} SAFE` : '-'}
          </Text>
        </Col>
      </Row>
      <Row style={{ marginTop: '5px' }}>
        <Col span={4}>
          <Text type="secondary">{t('node_enode')}</Text>
        </Col>
        <Col span={20}>
          <Text strong style={{ wordBreak: 'break-all' }}>
            {supernodeInfo.enode}
          </Text>
        </Col>
      </Row>
      <Row style={{ marginTop: '5px' }}>
        <Col span={4}>
          <Text type="secondary">{t('node_description')}</Text>
        </Col>
        <Col span={20}>
          <Text strong>{supernodeInfo.description}</Text>
        </Col>
      </Row>
    </>
  );
}
