import { Image } from 'antd';
import { SAFE_LOGO } from '../../assets/logo/AssetsLogo';

export default function TokenLogo({
  width = '30px',
  height = '30px',
}: {
  // eslint-disable-next-line react/require-default-props
  width?: number | string;
  // eslint-disable-next-line react/require-default-props
  height?: number | string;
}) {
  return (
    <Image preview={false} width={width} height={height} src={SAFE_LOGO} />
  );
}
