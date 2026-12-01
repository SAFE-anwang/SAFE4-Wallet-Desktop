import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LocalWalletSearchModal from '../renderer/pages/components/LocalWalletSearchModal';

const wallets = [
  {
    publicKey: 'pk1',
    address: '0x00000000000000000000000000000000000000aa',
    name: 'Wallet A',
  },
  {
    publicKey: 'pk2',
    address: '0x00000000000000000000000000000000000000bb',
    name: 'Wallet B',
  },
];
const mockNames: any = {
  '0x00000000000000000000000000000000000000aa': {
    name: 'Main Wallet',
    active: true,
  },
};
const mockMatch = jest.fn();
const mockLoadChild = jest.fn();
const mockMnLoad = jest.fn();
const mockSnLoad = jest.fn();
let mockWalletsSearch: any = { childWallets: {}, registeredNodes: {} };

jest.mock('../renderer/state/wallets/hooks', () => ({
  useWalletsList: () => wallets,
  useWalletsWalletNames: () => mockNames,
  useWalletsActiveWallet: () => ({ address: wallets[0].address }),
  useWalletsSearch: () => mockWalletsSearch,
}));
jest.mock('../renderer/hooks/useLoadChildNodeAddresses', () => ({
  __esModule: true,
  default: () => mockLoadChild,
}));
jest.mock('../renderer/hooks/useWalletMasternodeAddresses', () => ({
  __esModule: true,
  default: () => ({ load: mockMnLoad }),
}));
jest.mock('../renderer/hooks/useWalletSupernodeAddresses', () => ({
  __esModule: true,
  default: () => ({ load: mockSnLoad }),
}));
jest.mock('../renderer/hooks/searchChildNodeAddresses', () => ({
  __esModule: true,
  CHILD_NODE_SEARCH_DEPTH: 200,
  matchChildNodeAddresses: (...args: any[]) => mockMatch(...args),
}));
jest.mock('@ant-design/icons', () => ({
  SearchOutlined: () => null,
  CheckCircleFilled: () => null,
  CloseCircleFilled: () => null,
  ReloadOutlined: () => null,
}));
jest.mock('antd', () => {
  function Box({ children }: any) {
    return <div>{children}</div>;
  }
  return {
    Modal: ({ open, children }: any) =>
      open ? <div data-testid="modal">{children}</div> : null,
    Input: ({ value, onChange, placeholder }: any) => (
      <input
        data-testid="address-input"
        value={value}
        placeholder={placeholder}
        onChange={onChange}
      />
    ),
    InputNumber: ({ value, onChange }: any) => (
      <input
        data-testid="search-depth"
        value={value ?? ''}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    ),
    Checkbox: ({ checked, onChange, children }: any) => (
      <button
        type="button"
        data-testid={`checkbox-${children}`}
        data-checked={String(checked)}
        onClick={() => onChange({ target: { checked: !checked } })}
      >
        {children}
      </button>
    ),
    Alert: ({ type, message }: any) => (
      <div data-testid="alert" data-type={type}>
        {message}
      </div>
    ),
    Space: Box,
    Divider: Box,
    Tooltip: Box,
    Typography: { Text: Box },
    Progress: ({ percent }: any) => (
      <div data-testid="progress" data-percent={String(percent)} />
    ),
    Button: ({ children, onClick, disabled, loading }: any) => (
      <button type="button" disabled={disabled || loading} onClick={onClick}>
        {children}
      </button>
    ),
  };
});

const row = (wallet: any, extra: any = {}) => ({
  wallet,
  hasMnemonic: true,
  snCount: 200,
  mnCount: 200,
  registeredMnCount: 0,
  registeredSnCount: 0,
  matches: [],
  registeredMatches: [],
  errors: [],
  ...extra,
});

const emptyResult = (rows: any[] = []) => ({
  matches: [],
  registeredMatches: [],
  wallets: rows,
  skipped: [],
  errors: [],
});

