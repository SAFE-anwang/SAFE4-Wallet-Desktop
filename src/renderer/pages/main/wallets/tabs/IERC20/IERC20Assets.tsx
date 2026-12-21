import {
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Row,
  Space,
  Typography,
} from 'antd';
import {
  AppstoreAddOutlined,
  ArrowLeftOutlined,
  FileSearchOutlined,
  LockOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import { ChainId, Token, TokenAmount } from '@uniswap/sdk';
import {
  useTokenBalances,
  useWalletsActiveAccount,
} from '../../../../../state/wallets/hooks';
import TokenSendModal from './TokenSendModal';
import { useWalletTokens } from '../../../../../state/transactions/hooks';
import AddressComponent from '../../../../components/AddressComponent';
import { useTranslation } from 'react-i18next';
import ERC20TokenLogoComponent from '../../../../components/ERC20TokenLogoComponent';
import {
  useAuditTokenList,
  useMarketTokenPrices,
} from '../../../../../state/audit/hooks';
import TokenName from '../../../../components/TokenName';
import TokenSymbol from '../../../../components/TokenSymbol';
import TokenAddModalAndTokenList from './TokenAddModalAndTokenList';
import {
  IPC_CHANNEL,
  Safe4NetworkChainId,
  USDT,
  WSAFE,
} from '../../../../../config';
import { useDispatch } from 'react-redux';
import { removeERC20Token } from '../../../../../state/transactions/actions';
import {
  ERC20Tokens_Methods,
  ERC20TokensSignal,
} from '../../../../../../main/handlers/ERC20TokenSignalHandler';
import VIewTokenModal from './VIewTokenModal';
import SRC20Locked from './Locked/SRC20Locked';
import SRC20LockModal from './Locked/Lock/SRC20LockModal';
import { TokenPriceVO } from '../../../../../services';
const { Text } = Typography;

export default () => {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const [openTokenSendModal, setOpenTokenSendModal] = useState(false);
  const [openViewTokenModal, setOpenViewTokenModal] = useState(false);
  const [openTokenAddModal, setOpenTokenAddModal] = useState(false);
  const [selectedToken, setSelectedToken] = useState<Token>();
  const [selectedLockToken, setSelectedLockToken] = useState<Token>();
  const [openSRC20LockModal, setOpenSRC20LockModal] = useState(false);
  const [lockRefreshSignal, setLockRefreshSignal] = useState(0);

  const dispatch = useDispatch();
  const auditTokens:
    | {
        address: string;
        name?: string;
        symbol?: string;
        decimals: number;
        chainId: number;
        creator?: string;
        logoURI?: string;
      }[]
    | undefined = useAuditTokenList();

  const walletTokens = useWalletTokens();
  const tokenAmounts = useTokenBalances(activeAccount, walletTokens);
  const tokens = useMemo(() => {
    const tokens =
      walletTokens &&
      walletTokens.filter((token) => {
        return token.name != 'Safeswap V2';
      });
    if (auditTokens && tokens) {
      const auditMap = auditTokens.reduce(
        (map, token) => {
          map[token.address] = token;
          return map;
        },
        {} as { [address: string]: any },
      );
      if (tokens.length >= 1) {
        // 如果存在多个代币,则进行排序
        const _default = tokens.slice(0, 2);
        const _left = tokens.slice(2);
        const _second = _left.filter(
          (token) => auditMap[token.address] && auditMap[token.address].logoURI,
        );
        const _thrid = _left.filter(
          (token) =>
            auditMap[token.address] && !auditMap[token.address].logoURI,
        );
        const _forth = _left.filter((token) => !auditMap[token.address]);
        return _default.concat(_second).concat(_thrid).concat(_forth);
      }
      return tokens;
    }
    return tokens;
  }, [walletTokens, auditTokens]);
  const tokenPrices = useMarketTokenPrices();
  const tokenPricesMap = tokenPrices?.reduce(
    (map, tokenPrice) => {
      map[tokenPrice.address] = tokenPrice;
      return map;
    },
    {} as { [address: string]: TokenPriceVO },
  );

  const disalbeHide = (address: string) => {
    if (
      address.toLocaleLowerCase() ==
        WSAFE[Safe4NetworkChainId.Testnet].address.toLocaleLowerCase() ||
      address.toLocaleLowerCase() ==
        WSAFE[Safe4NetworkChainId.Mainnet].address.toLocaleLowerCase() ||
      address.toLocaleLowerCase() ==
        USDT[Safe4NetworkChainId.Testnet].address.toLocaleLowerCase() ||
      address.toLocaleLowerCase() ==
        USDT[Safe4NetworkChainId.Mainnet].address.toLocaleLowerCase()
    ) {
      return true;
    }
    return false;
  };

  const removeToken = (address: string, chainId: number) => {
    dispatch(removeERC20Token({ chainId, address }));
    window.electron.ipcRenderer.sendMessage(IPC_CHANNEL, [
      ERC20TokensSignal,
      ERC20Tokens_Methods.remove,
      [
        {
          chainId,
          address,
        },
      ],
    ]);
  };

  if (selectedLockToken) {
    return (
      <>
        <Row align="middle" style={{ marginBottom: '20px' }}>
          <Button
            icon={<ArrowLeftOutlined />}
            size="large"
            onClick={() => setSelectedLockToken(undefined)}
          >
            {t('return')}
          </Button>
          <Button
            icon={<LockOutlined />}
            size="large"
            type="primary"
            style={{ marginLeft: '10px' }}
            onClick={() => setOpenSRC20LockModal(true)}
          >
            {t('wallet_src20_lock_action')}
          </Button>
          <Divider type="vertical" style={{ height: '40px' }} />
          <ERC20TokenLogoComponent
            style={{ width: '40px', height: '40px' }}
            chainId={selectedLockToken.chainId}
            address={selectedLockToken.address}
          />
          <Row style={{ marginLeft: '10px' }}>
            <Col span={24}>
              <Text strong>{TokenName(selectedLockToken)}</Text>
              <Text style={{ fontSize: '14px', marginLeft: '2px' }} code>
                SRC20
              </Text>
            </Col>
            <Col span={24}>
              <Text type="secondary">
                {TokenSymbol(selectedLockToken)} ·{' '}
                {tokenAmounts &&
                  tokenAmounts[selectedLockToken.address]?.toFixed(6)}
              </Text>
            </Col>
          </Row>
          <Col flex="auto" style={{ textAlign: 'right' }}>
            <div style={{ display: 'inline-block', textAlign: 'left' }}>
              <Text type="secondary">
                {t('wallet_src20_asset_contract_address')}
              </Text>
              <div style={{ marginTop: '4px' }}>
                <AddressComponent
                  address={selectedLockToken.address}
                  copyable
                  qrcode
                />
              </div>
            </div>
          </Col>
        </Row>
        <SRC20Locked
          token={selectedLockToken}
          refreshSignal={lockRefreshSignal}
        />
        <SRC20LockModal
          token={selectedLockToken}
          open={openSRC20LockModal}
          setOpen={setOpenSRC20LockModal}
          onLocked={() => setLockRefreshSignal((value) => value + 1)}
        />
      </>
    );
  }

  return (
    <>
      <Row>
        <Col span={24}>
          <Button
            onClick={() => {
              setOpenTokenAddModal(true);
            }}
            type="primary"
            icon={<AppstoreAddOutlined />}
          >
            {t('add')}
          </Button>
        </Col>
        {/* <Col span={24}>
        <Text>{JSON.stringify(walletTokens)}</Text>
      </Col> */}
      </Row>
      {tokens && (
        <Card
          className="menu-item-container"
          style={{ marginBottom: '20px', marginTop: '20px' }}
        >
          {tokens.map((erc20Token, index) => {
            const { address, name, symbol, chainId } = erc20Token;
            let price = undefined;
            let change = '';
            let trend = 0;
            const priceStr =
              tokenPricesMap &&
              tokenPricesMap[address] &&
              tokenPricesMap[address].price;
            const changeStr =
              tokenPricesMap &&
              tokenPricesMap[address] &&
              tokenPricesMap[address].change;
            if (priceStr) {
              price = parseFloat(priceStr).toFixed(4);
            }
            if (changeStr) {
              let changeValue = parseFloat(changeStr);
              trend = changeValue == 0 ? 0 : changeValue > 0 ? 1 : -1;
              change = (parseFloat(changeStr) * 100).toFixed(2) + '%';
            }
            return (
              <>
                {index > 0 && (
                  <>
                    <Divider style={{ margin: '0px 0px' }} />
                  </>
                )}
                <Row
                  className="menu-item"
                  style={{ height: '80px', lineHeight: '80px' }}
                >
                  <Col
                    onClick={() => {
                      setSelectedToken(erc20Token);
                      setOpenTokenSendModal(true);
                    }}
                    span={2}
                    style={{ textAlign: 'center' }}
                  >
                    <ERC20TokenLogoComponent
                      style={{ width: '48px', height: '48px' }}
                      chainId={chainId}
                      address={address}
                    />
                  </Col>
                  <Col
                    onClick={() => {
                      setSelectedToken(erc20Token);
                      setOpenTokenSendModal(true);
                    }}
                    span={8}
                  >
                    <Row>
                      <Col
                        span={24}
                        style={{ lineHeight: '35px', marginTop: '5px' }}
                      >
                        <Text strong>{TokenName(erc20Token)}</Text>
                        <Text
                          style={{ fontSize: '14px', marginLeft: '2px' }}
                          code
                        >
                          SRC20
                        </Text>
                        {price && (
                          <>
                            <Divider type="vertical" />
                            <span>
                              <Text
                                type={
                                  trend > 0
                                    ? 'success'
                                    : trend < 0
                                      ? 'danger'
                                      : 'secondary'
                                }
                                strong
                              >
                                ${price}
                              </Text>
                              <Text
                                type={
                                  trend > 0
                                    ? 'success'
                                    : trend < 0
                                      ? 'danger'
                                      : 'secondary'
                                }
                              >
                                {price && (
                                  <>
                                    {' '}
                                    ({trend == 1 && '+'}
                                    {change})
                                  </>
                                )}
                              </Text>
                            </span>
                          </>
                        )}
                      </Col>
                      <Col span={24} style={{ lineHeight: '35px' }}>
                        <Text strong>
                          {tokenAmounts &&
                            tokenAmounts[address]?.toFixed(6)}{' '}
                        </Text>
                        <Text type="secondary">{TokenSymbol(erc20Token)}</Text>
                      </Col>
                    </Row>
                  </Col>
                  <Col
                    span={10}
                    style={{ paddingRight: '30px', paddingTop: '5px' }}
                  >
                    <Row>
                      <Col
                        span={24}
                        style={{ lineHeight: '35px', marginTop: '5px' }}
                      >
                        <Text style={{ float: 'right' }} type="secondary">
                          {t('wallet_tokens_contract')}
                        </Text>
                      </Col>
                      <Col span={24} style={{ lineHeight: '35px' }}>
                        <Text style={{ float: 'right', marginTop: '10px' }}>
                          <AddressComponent address={address} copyable qrcode />
                        </Text>
                      </Col>
                    </Row>
                  </Col>
                  <Col span={4} style={{ textAlign: 'center' }}>
                    {!disalbeHide(address) && (
                      <Space>
                        <Button
                          size="small"
                          onClick={() => removeToken(address, chainId)}
                          icon={<StopOutlined />}
                        >
                          隐藏
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            setSelectedToken(erc20Token);
                            setOpenViewTokenModal(true);
                          }}
                          icon={<FileSearchOutlined />}
                        >
                          详情
                        </Button>
                        <Button
                          size="small"
                          onClick={() => setSelectedLockToken(erc20Token)}
                          icon={<LockOutlined />}
                        >
                          锁仓
                        </Button>
                      </Space>
                    )}
                  </Col>
                </Row>
              </>
            );
          })}
        </Card>
      )}
      {selectedToken && openTokenSendModal && (
        <TokenSendModal
          token={selectedToken}
          openSendModal={openTokenSendModal}
          setOpenSendModal={setOpenTokenSendModal}
        />
      )}
      <TokenAddModalAndTokenList
        openTokenAddModal={openTokenAddModal}
        setOpenTokenAddModal={setOpenTokenAddModal}
      />

      {selectedToken && openViewTokenModal && (
        <VIewTokenModal
          token={selectedToken}
          openViewTokenModal={openViewTokenModal}
          setOpenViewTokenModal={setOpenViewTokenModal}
        />
      )}
    </>
  );
};
