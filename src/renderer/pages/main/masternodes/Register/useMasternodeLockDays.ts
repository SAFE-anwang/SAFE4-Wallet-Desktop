import { useEffect, useState } from 'react';
import { Safe4_Business_Config as safe4BusinessConfig } from '../../../../config';
import {
  useAccountManagerContract,
  useMasternodeStorageContract,
} from '../../../../hooks/useContracts';
import { MasternodeInfo } from '../../../../structs/Masternode';
import { useWalletsActiveAccount } from '../../../../state/wallets/hooks';

// Every extra masternode owned by the creator raises the lock days by 30.
export const MASTERNODE_EXTRA_LOCK_DAYS = 30;

export type MasternodeLockDaysSource = 'creator-count' | 'masternode-founder';

export interface MasternodeLockDaysState {
  lockDays: number | undefined;
  count: number | undefined;
  source: MasternodeLockDaysSource;
  loading: boolean;
  error?: string;
}

export default function useMasternodeLockDays({
  masternodeInfo,
}: {
  masternodeInfo?: MasternodeInfo;
} = {}): MasternodeLockDaysState {
  const activeAccount = useWalletsActiveAccount();
  const masternodeStorageContract = useMasternodeStorageContract();
  const accountManagerContract = useAccountManagerContract();
  const source: MasternodeLockDaysSource = masternodeInfo
    ? 'masternode-founder'
    : 'creator-count';
  const foundersCount = masternodeInfo?.founders?.length ?? 0;
  const founderLockID = masternodeInfo?.founders?.[0]?.lockID;
  const preloadedDays =
    masternodeInfo?.founders?.[0]?.accountRecord?.lockDay ??
    masternodeInfo?.accountRecord?.lockDay;
  const hasMasternodeInfo = !!masternodeInfo;
  const [state, setState] = useState<MasternodeLockDaysState>({
    lockDays: undefined,
    count: undefined,
    source,
    loading: true,
  });
  useEffect(() => {
    let cancelled = false;
    const applyError = (message: string) => {
      if (!cancelled) {
        setState({
          lockDays: undefined,
          count: undefined,
          source,
          loading: false,
          error: message,
        });
      }
    };
    const load = async () => {
      if (hasMasternodeInfo) {
        if (!founderLockID) {
          applyError('该主节点没有可用的锁仓记录');
          return;
        }
        if (preloadedDays !== undefined && preloadedDays > 0) {
          if (!cancelled) {
            setState({
              lockDays: preloadedDays,
              count: foundersCount,
              source,
              loading: false,
            });
          }
          return;
        }
        if (!accountManagerContract) {
          setState({
            lockDays: undefined,
            count: undefined,
            source,
            loading: true,
          });
          return;
        }
        try {
          const record =
            await accountManagerContract.callStatic.getRecordByID(
              founderLockID,
            );
          const days = record?.lockDay?.toNumber
            ? record.lockDay.toNumber()
            : Number(record?.lockDay ?? 0);
          if (!Number.isFinite(days) || days <= 0) {
            applyError('无法读取该主节点的锁仓天数');
            return;
          }
          if (!cancelled) {
            setState({
              lockDays: days,
              count: foundersCount,
              source,
              loading: false,
            });
          }
        } catch (error) {
          applyError(error instanceof Error ? error.message : String(error));
        }
        return;
      }
      if (!masternodeStorageContract || !activeAccount) {
        setState({
          lockDays: undefined,
          count: undefined,
          source,
          loading: true,
        });
        return;
      }
      try {
        const count = (
          await masternodeStorageContract.callStatic.getAddrNum4Creator(
            activeAccount,
          )
        ).toNumber();
        const base = safe4BusinessConfig.Masternode.Create.LockDays;
        if (!cancelled) {
          setState({
            lockDays: base + MASTERNODE_EXTRA_LOCK_DAYS * count,
            count,
            source,
            loading: false,
          });
        }
      } catch (error) {
        applyError(error instanceof Error ? error.message : String(error));
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [
    hasMasternodeInfo,
    foundersCount,
    founderLockID,
    preloadedDays,
    masternodeStorageContract,
    accountManagerContract,
    activeAccount,
    source,
  ]);
  return state;
}
