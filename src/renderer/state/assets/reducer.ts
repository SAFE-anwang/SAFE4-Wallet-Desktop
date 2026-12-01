import { createReducer } from '@reduxjs/toolkit';
import { AccountRecord } from '../../structs/AccountManager';
import {
  assetsAddPendingAccountRecord,
  assetsClearPendingAccountRecords,
  assetsRemovePendingAccountRecord,
  PendingAccountRecordAction,
} from './actions';

// Redux state must stay serializable: keep a plain snapshot instead of the
// AccountRecord instance, whose amount is a CurrencyAmount class.
export interface PendingAccountRecordSnapshot {
  id: number;
  addr: string;
  amount: string;
  lockDay: number;
  startHeight: number;
  unlockHeight: number;
  contractAddress?: string;
}

export function toPendingAccountRecordSnapshot(
  record: AccountRecord,
): PendingAccountRecordSnapshot {
  return {
    id: record.id,
    addr: record.addr,
    amount: record.amount ? record.amount.toFixed(6) : '0',
    lockDay: record.lockDay,
    startHeight: record.startHeight,
    unlockHeight: record.unlockHeight,
    contractAddress: record.contractAddress,
  };
}


export interface PendingAccountRecord {
  accountRecord: PendingAccountRecordSnapshot;
  action: PendingAccountRecordAction;
  timestamp: number;
}

export interface AssetsState {
  accountRecords: {
    [chainId: number]: {
      [id: number]: PendingAccountRecord;
    };
  };
}

const initialState: AssetsState = {
  accountRecords: {},
};

const assetsReducer = createReducer(initialState, (builder) => {
  builder
    .addCase(assetsAddPendingAccountRecord, (state, { payload }) => {
      const { chainId, id, accountRecord, action, timestamp } = payload;
      state.accountRecords[chainId] = state.accountRecords[chainId] ?? {};
      state.accountRecords[chainId][id] = { accountRecord, action, timestamp };
    })
    .addCase(assetsRemovePendingAccountRecord, (state, { payload }) => {
      const { chainId, id } = payload;
      const records = state.accountRecords[chainId];
      if (!records) return;
      delete records[id];
      if (Object.keys(records).length === 0) {
        delete state.accountRecords[chainId];
      }
    })
    .addCase(assetsClearPendingAccountRecords, (state, { payload }) => {
      if (payload.chainId === undefined) {
        state.accountRecords = {};
        return;
      }
      delete state.accountRecords[payload.chainId];
    });
});

export default assetsReducer;
