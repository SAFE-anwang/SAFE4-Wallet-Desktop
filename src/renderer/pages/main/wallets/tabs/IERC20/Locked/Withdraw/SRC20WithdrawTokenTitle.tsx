import { Space, Typography } from 'antd';
import { Token } from '@uniswap/sdk';
import ERC20TokenLogoComponent from '../../../../../../components/ERC20TokenLogoComponent';
import TokenName from '../../../../../../components/TokenName';

const { Text } = Typography;

export default function SRC20WithdrawTokenTitle({
  token,
  title,
}: {
  token: Token;
  title: string;
}) {
  return (
    <Space align="center" size={8}>
      <ERC20TokenLogoComponent
        style={{ width: '32px', height: '32px' }}
        chainId={token.chainId}
        address={token.address}
      />
      <Text strong style={{ fontSize: '22px' }}>
        {title} {TokenName(token)}
      </Text>
      <Text code>SRC20</Text>
    </Space>
  );
}
