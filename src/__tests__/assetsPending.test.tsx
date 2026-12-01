import { renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import assetsReducer from '../renderer/state/assets/reducer';
import {
  assetsAddPendingAccountRecord,
  assetsClearPendingAccountRecords,
  assetsRemovePendingAccountRecord,
} from '../renderer/state/assets/actions';
import {
  PENDING_ACCOUNT_RECORD_TTL,
  usePendingAccountRecordIds,
} from '../renderer/state/assets/hooks';
import { PendingAccountRecordSnapshot } from '../renderer/state/assets/reducer';

let mockChainId = 6666665;
jest.mock('@web3-react/core', () => ({
  useWeb3React: () => ({ chainId: mockChainId }),
}));

const record = (
  id: number,
  unlockHeight: number,
): PendingAccountRecordSnapshot => ({
  id,
  addr: '0xabc',
  amount: '1.000000',
  lockDay: 1,
  startHeight: 1,
  unlockHeight,
});

const makeStore = () =>
  configureStore({
    reducer: { assets: assetsReducer },
  });

const addEntry = (
  store: ReturnType<typeof makeStore>,
  chainId: number,
  id: number,
  unlockHeight: number,
  timestamp: number,
) =>
  store.dispatch(
    assetsAddPendingAccountRecord({
      chainId,
      id,
      accountRecord: record(id, unlockHeight),
      action: 'addLockDays',
      timestamp,
    }),
  );

const renderPendingIds = (
  store: ReturnType<typeof makeStore>,
  records: PendingAccountRecordSnapshot[],
) =>
  renderHook(() => usePendingAccountRecordIds(records), {
    wrapper: ({ children }: any) => (
      <Provider store={store}>{children}</Provider>
    ),
  });

describe('assets reducer', () => {
  test('stores, overwrites and removes pending records per chain', () => {
    const store = makeStore();
    addEntry(store, 6666665, 1, 100, 1);
    addEntry(store, 6666665, 1, 200, 2);
    expect(store.getState().assets.accountRecords[6666665][1]).toMatchObject({
      action: 'addLockDays',
      timestamp: 2,
    });
    expect(
      store.getState().assets.accountRecords[6666665][1].accountRecord
        .unlockHeight,
    ).toBe(200);
    expect(
      typeof store.getState().assets.accountRecords[6666665][1].accountRecord
        .amount,
    ).toBe('string');
    addEntry(store, 6666666, 1, 100, 3);
    expect(
      Object.keys(store.getState().assets.accountRecords[6666665]),
    ).toHaveLength(1);
    store.dispatch(
      assetsRemovePendingAccountRecord({ chainId: 6666665, id: 1 }),
    );
    expect(store.getState().assets.accountRecords[6666665]).toBeUndefined();
    expect(store.getState().assets.accountRecords[6666666][1]).toBeTruthy();
    store.dispatch(assetsClearPendingAccountRecords({}));
    expect(store.getState().assets.accountRecords).toEqual({});
  });
});

describe('usePendingAccountRecordIds', () => {
  beforeEach(() => {
    mockChainId = 6666665;
  });

  test('keeps a record pending while its height and age are unchanged', () => {
    const store = makeStore();
    addEntry(store, mockChainId, 1, 100, Date.now());
    const { result } = renderPendingIds(store, [record(1, 100)]);
    expect(result.current).toEqual([1]);
  });

  test('drops the cache once the unlock height changes', async () => {
    const store = makeStore();
    addEntry(store, mockChainId, 1, 100, Date.now());
    const { result } = renderPendingIds(store, [record(1, 200)]);
    expect(result.current).toEqual([]);
    await waitFor(() =>
      expect(store.getState().assets.accountRecords[6666665]).toBeUndefined(),
    );
  });

  test('drops the cache once the five minute window expires', async () => {
    const store = makeStore();
    addEntry(store, mockChainId, 1, 100, Date.now() - 1000);
    const expired = Date.now() - PENDING_ACCOUNT_RECORD_TTL - 1;
    addEntry(store, mockChainId, 2, 100, expired);
    const { result } = renderPendingIds(store, [
      record(1, 100),
      record(2, 100),
    ]);
    expect(result.current).toEqual([1]);
    await waitFor(() =>
      expect(
        store.getState().assets.accountRecords[6666665][2],
      ).toBeUndefined(),
    );
  });

  test('isolates chains', () => {
    const store = makeStore();
    addEntry(store, 6666666, 1, 100, Date.now());
    const { result } = renderPendingIds(store, [record(1, 100)]);
    expect(result.current).toEqual([]);
    mockChainId = 6666666;
    const other = renderPendingIds(store, [record(1, 100)]);
    expect(other.result.current).toEqual([1]);
  });
});