const fullCache = () => ({
  childWallets: {
    [wallets[0].address]: {
      depth: 200,
      hasMnemonic: true,
      sn: [],
      mn: [],
    },
    [wallets[1].address]: {
      depth: 200,
      hasMnemonic: false,
      sn: [],
      mn: [],
    },
  },
  registeredNodes: {
    [wallets[0].address]: {
      masternode: { count: 0, addresses: [] },
      supernode: { count: 0, addresses: [] },
    },
    [wallets[1].address]: {
      masternode: { count: 0, addresses: [] },
      supernode: { count: 0, addresses: [] },
    },
  },
});

beforeEach(() => {
  mockMatch.mockReset();
  mockLoadChild.mockReset().mockResolvedValue({
    [wallets[0].address]: {
      depth: 200,
      hasMnemonic: true,
      sn: [],
      mn: [],
    },
    [wallets[1].address]: {
      depth: 200,
      hasMnemonic: false,
      sn: [],
      mn: [],
    },
  });
  mockMnLoad.mockReset().mockResolvedValue({ byCreator: {}, all: [] });
  mockSnLoad.mockReset().mockResolvedValue({ byCreator: {}, all: [] });
  mockWalletsSearch = { childWallets: {}, registeredNodes: {} };
});

const renderModal = () =>
  render(<LocalWalletSearchModal open onClose={jest.fn()} />);

const typeAddress = (value: string) =>
  fireEvent.change(screen.getByTestId('address-input'), { target: { value } });

test('shows only the two-column main wallet list when there is no cache', () => {
  renderModal();
  expect(screen.getByText('钱包名称')).toBeTruthy();
  expect(screen.getByText('主钱包')).toBeTruthy();
  expect(screen.queryByText('助记词')).toBeNull();
  expect(screen.getByText('Main Wallet')).toBeTruthy();
  expect(screen.getByText('Wallet B')).toBeTruthy();
  expect(screen.queryByText('检索深度')).toBeNull();
});

test('shows a local wallet result and only the matched row', () => {
  renderModal();
  typeAddress('0x00000000000000000000000000000000000000AA');
  expect(screen.getByTestId('alert').getAttribute('data-type')).toBe('success');
  expect(screen.getByTestId('alert').textContent).toBe('本地钱包地址');
  expect(screen.getByText('Main Wallet')).toBeTruthy();
  expect(screen.queryByText('Wallet B')).toBeNull();
  expect(screen.queryByText('检索深度')).toBeNull();
});

test('rejects a malformed address', () => {
  renderModal();
  typeAddress('0x1234');
  expect(screen.getByTestId('alert').getAttribute('data-type')).toBe('error');
  expect(screen.getByTestId('alert').textContent).toBe('请输入合法的钱包地址');
});

test('offers the search configuration when there is no match and no cache', () => {
  renderModal();
  typeAddress('0x00000000000000000000000000000000000000cc');
  expect(screen.getByText('检索深度')).toBeTruthy();
  expect(screen.getByText('检索子钱包节点地址')).toBeTruthy();
  expect(screen.queryByText('助记词')).toBeNull();
});

test('switches to the full table and streams rows while searching', async () => {
  mockLoadChild.mockImplementation(
    async (
      _wallets: any,
      _depth: any,
      _force: any,
      onProgress: any,
      onWallet: any,
    ) => {
      onProgress?.(1, 2);
      onWallet?.(wallets[0], {
        depth: 200,
        hasMnemonic: true,
        sn: [],
        mn: [],
      });
      return {
        [wallets[0].address]: {
          depth: 200,
          hasMnemonic: true,
          sn: [],
          mn: [],
        },
        [wallets[1].address]: {
          depth: 200,
          hasMnemonic: false,
          sn: [],
          mn: [],
        },
      };
    },
  );
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  renderModal();
  typeAddress('0x00000000000000000000000000000000000000dd');
  fireEvent.click(screen.getByText('检索子钱包节点地址'));
  await waitFor(() => expect(screen.getByText('助记词')).toBeTruthy());
  expect(screen.getByText('已注册主节点')).toBeTruthy();
  expect(screen.getByText('已注册超级节点')).toBeTruthy();
  expect(mockLoadChild).toHaveBeenCalledWith(
    wallets,
    200,
    false,
    expect.any(Function),
    expect.any(Function),
  );
  await waitFor(() =>
    expect(screen.getByText('非本地钱包以及子钱包地址')).toBeTruthy(),
  );
});

