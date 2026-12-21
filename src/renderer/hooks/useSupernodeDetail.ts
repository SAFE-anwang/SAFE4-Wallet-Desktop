import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import { useEffect, useRef, useState } from 'react';
import { useBlockNumber } from '../state/application/hooks';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../state/multicall/CallMulticallAggregate';
import {
  formatSupernodeInfo,
  MemberInfo,
  SupernodeInfo,
} from '../structs/Supernode';
import {
  AccountRecord,
  formatAccountRecord,
  formatRecordUseInfo,
  RecordUseInfo,
} from '../structs/AccountManager';
import {
  useAccountManagerContract,
  useMulticallContract,
  useSupernodeStorageContract,
  useSupernodeVoteContract,
} from './useContracts';

const ZERO = CurrencyAmount.ether(JSBI.BigInt(0));

export interface SupernodeDetail {
  info: SupernodeInfo;
  totalVoteNum: CurrencyAmount;
  totalVoteAmount: CurrencyAmount;
}

export interface SupernodeDetailData {
  info?: SupernodeInfo;
  totalVoteNum: CurrencyAmount;
  totalVoteAmount: CurrencyAmount;
  // True only for the first load of this address (fallback data may be shown).
  loading: boolean;
  // True when reloading after the first successful load; old data stays on screen.
  refreshing: boolean;
  error?: string;
}

export interface SupernodeDetailResult extends SupernodeDetailData {
  refresh: () => void;
}

function sameAddress(a?: string, b?: string): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

function buildInitialDetail(
  info: SupernodeInfo | undefined,
  supernodeAddr: string,
): SupernodeDetail | undefined {
  if (!info || !sameAddress(info.addr, supernodeAddr)) {
    return undefined;
  }
  return {
    info,
    totalVoteNum: info.totalVoteNum ?? ZERO,
    totalVoteAmount: info.totalAmount ?? ZERO,
  };
}

// Members attaches the lock record to the founder objects it displays. Keep the
// previous objects when both the member and its lock record are unchanged so the
// table does not lose data (and flicker) on every block.
function sameRecordUseInfo(a?: RecordUseInfo, b?: RecordUseInfo): boolean {
  if (!a || !b) {
    return a === b;
  }
  return (
    sameAddress(a.frozenAddr, b.frozenAddr) &&
    a.freezeHeight === b.freezeHeight &&
    a.unfreezeHeight === b.unfreezeHeight &&
    sameAddress(a.votedAddr, b.votedAddr) &&
    a.voteHeight === b.voteHeight &&
    a.releaseHeight === b.releaseHeight
  );
}

function sameAccountRecord(a?: AccountRecord, b?: AccountRecord): boolean {
  if (!a || !b) {
    return a === b;
  }
  return (
    a.id === b.id &&
    a.lockDay === b.lockDay &&
    a.startHeight === b.startHeight &&
    a.unlockHeight === b.unlockHeight &&
    a.amount.equalTo(b.amount) &&
    sameAddress(a.addr, b.addr) &&
    sameRecordUseInfo(a.recordUseInfo, b.recordUseInfo)
  );
}

function mergeFounders(
  previous: MemberInfo[] | undefined,
  next: MemberInfo[],
): MemberInfo[] {
  if (!previous || previous.length !== next.length) {
    return next;
  }
  let unchanged = true;
  const merged = next.map((member, index) => {
    const old = previous[index];
    if (
      old &&
      old.lockID === member.lockID &&
      sameAddress(old.addr, member.addr) &&
      old.amount.equalTo(member.amount)
    ) {
      // Keep the old record only when the freshly loaded one is equivalent.
      // A changed lock record must produce a new object so the page re-renders.
      if (sameAccountRecord(old.accountRecord, member.accountRecord)) {
        return old;
      }
      if (!member.accountRecord && old.accountRecord) {
        return old;
      }
    }
    unchanged = false;
    return member;
  });
  return unchanged ? previous : merged;
}

function sameInfo(current: SupernodeInfo, next: SupernodeInfo): boolean {
  return (
    current.id === next.id &&
    current.name === next.name &&
    sameAddress(current.addr, next.addr) &&
    sameAddress(current.creator, next.creator) &&
    current.enode === next.enode &&
    current.description === next.description &&
    current.isOfficial === next.isOfficial &&
    current.state === next.state &&
    current.lastRewardHeight === next.lastRewardHeight &&
    current.createHeight === next.createHeight &&
    current.updateHeight === next.updateHeight &&
    current.incentivePlan.creator === next.incentivePlan.creator &&
    current.incentivePlan.partner === next.incentivePlan.partner &&
    current.incentivePlan.voter === next.incentivePlan.voter &&
    current.founders === next.founders
  );
}

function mergeDetail(
  previous: SupernodeDetail | undefined,
  supernodeAddr: string,
  next: SupernodeInfo,
  totalVoteNum: CurrencyAmount,
  totalVoteAmount: CurrencyAmount,
): SupernodeDetail {
  const base =
    previous && sameAddress(previous.info.addr, supernodeAddr)
      ? previous
      : undefined;
  let info = next;
  if (base) {
    const founders = mergeFounders(base.info.founders, next.founders);
    if (founders !== next.founders) {
      info = { ...next, founders };
    }
    // The node record the list attached only moves when the creator lock changes.
    if (
      !info.accountRecord &&
      base.info.accountRecord &&
      info.founders[0]?.lockID === base.info.founders[0]?.lockID
    ) {
      info.accountRecord = base.info.accountRecord;
    }
    if (
      sameInfo(base.info, info) &&
      base.totalVoteNum.equalTo(totalVoteNum) &&
      base.totalVoteAmount.equalTo(totalVoteAmount)
    ) {
      return base;
    }
  }
  info.totalVoteNum = totalVoteNum;
  info.totalAmount = totalVoteAmount;
  return { info, totalVoteNum, totalVoteAmount };
}

