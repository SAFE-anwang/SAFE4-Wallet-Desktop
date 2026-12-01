import reducer from '../renderer/state/wallets/reducer';
import {
  walletsSearchClear,
  walletsSearchUpdateChildWallets,
  walletsSearchUpdateRegisteredNodes,
} from '../renderer/state/wallets/action';

const initial = reducer(undefined, { type: '@@INIT' });

test('stores derived child wallet cache per main wallet', () => {
  const state = reducer(
    initial,
    walletsSearchUpdateChildWallets({
      walletAddress: '0xaaa',
      depth: 200,
      hasMnemonic: true,
      sn: [{ address: '0xsn', path: "m/44'/60'/1'/1/0" }],
      mn: [],
      updatedAt: 1,
    }),
  );
  expect(state.search.childWallets['0xaaa']).toMatchObject({
    depth: 200,
    hasMnemonic: true,
  });
  expect(state.search.childWallets['0xaaa'].sn).toHaveLength(1);
});

test('stores registered node cache per wallet and type', () => {
  let state = reducer(
    initial,
    walletsSearchUpdateRegisteredNodes({
      walletAddress: '0xaaa',
      type: 'masternode',
      count: 2,
      addresses: ['0xmn1', '0xmn2'],
      updatedAt: 1,
    }),
  );
  state = reducer(
    state,
    walletsSearchUpdateRegisteredNodes({
      walletAddress: '0xaaa',
      type: 'supernode',
      count: 1,
      addresses: ['0xsn1'],
      updatedAt: 2,
    }),
  );
  expect(state.search.registeredNodes['0xaaa'].masternode?.count).toBe(2);
  expect(state.search.registeredNodes['0xaaa'].supernode?.addresses).toEqual([
    '0xsn1',
  ]);
});

test('clears all search caches', () => {
  let state = reducer(
    initial,
    walletsSearchUpdateChildWallets({
      walletAddress: '0xaaa',
      depth: 10,
      hasMnemonic: true,
      sn: [],
      mn: [],
      updatedAt: 1,
    }),
  );
  state = reducer(state, walletsSearchClear());
  expect(state.search).toEqual({ childWallets: {}, registeredNodes: {} });
});