test('shows the full table immediately from cache and matches on input', async () => {
  mockWalletsSearch = fullCache();
  const hit = {
    wallet: wallets[0],
    type: 1,
    path: "m/44'/60'/1'/1/7",
    address: '0x00000000000000000000000000000000000000ff',
  };
  mockMatch.mockReturnValue({
    matches: [hit],
    registeredMatches: [],
    wallets: [row(wallets[0], { matches: [hit] }), row(wallets[1])],
    skipped: [],
    errors: [],
  });
  renderModal();
  expect(screen.getByText('助记词')).toBeTruthy();
  expect(screen.getByText('刷新')).toBeTruthy();
  typeAddress(hit.address);
  await waitFor(() => expect(screen.getByText('本地子钱包地址')).toBeTruthy());
  expect(mockLoadChild).not.toHaveBeenCalled();
  expect(mockMatch).toHaveBeenCalledWith(
    hit.address,
    wallets,
    expect.objectContaining({ depth: 200 }),
  );
});

test('refreshes the cache with force from the refresh button', async () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  renderModal();
  fireEvent.click(screen.getByText('刷新'));
  await waitFor(() =>
    expect(mockLoadChild).toHaveBeenLastCalledWith(
      wallets,
      200,
      true,
      expect.any(Function),
      expect.any(Function),
    ),
  );
  expect(mockMnLoad).toHaveBeenCalledWith(true, expect.any(Function));
  expect(mockSnLoad).toHaveBeenCalledWith(true, expect.any(Function));
});

test('shows a green 1/N registered hit', async () => {
  mockWalletsSearch = fullCache();
  const registeredMatch = {
    wallet: wallets[0],
    type: 2,
    address: '0x00000000000000000000000000000000000000ff',
  };
  mockMatch.mockReturnValue({
    matches: [],
    registeredMatches: [registeredMatch],
    wallets: [
      row(wallets[0], {
        registeredMnCount: 50,
        registeredMatches: [registeredMatch],
      }),
      row(wallets[1]),
    ],
    skipped: [],
    errors: [],
  });
  renderModal();
  typeAddress(registeredMatch.address);
  await waitFor(() =>
    expect(screen.getByTestId('registered-hit')).toBeTruthy(),
  );
  expect(screen.getByTestId('registered-hit').textContent).toBe('1/50');
  expect(screen.queryByText(/仅私钥钱包无法派生/)).toBeNull();
});

test('shows stage progress while deriving child wallets', async () => {
  let resolveDerived: (value: any) => void = () => {};
  mockLoadChild.mockImplementation(
    (_wallets: any, _depth: any, _force: any, onProgress: any) => {
      onProgress?.(1, 2);
      return new Promise((resolve) => {
        resolveDerived = resolve;
      });
    },
  );
  mockMatch.mockReturnValue(emptyResult([row(wallets[0])]));
  renderModal();
  typeAddress('0x00000000000000000000000000000000000000dd');
  fireEvent.click(screen.getByText('检索子钱包节点地址'));
  await waitFor(() =>
    expect(screen.getByText(/正在派生子钱包地址/)).toBeTruthy(),
  );
  expect(screen.getByTestId('progress')).toBeTruthy();
  resolveDerived({
    [wallets[0].address]: { depth: 200, hasMnemonic: true, sn: [], mn: [] },
    [wallets[1].address]: { depth: 200, hasMnemonic: false, sn: [], mn: [] },
  });
  await waitFor(() =>
    expect(screen.getByText('非本地钱包以及子钱包地址')).toBeTruthy(),
  );
});

