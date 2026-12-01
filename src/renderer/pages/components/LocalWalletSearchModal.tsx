import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Input,
  InputNumber,
  Modal,
  Progress,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import {
  CheckCircleFilled,
  CloseCircleFilled,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  useWalletsActiveWallet,
  useWalletsList,
  useWalletsSearch,
  useWalletsWalletNames,
} from '../../state/wallets/hooks';
import {
  CHILD_NODE_SEARCH_DEPTH,
  ChildNodeAddressMatch,
  ChildNodeAddressSearchResult,
  ChildNodeAddressWalletResult,
  DerivedChildWallets,
  matchChildNodeAddresses,
  RegisteredNodeAddressMatch,
  RegisteredNodes,
} from '../../hooks/searchChildNodeAddresses';
import { SupportChildWalletType } from '../../utils/GenerateChildWallet';
import useWalletMasternodeAddresses from '../../hooks/useWalletMasternodeAddresses';
import useWalletSupernodeAddresses from '../../hooks/useWalletSupernodeAddresses';
import useLoadChildNodeAddresses from '../../hooks/useLoadChildNodeAddresses';

const { Text } = Typography;

const RESULT_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns:
    '110px minmax(150px, 1.2fr) 50px minmax(140px, 1fr) minmax(140px, 1fr) minmax(140px, 1fr) minmax(140px, 1fr)',
  alignItems: 'center',
  columnGap: '10px',
  width: '100%',
};

const SIMPLE_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(140px, 1fr) minmax(220px, 2fr)',
  alignItems: 'center',
  columnGap: '12px',
  width: '100%',
};

const MATCH_PILL: CSSProperties = {
  display: 'inline-block',
  padding: '2px 8px',
  borderRadius: '6px',
  background: '#f6ffed',
  border: '1px solid #b7eb8f',
  color: '#389e0d',
  fontFamily: 'SFMono-Regular,Menlo,Monaco,Consolas,monospace',
  fontSize: '12px',
  fontWeight: 600,
};

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

const STAGE_LABELS: { [stage: string]: string } = {
  child: '正在派生子钱包地址',
  registered: '正在读取链上注册节点',
  matching: '正在匹配地址',
};

const MN_RULE_LABEL = "m/44'/60'/2'/1/N";
const SN_RULE_LABEL = "m/44'/60'/1'/1/N";

const MONO_FONT =
  'SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace';

