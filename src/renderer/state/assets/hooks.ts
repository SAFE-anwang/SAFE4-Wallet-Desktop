import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useWeb3React } from '@web3-react/core';
import { AppDispatch, AppState } from '..';
import { AccountRecord } from '../../structs/AccountManager';
import { assetsRemovePendingAccountRecord } from './actions';
import { PendingAccountRecord } from './reducer';

// A pending add-lock-days entry is a safety net: the lock height usually moves
// once the transaction is mined, otherwise the entry expires after 30 minutes.
export const PENDING_ACCOUNT_RECORD_TTL = 30 * 60 * 1000;

export function usePendingAccountRecords():
  | {
      [id: number]: PendingAccountRecord;
    }
  | undefined {
  const { chainId } = useWeb3React();
  return useSelector((state: AppState) =>
    chainId ? state.assets.accountRecords[chainId] : undefined,
  );
}

export function usePendingAccountRecordIds(
  records: Array<Pick<AccountRecord, 'id' | 'unlockHeight'>>,
): number[] {
  const { chainId } = useWeb3React();
  const dispatch = useDispatch<AppDispatch>();
  const pending = usePendingAccountRecords();
  useEffect(() => {
    if (!chainId || !pending) {
      return;
    }
    const byId = new Map(records.map((record) => [record.id, record]));
    const now = Date.now();
    Object.entries(pending).forEach(([key, entry]) => {
      const record = byId.get(Number(key));
      const expired = now - entry.timestamp > PENDING_ACCOUNT_RECORD_TTL;
      const heightChanged =
        !!record && record.unlockHeight !== entry.accountRecord.unlockHeight;
      if (expired || heightChanged) {
        dispatch(
          assetsRemovePendingAccountRecord({ chainId, id: Number(key) }),
        );
      }
    });
  }, [chainId, pending, records, dispatch]);
  return useMemo(() => {
    if (!chainId || !pending) {
      return [];
    }
    const now = Date.now();
    return records
      .filter((record) => {
        const entry = pending[record.id];
        return (
          !!entry &&
          entry.accountRecord.unlockHeight === record.unlockHeight &&
          now - entry.timestamp <= PENDING_ACCOUNT_RECORD_TTL
        );
      })
      .map((record) => record.id);
  }, [chainId, pending, records]);
}
