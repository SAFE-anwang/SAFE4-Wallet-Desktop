import {
  CHILD_NODE_SEARCH_DEPTH,
  DerivedChildWallets,
  matchChildNodeAddresses,
  RegisteredNodes,
} from '../renderer/hooks/searchChildNodeAddresses';
import { SupportChildWalletType } from '../renderer/utils/GenerateChildWallet';

const wallets = [
  { publicKey: 'pk1', address: '0xmain1', name: 'Wallet 1' },
  { publicKey: 'pk2', address: '0xmain2', name: 'Wallet 2' },
];

const derived = (
  overrides: {
    [walletAddress: string]: {
      hasMnemonic?: boolean;
      sn?: { address: string; path: string }[];
      mn?: { address: string; path: string }[];
    };
  } = {},
): DerivedChildWallets => ({
  [wallets[0].address]: {
    depth: CHILD_NODE_SEARCH_DEPTH,
    hasMnemonic: overrides[wallets[0].address]?.hasMnemonic ?? true,
    sn: overrides[wallets[0].address]?.sn ?? [],
    mn: overrides[wallets[0].address]?.mn ?? [],
  },
  [wallets[1].address]: {
    depth: CHILD_NODE_SEARCH_DEPTH,
    hasMnemonic: overrides[wallets[1].address]?.hasMnemonic ?? false,
    sn: overrides[wallets[1].address]?.sn ?? [],
    mn: overrides[wallets[1].address]?.mn ?? [],
  },
});

const noRegistered: RegisteredNodes = {};

test('matches a derived child address', () => {
  const result = matchChildNodeAddresses('0xCHILD', wallets, {
    depth: CHILD_NODE_SEARCH_DEPTH,
    derived: derived({
      [wallets[0].address]: {
        mn: [{ address: '0xchild', path: "m/44'/60'/2'/1/7" }],
      },
    }),
    registered: noRegistered,
  });
  expect(result.matches).toHaveLength(1);
  expect(result.matches[0]).toMatchObject({
    wallet: wallets[0],
    type: SupportChildWalletType.MN,
    path: "m/44'/60'/2'/1/7",
  });
  expect(result.wallets[0].mnCount).toBe(1);
});

test('counts derived addresses against the configured depth', () => {
  const result = matchChildNodeAddresses('0xmissing', wallets, {
    depth: 200,
    derived: derived({
      [wallets[0].address]: {
        sn: Array.from({ length: 200 }, (_, index) => ({
          address: `0xsn${index}`,
          path: `m/44'/60'/1'/1/${index}`,
        })),
      },
    }),
    registered: noRegistered,
  });
  expect(result.matches).toEqual([]);
  expect(result.wallets[0].snCount).toBe(200);
  expect(result.wallets[1].hasMnemonic).toBe(false);
  expect(result.skipped).toEqual([wallets[1].address]);
});

test('matches registered node addresses without derivation rules', () => {
  const result = matchChildNodeAddresses('0xregistered', wallets, {
    depth: 200,
    derived: derived(),
    registered: {
      [wallets[0].address]: {
        masternode: { count: 1, addresses: ['0xregistered'] },
      },
    },
  });
  expect(result.matches).toEqual([]);
  expect(result.registeredMatches).toHaveLength(1);
  expect(result.wallets[0].registeredMnCount).toBe(1);
  expect(result.wallets[0].registeredSnCount).toBeUndefined();
});

test('marks a derived match that is also registered on chain', () => {
  const result = matchChildNodeAddresses('0xchild', wallets, {
    depth: 200,
    derived: derived({
      [wallets[0].address]: {
        sn: [{ address: '0xchild', path: "m/44'/60'/1'/1/1" }],
      },
    }),
    registered: {
      [wallets[0].address]: {
        supernode: { count: 1, addresses: ['0xchild'] },
      },
    },
  });
  const match = result.matches.find(
    (item) => item.type === SupportChildWalletType.SN,
  );
  expect(match?.alsoRegistered).toBe(true);
  expect(result.registeredMatches).toHaveLength(1);
});

test('shows registered counts even when nothing matches', () => {
  const result = matchChildNodeAddresses('0xmissing', wallets, {
    depth: 200,
    derived: derived(),
    registered: {
      [wallets[0].address]: {
        masternode: { count: 50, addresses: [] },
        supernode: { count: 0, addresses: [] },
      },
    },
  });
  expect(result.wallets[0].registeredMnCount).toBe(50);
  expect(result.wallets[0].registeredSnCount).toBe(0);
});