test('clears the list when refreshing and refills it like a first load', async () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  let resolveChild: (value: any) => void = () => {};
  mockLoadChild.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveChild = resolve;
      }),
  );
  renderModal();
  expect(screen.getByText('Main Wallet')).toBeTruthy();
  fireEvent.click(screen.getByText('刷新'));
  await waitFor(() => expect(screen.getByText('正在加载…')).toBeTruthy());
  expect(screen.queryByText('Main Wallet')).toBeNull();
  resolveChild({
    [wallets[0].address]: { depth: 200, hasMnemonic: true, sn: [], mn: [] },
    [wallets[1].address]: { depth: 200, hasMnemonic: false, sn: [], mn: [] },
  });
  await waitFor(() => expect(screen.getByText('Main Wallet')).toBeTruthy());
});

test('shows a dash in the child columns for wallets without mnemonic', () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue({
    matches: [],
    registeredMatches: [],
    wallets: [
      row(wallets[0]),
      row(wallets[1], {
        hasMnemonic: false,
        snCount: 0,
        mnCount: 0,
      }),
    ],
    skipped: [wallets[1].address],
    errors: [],
  });
  renderModal();
  expect(screen.getAllByText('-')).toHaveLength(2);
  expect(screen.getAllByText('0/200')).toHaveLength(2);
});

test('shows the matched child path and 0/N for the other columns', async () => {
  mockWalletsSearch = fullCache();
  const hit = {
    wallet: wallets[0],
    type: 1,
    path: "m/44'/60'/1'/1/7",
    address: '0x00000000000000000000000000000000000000ff',
  };
  mockMatch.mockReturnValue({
    matches: [hit],
    registeredMatches: [],
    wallets: [
      row(wallets[0], {
        registeredMnCount: 50,
        registeredSnCount: 40,
        matches: [hit],
      }),
      row(wallets[1], {
        hasMnemonic: false,
        snCount: 0,
        mnCount: 0,
      }),
    ],
    skipped: [],
    errors: [],
  });
  renderModal();
  typeAddress(hit.address);
  await waitFor(() => expect(screen.getByText('本地子钱包地址')).toBeTruthy());
  expect(screen.getByText("m/44'/60'/1'/1/7")).toBeTruthy();
  expect(screen.getByText('0/200')).toBeTruthy();
  expect(screen.getByText('0/50')).toBeTruthy();
  expect(screen.getByText('0/40')).toBeTruthy();
  expect(screen.queryAllByText('-')).toHaveLength(0);
});

test('shows the registered 1/N hit and 0/N for the other columns', async () => {
  mockWalletsSearch = fullCache();
  const registeredMatch = {
    wallet: wallets[0],
    type: 2,
    address: '0x00000000000000000000000000000000000000ff',
  };
  mockMatch.mockReturnValue({
    matches: [],
    registeredMatches: [registeredMatch],
    wallets: [
      row(wallets[0], {
        registeredMnCount: 50,
        registeredSnCount: 40,
        registeredMatches: [registeredMatch],
      }),
    ],
    skipped: [],
    errors: [],
  });
  renderModal();
  typeAddress(registeredMatch.address);
  await waitFor(() =>
    expect(screen.getByTestId('registered-hit')).toBeTruthy(),
  );
  expect(screen.getByTestId('registered-hit').textContent).toBe('1/50');
  expect(screen.getAllByText('0/200')).toHaveLength(2);
  expect(screen.getByText('0/40')).toBeTruthy();
  expect(screen.queryAllByText('-')).toHaveLength(0);
});

test('shows the no-match message for cached searches without clicking', async () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  renderModal();
  typeAddress('0x00000000000000000000000000000000000000cc');
  await waitFor(() =>
    expect(screen.getByText('非本地钱包以及子钱包地址')).toBeTruthy(),
  );
  expect(screen.queryByText('检索子钱包节点地址')).toBeNull();
});