export default function LocalWalletSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const wallets = useWalletsList();
  const walletNames = useWalletsWalletNames();
  const activeWallet = useWalletsActiveWallet();
  const searchCache = useWalletsSearch();
  const [input, setInput] = useState('');
  const [searchDepth, setSearchDepth] = useState<number>(
    CHILD_NODE_SEARCH_DEPTH,
  );
  const [appliedDepth, setAppliedDepth] = useState<number>(
    CHILD_NODE_SEARCH_DEPTH,
  );
  const [searchMasternode, setSearchMasternode] = useState(true);
  const [searchSupernode, setSearchSupernode] = useState(true);
  const [nodeSearchLoading, setNodeSearchLoading] = useState(false);
  const [nodeSearchStage, setNodeSearchStage] = useState<
    'child' | 'registered' | 'matching'
  >('child');
  const [nodeSearchProgress, setNodeSearchProgress] = useState({
    done: 0,
    total: 0,
  });
  const [nodeSearchResult, setNodeSearchResult] =
    useState<ChildNodeAddressSearchResult>();
  const [nodeSearchWalletResults, setNodeSearchWalletResults] = useState<
    ChildNodeAddressWalletResult[]
  >([]);
  const [nodeSearchExecuted, setNodeSearchExecuted] = useState(false);
  const keyword = input.trim();
  const normalized = keyword.toLowerCase();
  const validAddress = ADDRESS_PATTERN.test(keyword);
  const matches = useMemo(() => {
    if (!normalized) {
      return wallets;
    }
    if (!validAddress) {
      return [];
    }
    return wallets.filter(
      (wallet) => wallet.address.toLowerCase() === normalized,
    );
  }, [wallets, normalized, validAddress]);
  const walletAddresses = useMemo(
    () => wallets.map((wallet) => wallet.address),
    [wallets],
  );
  const masternodeAddresses = useWalletMasternodeAddresses(walletAddresses);
  const supernodeAddresses = useWalletSupernodeAddresses(walletAddresses);
  const loadChildNodeAddresses = useLoadChildNodeAddresses();
  const canSearchChild = !!keyword && validAddress && matches.length === 0;
  const cachedDepth = useMemo(() => {
    if (wallets.length === 0) {
      return 0;
    }
    return Math.min(
      ...wallets.map(
        (wallet) => searchCache.childWallets[wallet.address]?.depth ?? 0,
      ),
    );
  }, [wallets, searchCache]);
  const cacheReady = useMemo(() => {
    if (wallets.length === 0 || cachedDepth <= 0) {
      return false;
    }
    return wallets.every((wallet) => {
      const entry = searchCache.registeredNodes[wallet.address];
      return (
        (!searchMasternode || !!entry?.masternode) &&
        (!searchSupernode || !!entry?.supernode)
      );
    });
  }, [wallets, searchCache, cachedDepth, searchMasternode, searchSupernode]);
  const cachedDerived = useMemo(() => {
    if (!cacheReady) {
      return undefined;
    }
    const derived: DerivedChildWallets = {};
    wallets.forEach((wallet) => {
      const entry = searchCache.childWallets[wallet.address];
      derived[wallet.address] = {
        depth: cachedDepth,
        hasMnemonic: entry.hasMnemonic,
        sn: entry.sn.slice(0, cachedDepth),
        mn: entry.mn.slice(0, cachedDepth),
      };
    });
    return derived;
  }, [cacheReady, wallets, searchCache, cachedDepth]);
  const cachedRegistered = useMemo(() => {
    if (!cacheReady) {
      return undefined;
    }
    const registered: RegisteredNodes = {};
    wallets.forEach((wallet) => {
      const entry = searchCache.registeredNodes[wallet.address];
      registered[wallet.address] = {
        masternode: entry?.masternode
          ? {
              count: entry.masternode.count,
              addresses: entry.masternode.addresses,
            }
          : undefined,
        supernode: entry?.supernode
          ? {
              count: entry.supernode.count,
              addresses: entry.supernode.addresses,
            }
          : undefined,
      };
    });
    return registered;
  }, [cacheReady, wallets, searchCache]);
  const cacheRows = useMemo(() => {
    if (!cachedDerived || !cachedRegistered) {
      return [];
    }
    return matchChildNodeAddresses('', wallets, {
      depth: cachedDepth,
      derived: cachedDerived,
      registered: cachedRegistered,
    }).wallets;
  }, [cachedDerived, cachedRegistered, wallets, cachedDepth]);
  const fullView = cacheReady || nodeSearchLoading || nodeSearchExecuted;
  const hasHit =
    !!nodeSearchResult &&
    (nodeSearchResult.matches.length > 0 ||
      nodeSearchResult.registeredMatches.length > 0);
  const simpleRows =
    keyword && validAddress && matches.length > 0 ? matches : wallets;
  const matchedRows = hasHit
    ? nodeSearchWalletResults.filter(
        (item) => item.matches.length > 0 || item.registeredMatches.length > 0,
      )
    : nodeSearchWalletResults;
  const streamingRows =
    nodeSearchExecuted || nodeSearchLoading
      ? nodeSearchWalletResults
      : cacheRows;
  const fullRows = hasHit ? matchedRows : streamingRows;
  const mainMatchAddress =
    keyword && validAddress && matches.length === 1
      ? matches[0].address
      : undefined;
  const visibleRows = mainMatchAddress
    ? fullRows.filter((row) => row.wallet.address === mainMatchAddress)
    : fullRows;
  const displayRows = fullView ? visibleRows : [];
  useEffect(() => {
    if (open) {
      setInput('');
    }
  }, [open]);
  useEffect(() => {
    setNodeSearchResult(undefined);
    setNodeSearchWalletResults([]);
    setNodeSearchProgress({ done: 0, total: 0 });
    setNodeSearchExecuted(false);
  }, [keyword]);
  useEffect(() => {
    if (!cacheReady || !cachedDerived || !cachedRegistered) {
      return;
    }
    if (!nodeSearchLoading && !nodeSearchExecuted) {
      setAppliedDepth(cachedDepth);
      if (!canSearchChild) {
        return;
      }
      const result = matchChildNodeAddresses(keyword, wallets, {
        depth: cachedDepth,
        derived: cachedDerived,
        registered: cachedRegistered,
      });
      setNodeSearchResult(result);
      setNodeSearchWalletResults(result.wallets);
    }
  }, [
    cacheReady,
    cachedDerived,
    cachedRegistered,
    canSearchChild,
    keyword,
    wallets,
    cachedDepth,
    nodeSearchLoading,
    nodeSearchExecuted,
  ]);
  const upsertRow = useCallback((row: ChildNodeAddressWalletResult) => {
    setNodeSearchWalletResults((previous) => {
      const index = previous.findIndex(
        (item) => item.wallet.address === row.wallet.address,
      );
      if (index < 0) {
        return [...previous, row];
      }
      const next = [...previous];
      next[index] = row;
      return next;
    });
  }, []);
  const runNodeAddressSearch = async (force: boolean) => {
    setNodeSearchLoading(true);
    setNodeSearchExecuted(true);
    setNodeSearchResult(undefined);
    setNodeSearchProgress({ done: 0, total: wallets.length });
    setNodeSearchStage('child');
    // Refresh and first load behave the same: start from an empty list and
    // refill it as each main wallet finishes.
    setNodeSearchWalletResults([]);
    try {
      const derived = await loadChildNodeAddresses(
        wallets,
        searchDepth,
        force,
        (done, total) => setNodeSearchProgress({ done, total }),
        (wallet, entry) => {
          // Every load starts from scratch: registered columns stay empty
          // until the chain stage fills them again.
          upsertRow({
            wallet,
            hasMnemonic: entry.hasMnemonic,
            snCount: entry.sn.length,
            mnCount: entry.mn.length,
            registeredMnCount: undefined,
            registeredSnCount: undefined,
            matches: [],
            registeredMatches: [],
            errors: [],
          });
        },
      );
      setNodeSearchStage('registered');
      setNodeSearchProgress({ done: 0, total: wallets.length });
      const [masternodeData, supernodeData] = await Promise.all([
        searchMasternode
          ? masternodeAddresses.load(force, (done, total) =>
              setNodeSearchProgress({ done, total }),
            )
          : Promise.resolve(undefined),
        searchSupernode
          ? supernodeAddresses.load(force, (done, total) =>
              setNodeSearchProgress({ done, total }),
            )
          : Promise.resolve(undefined),
      ]);
      setNodeSearchStage('matching');
      const registered: RegisteredNodes = {};
      wallets.forEach((wallet) => {
        const masternode = masternodeData?.byCreator[wallet.address];
        const supernode = supernodeData?.byCreator[wallet.address];
        registered[wallet.address] = {
          masternode: masternode
            ? { count: masternode.count, addresses: masternode.addresses }
            : undefined,
          supernode: supernode
            ? { count: supernode.count, addresses: supernode.addresses }
            : undefined,
        };
      });
      const result = matchChildNodeAddresses(keyword, wallets, {
        depth: searchDepth,
        derived,
        registered,
      });
      setNodeSearchWalletResults(result.wallets);
      // Only a valid, non-main-wallet address produces a child search result.
      setNodeSearchResult(canSearchChild ? result : undefined);
      setAppliedDepth(searchDepth);
    } finally {
      setNodeSearchLoading(false);
    }
  };
  const renderDerivedCount = (
    hasMnemonic: boolean,
    matched: ChildNodeAddressMatch[],
  ) => {
    if (!hasMnemonic) {
      return <Text type="secondary">-</Text>;
    }
    if (matched.length > 0) {
      return <span style={MATCH_PILL}>{matched[0].path}</span>;
    }
    return <Text type="secondary">{`${matched.length}/${appliedDepth}`}</Text>;
  };
  const renderRegisteredCount = (
    count: number | undefined,
    matched: RegisteredNodeAddressMatch[],
  ) => {
    if (count === undefined) {
      return <Text type="secondary">-</Text>;
    }
    if (matched.length > 0) {
      return (
        <span
          data-testid="registered-hit"
          style={{ color: '#389e0d', fontWeight: 600 }}
        >
          <CheckCircleFilled style={{ color: '#52c41a', marginRight: '4px' }} />
          {`${matched.length}/${count}`}
        </span>
      );
    }
    return <Text type="secondary">{`${matched.length}/${count}`}</Text>;
  };
  const showConfig = cacheReady || canSearchChild;
  return (
    <Modal
      open={open}
      title="本地钱包检索"
      width={1200}
      footer={null}
      destroyOnClose
      onCancel={onClose}
    >
      <Divider />
      <Input
        allowClear
        value={input}
        prefix={<SearchOutlined />}
        disabled={nodeSearchLoading}
        placeholder="输入完整钱包地址进行检索"
        onChange={(event) => setInput(event.target.value)}
      />
      {keyword && !validAddress && (
        <Alert
          style={{ marginTop: '12px' }}
          type="error"
          showIcon
          message="请输入合法的钱包地址"
        />
      )}
      {keyword && validAddress && matches.length > 0 && (
        <Alert
          style={{ marginTop: '12px' }}
          type="success"
          showIcon
          message="本地钱包地址"
        />
      )}
      {nodeSearchResult && nodeSearchResult.matches.length > 0 && (
        <Alert
          style={{ marginTop: '12px' }}
          type="success"
          showIcon
          message="本地子钱包地址"
        />
      )}
      {nodeSearchResult &&
        nodeSearchResult.matches.length === 0 &&
        nodeSearchResult.registeredMatches.length > 0 && (
          <Alert
            style={{ marginTop: '12px' }}
            type="success"
            showIcon
            message={`是主钱包 ${
              walletNames?.[
                nodeSearchResult.registeredMatches[0].wallet.address
              ]?.name ?? nodeSearchResult.registeredMatches[0].wallet.name
            } 创建的节点地址（非子钱包派生规则生成）`}
          />
        )}
      {nodeSearchResult &&
        (nodeSearchExecuted || cacheReady) &&
        !nodeSearchLoading &&
        nodeSearchResult.matches.length === 0 &&
        nodeSearchResult.registeredMatches.length === 0 && (
          <Alert
            style={{ marginTop: '12px' }}
            type="warning"
            showIcon
            message="非本地钱包以及子钱包地址"
          />
        )}
      {canSearchChild && !cacheReady && (
        <Alert
          style={{ marginTop: '12px' }}
          type="warning"
          showIcon
          message="该地址不是本地钱包"
        />
      )}
      <Divider />
      {showConfig && (
        <div
          style={{
            marginTop: '12px',
            padding: '12px',
            background: '#fafafa',
            border: '1px solid #f0f0f0',
            borderRadius: '8px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <Space size={8} align="center" wrap>
              <Text strong>检索深度</Text>
              <InputNumber
                min={1}
                max={1000}
                step={50}
                value={searchDepth}
                disabled={nodeSearchLoading}
                style={{ width: '100px' }}
                onChange={(value) => setSearchDepth(Number(value) || 1)}
              />
              <Text type="secondary" style={{ fontSize: '12px' }}>
                基于主钱包助记词派生节点类型子钱包地址的检索数量
              </Text>
            </Space>
            {cacheReady && (
              <Button
                size="small"
                icon={<ReloadOutlined />}
                loading={nodeSearchLoading}
                onClick={() => runNodeAddressSearch(true)}
              >
                刷新
              </Button>
            )}
          </div>
          <div style={{ marginTop: '8px' }}>
            <Checkbox
              checked={searchMasternode}
              disabled={nodeSearchLoading}
              onChange={(event) => setSearchMasternode(event.target.checked)}
            >
              链上检索主节点地址
            </Checkbox>
            <Text
              type="secondary"
              style={{ fontSize: '12px', marginLeft: '8px' }}
            >
              通过智能合约获取该主钱包已注册的主节点地址
            </Text>
          </div>
          <div style={{ marginTop: '8px' }}>
            <Checkbox
              checked={searchSupernode}
              disabled={nodeSearchLoading}
              onChange={(event) => setSearchSupernode(event.target.checked)}
            >
              链上检索超级节点地址
            </Checkbox>
            <Text
              type="secondary"
              style={{ fontSize: '12px', marginLeft: '8px' }}
            >
              通过智能合约获取该主钱包已注册的超级节点地址
            </Text>
          </div>
        </div>
      )}
      {canSearchChild && !cacheReady && !hasHit && (
        <Button
          style={{ marginTop: '12px', width: '100%' }}
          type="primary"
          loading={nodeSearchLoading}
          onClick={() => runNodeAddressSearch(false)}
        >
          {nodeSearchLoading
            ? `检索中 ${nodeSearchProgress.done}/${nodeSearchProgress.total}`
            : '检索子钱包节点地址'}
        </Button>
      )}
      {nodeSearchLoading && (
        <div style={{ marginTop: '12px' }}>
          <Text type="secondary">
            {STAGE_LABELS[nodeSearchStage]} {nodeSearchProgress.done}/
            {nodeSearchProgress.total}
          </Text>
          <Progress
            size="small"
            status="active"
            percent={
              nodeSearchProgress.total > 0
                ? Math.round(
                    (nodeSearchProgress.done / nodeSearchProgress.total) * 100,
                  )
                : 0
            }
          />
        </div>
      )}
      <div
        style={{
          marginTop: '16px',
          border: '1px solid #f0f0f0',
          borderRadius: '8px',
          overflow: 'hidden',
        }}
      >
        {fullView ? (
          <>
            <div
              style={{
                ...RESULT_GRID,
                padding: '10px 14px',
                background: '#fafafa',
              }}
            >
              <Text strong>钱包名称</Text>
              <Text strong>主钱包</Text>
              <Text strong style={{ textAlign: 'center' }}>
                助记词
              </Text>
              <div>
                <Text strong>子钱包主节点</Text>
                <br />
                <Text type="secondary" style={{ fontSize: '12px' }}>
                  {MN_RULE_LABEL}
                </Text>
              </div>
              <div>
                <Text strong>子钱包超级节点</Text>
                <br />
                <Text type="secondary" style={{ fontSize: '12px' }}>
                  {SN_RULE_LABEL}
                </Text>
              </div>
              <Text strong>已注册主节点</Text>
              <Text strong>已注册超级节点</Text>
            </div>
            {displayRows.length === 0 && (
              <div style={{ padding: '20px', textAlign: 'center' }}>
                <Text type="secondary">正在加载…</Text>
              </div>
            )}
            {displayRows.map((item, index) => {
              const name =
                walletNames?.[item.wallet.address]?.name ?? item.wallet.name;
              const shortAddress = `${item.wallet.address.substring(
                0,
                10,
              )}...${item.wallet.address.substring(
                item.wallet.address.length - 6,
              )}`;
              const mnMatches = item.matches.filter(
                (match) => match.type === SupportChildWalletType.MN,
              );
              const snMatches = item.matches.filter(
                (match) => match.type === SupportChildWalletType.SN,
              );
              const registeredMnMatches = item.registeredMatches.filter(
                (match) => match.type === SupportChildWalletType.MN,
              );
              const registeredSnMatches = item.registeredMatches.filter(
                (match) => match.type === SupportChildWalletType.SN,
              );
              return (
                <div
                  key={item.wallet.address}
                  style={{
                    ...RESULT_GRID,
                    padding: '12px 14px',
                    borderTop: '1px solid #f5f5f5',
                    background:
                      index % 2 === 1 && displayRows.length > 1
                        ? '#fcfcfc'
                        : '#fff',
                  }}
                >
                  <Text strong ellipsis>
                    {name}
                  </Text>
                  <Tooltip title={item.wallet.address}>
                    <Text
                      type="secondary"
                      ellipsis
                      style={{ fontFamily: MONO_FONT }}
                    >
                      {shortAddress}
                    </Text>
                  </Tooltip>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    {item.hasMnemonic ? (
                      <span data-testid="mnemonic-ok">
                        <CheckCircleFilled style={{ color: '#52c41a' }} />
                      </span>
                    ) : (
                      <span data-testid="mnemonic-missing">
                        <CloseCircleFilled style={{ color: '#ff4d4f' }} />
                      </span>
                    )}
                  </div>
                  <div>{renderDerivedCount(item.hasMnemonic, mnMatches)}</div>
                  <div>{renderDerivedCount(item.hasMnemonic, snMatches)}</div>
                  <div>
                    {renderRegisteredCount(
                      item.registeredMnCount,
                      registeredMnMatches,
                    )}
                  </div>
                  <div>
                    {renderRegisteredCount(
                      item.registeredSnCount,
                      registeredSnMatches,
                    )}
                  </div>
                  {item.errors.length > 0 && (
                    <Text
                      type="warning"
                      style={{ gridColumn: '1 / -1', fontSize: '12px' }}
                    >
                      检索失败：{item.errors[0]}
                    </Text>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          <>
            <div
              style={{
                ...SIMPLE_GRID,
                padding: '10px 14px',
                background: '#fafafa',
              }}
            >
              <Text strong>钱包名称</Text>
              <Text strong>主钱包</Text>
            </div>
            {simpleRows.length === 0 && (
              <div style={{ padding: '20px', textAlign: 'center' }}>
                <Text type="secondary">暂无本地钱包</Text>
              </div>
            )}
            {simpleRows.map((wallet, index) => {
              const name = walletNames?.[wallet.address]?.name ?? wallet.name;
              const active = activeWallet?.address === wallet.address;
              return (
                <div
                  key={wallet.address}
                  style={{
                    ...SIMPLE_GRID,
                    padding: '12px 14px',
                    borderTop: '1px solid #f5f5f5',
                    background: index % 2 === 1 ? '#fcfcfc' : '#fff',
                  }}
                >
                  <Space size={8}>
                    <Text strong>{name}</Text>
                    {active && (
                      <Text type="secondary" style={{ fontSize: '12px' }}>
                        当前
                      </Text>
                    )}
                  </Space>
                  <Text
                    type="secondary"
                    copyable
                    style={{ fontFamily: MONO_FONT }}
                  >
                    {wallet.address}
                  </Text>
                </div>
              );
            })}
          </>
        )}
      </div>
    </Modal>
  );
}