export default function useSupernodeDetail(
  supernodeAddr: string,
  initialInfo?: SupernodeInfo,
  options: {
    enabled?: boolean;
    autoRefresh?: boolean;
  } = {},
): SupernodeDetailResult {
  const { enabled = true, autoRefresh = true } = options;
  const blockNumber = useBlockNumber();
  const storageContract = useSupernodeStorageContract();
  const voteContract = useSupernodeVoteContract();
  const multicallContract = useMulticallContract();
  const accountManagerContract = useAccountManagerContract();

  const [detail, setDetail] = useState<SupernodeDetail | undefined>(() =>
    buildInitialDetail(initialInfo, supernodeAddr),
  );
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [refreshKey, setRefreshKey] = useState(0);

  const detailRef = useRef(detail);
  detailRef.current = detail;
  const initialInfoRef = useRef(initialInfo);
  initialInfoRef.current = initialInfo;
  const lastBlockRef = useRef<number>();
  const loadingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const autoRefreshRef = useRef(autoRefresh);
  autoRefreshRef.current = autoRefresh;

  // Drop the previous node when the modal points at another address.
  useEffect(() => {
    setDetail((previous) => {
      if (previous && sameAddress(previous.info.addr, supernodeAddr)) {
        return previous;
      }
      return buildInitialDetail(initialInfoRef.current, supernodeAddr);
    });
  }, [supernodeAddr]);

  useEffect(() => {
    if (blockNumber == null) {
      return;
    }
    if (!autoRefresh) {
      lastBlockRef.current = blockNumber;
      return;
    }
    if (lastBlockRef.current == null) {
      lastBlockRef.current = blockNumber;
      return;
    }
    if (lastBlockRef.current === blockNumber) {
      return;
    }
    lastBlockRef.current = blockNumber;
    if (loadingRef.current) {
      // A block arrived while loading; refresh once after it finishes.
      pendingRefreshRef.current = true;
    } else {
      setRefreshKey((previous) => previous + 1);
    }
  }, [blockNumber, autoRefresh]);

  useEffect(() => {
    if (
      !enabled ||
      !supernodeAddr ||
      !storageContract ||
      !voteContract ||
      !multicallContract
    ) {
      return undefined;
    }
    let cancelled = false;
    loadingRef.current = true;
    const hasData =
      !!detailRef.current &&
      sameAddress(detailRef.current.info.addr, supernodeAddr);
    setLoading(!hasData);
    setRefreshing(hasData);
    const load = async () => {
      setError(undefined);
      try {
        const calls: CallMulticallAggregateContractCall[] = [
          {
            contract: storageContract,
            functionName: 'getInfo',
            params: [supernodeAddr],
          },
          {
            contract: voteContract,
            functionName: 'getTotalVoteNum',
            params: [supernodeAddr],
          },
          {
            contract: voteContract,
            functionName: 'getTotalAmount',
            params: [supernodeAddr],
          },
        ];
        await SyncCallMulticallAggregate(multicallContract, calls, {
          blockTag: 'pending',
        });
        if (cancelled) {
          return;
        }
        const [rawInfo, rawTotalVoteNum, rawTotalVoteAmount] = calls.map(
          (call) => call.result,
        );
        const info = formatSupernodeInfo(rawInfo);
        const totalVoteNum = CurrencyAmount.ether(
          JSBI.BigInt(rawTotalVoteNum.toString()),
        );
        const totalVoteAmount = CurrencyAmount.ether(
          JSBI.BigInt(rawTotalVoteAmount.toString()),
        );
        // Load the lock record of every founder so the member table can show
        // unlock height / freeze info without a second query of its own.
        if (accountManagerContract && info.founders.length > 0) {
          const recordCalls: CallMulticallAggregateContractCall[] = [];
          info.founders.forEach((founder) => {
            recordCalls.push({
              contract: accountManagerContract,
              functionName: 'getRecordByID',
              params: [founder.lockID],
            });
            recordCalls.push({
              contract: accountManagerContract,
              functionName: 'getRecordUseInfo',
              params: [founder.lockID],
            });
          });
          await SyncCallMulticallAggregate(multicallContract, recordCalls, {
            blockTag: 'pending',
          });
          if (cancelled) {
            return;
          }
          info.founders.forEach((founder, index) => {
            const accountRecord = formatAccountRecord(
              recordCalls[index * 2].result,
            );
            accountRecord.recordUseInfo = formatRecordUseInfo(
              recordCalls[index * 2 + 1].result,
            );
            founder.accountRecord = accountRecord;
          });
          info.accountRecord = info.founders[0].accountRecord;
        }
        setDetail((previous) =>
          mergeDetail(
            previous,
            supernodeAddr,
            info,
            totalVoteNum,
            totalVoteAmount,
          ),
        );
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        loadingRef.current = false;
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
        if (pendingRefreshRef.current) {
          pendingRefreshRef.current = false;
          if (!cancelled && autoRefreshRef.current) {
            setRefreshKey((previous) => previous + 1);
          }
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    supernodeAddr,
    storageContract,
    voteContract,
    multicallContract,
    accountManagerContract,
    refreshKey,
  ]);

  const current =
    detail && sameAddress(detail.info.addr, supernodeAddr)
      ? detail
      : buildInitialDetail(initialInfo, supernodeAddr);

  return {
    info: current?.info,
    totalVoteNum: current?.totalVoteNum ?? ZERO,
    totalVoteAmount: current?.totalVoteAmount ?? ZERO,
    loading,
    refreshing,
    error,
    refresh: () => setRefreshKey((previous) => previous + 1),
  };
}