test('clears the previous result while refreshing and re-matches after loading', async () => {
  mockWalletsSearch = fullCache();
  const hit = {
    wallet: wallets[0],
    type: 1,
    path: "m/44'/60'/1'/1/7",
    address: '0x00000000000000000000000000000000000000ff',
  };
  mockMatch.mockReturnValue({
    matches: [hit],
    registeredMatches: [],
    wallets: [row(wallets[0], { matches: [hit] })],
    skipped: [],
    errors: [],
  });
  let resolveChild: (value: any) => void = () => {};
  renderModal();
  typeAddress(hit.address);
  await waitFor(() => expect(screen.getByText('本地子钱包地址')).toBeTruthy());
  mockLoadChild.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveChild = resolve;
      }),
  );
  fireEvent.click(screen.getByText('刷新'));
  await waitFor(() => expect(screen.queryByText('本地子钱包地址')).toBeNull());
  expect(screen.queryByText('Main Wallet')).toBeNull();
  resolveChild({
    [wallets[0].address]: { depth: 200, hasMnemonic: true, sn: [], mn: [] },
    [wallets[1].address]: { depth: 200, hasMnemonic: false, sn: [], mn: [] },
  });
  await waitFor(() => expect(screen.getByText('本地子钱包地址')).toBeTruthy());
});

test('does not show a result after refreshing with an invalid address', async () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  renderModal();
  typeAddress('0x1234');
  fireEvent.click(screen.getByText('刷新'));
  await waitFor(() =>
    expect(mockLoadChild).toHaveBeenCalledWith(
      wallets,
      200,
      true,
      expect.any(Function),
      expect.any(Function),
    ),
  );
  await waitFor(() => expect(screen.queryByText('本地子钱包地址')).toBeNull());
  expect(screen.queryByText('非本地钱包以及子钱包地址')).toBeNull();
});

test('does not keep registered counts on rows while refreshing', async () => {
  mockWalletsSearch = fullCache();
  mockWalletsSearch.registeredNodes[wallets[0].address].masternode.count = 50;
  mockMatch.mockReturnValue(
    emptyResult([row(wallets[0], { registeredMnCount: 50 }), row(wallets[1])]),
  );
  let resolveChild: (value: any) => void = () => {};
  mockLoadChild.mockImplementation(
    (
      _wallets: any,
      _depth: any,
      _force: any,
      _progress: any,
      onWallet: any,
    ) => {
      onWallet(wallets[0], {
        depth: 200,
        hasMnemonic: true,
        sn: [],
        mn: [],
      });
      return new Promise((resolve) => {
        resolveChild = resolve;
      });
    },
  );
  renderModal();
  expect(screen.getByText('0/50')).toBeTruthy();
  fireEvent.click(screen.getByText('刷新'));
  await waitFor(() => expect(screen.queryByText('0/50')).toBeNull());
  expect(screen.getAllByText('0/200')).toHaveLength(2);
  resolveChild({
    [wallets[0].address]: { depth: 200, hasMnemonic: true, sn: [], mn: [] },
    [wallets[1].address]: { depth: 200, hasMnemonic: false, sn: [], mn: [] },
  });
});

test('shows only the matched main wallet row when a cache exists', () => {
  mockWalletsSearch = fullCache();
  mockMatch.mockReturnValue(emptyResult([row(wallets[0]), row(wallets[1])]));
  renderModal();
  expect(screen.getByText('Wallet B')).toBeTruthy();
  typeAddress('0x00000000000000000000000000000000000000AA');
  expect(screen.getByText('本地钱包地址')).toBeTruthy();
  expect(screen.getByText('Main Wallet')).toBeTruthy();
  expect(screen.queryByText('Wallet B')).toBeNull();
  expect(screen.getByText('助记词')).toBeTruthy();
});
