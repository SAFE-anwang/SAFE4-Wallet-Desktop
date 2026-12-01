import { useEffect, useMemo, useRef, useState } from 'react';
import { useWeb3React } from '@web3-react/core';
import { BigNumber, Contract } from 'ethers';
import { Progress, Tooltip, Typography } from 'antd';
import { useBlockNumber } from '../state/application/hooks';
import { useWalletsActiveAccount } from '../state/wallets/hooks';
import {
  useAccountManagerContract,
  useMulticallContract,
  useSupernodeVoteContract,
} from './useContracts';
import { CallMulticallAggregateContractCall } from '../state/multicall/CallMulticallAggregate';
import {
  AccountRecord,
  formatAccountRecord,
  formatRecordUseInfo,
} from '../structs/AccountManager';
import { SystemContract } from '../constants/SystemContracts';
import { BatchLockContract } from '../constants/BatchLockContract';

// 单次 getTotalIDs / getVotedIDs4Voter Call 最多返回的 ID 数。
const CONTRACT_GET_IDS_MAX = 100;
// 每个 aggregate 聚合的 ID Call 数：10 个 Call × 100 个 ID = 1000 个 ID。
const AGGREGATE_IDS_CALLS = 10;
// 每个 aggregate 处理的锁仓记录数，单位是“记录”而不是 Call：
// - 普通锁仓合约：每条记录需要 getRecordByID + getRecordUseInfo 两个 Call，
//   所以 100 条记录会聚合 200 个 Call；
// - 小额锁仓合约：每条记录只需要 getRecordByID 一个 Call，
//   所以 100 条记录只聚合 100 个 Call。
const AGGREGATE_ACCOUNT_RECORDS = 100;

export enum AccountRecordUseType {
  Total = 'getTotalAmount',
  Voted = 'getVotedIDs4Voter',
}

interface AccountRecordsResult {
  activeAccount: string;
  accountRecords: AccountRecord[] | undefined;
  loading: boolean;
  totalIdCount: number | undefined;
  totalIds: number[] | undefined;
  error?: string;
}

const { Text } = Typography;

export default (options: {
  type: AccountRecordUseType;
  enabled?: boolean;
  contract?: Contract | null;
}) => {
  const { type, enabled = true } = options;
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const defaultAccountManager = useAccountManagerContract();
  // An explicit undefined contract waits for the selected contract to become ready.
  const accountManagerContract = Object.prototype.hasOwnProperty.call(
    options,
    'contract',
  )
    ? options.contract
    : defaultAccountManager;
  const targetAddress = accountManagerContract?.address.toLowerCase();
  const normal = targetAddress === SystemContract.AccountManager.toLowerCase();
  const small = Object.values(BatchLockContract[chainId ?? -1] ?? {}).some(
    (address) => address.toLowerCase() === targetAddress,
  );
  let contractError: string | undefined;
  if (enabled && accountManagerContract) {
    if (!normal && !small) {
      contractError = '不支持的锁仓合约地址';
    } else if (type === AccountRecordUseType.Voted && !normal) {
      contractError = '投票记录仅支持普通锁仓合约';
    }
  }
  const supernodeVoteContract = useSupernodeVoteContract();
  const multicallContract = useMulticallContract();
  const blockNumber = useBlockNumber();
  const scope = useMemo(
    () => ({
      activeAccount,
      chainId,
      provider,
      type,
      enabled,
      accountManagerContract,
      normal,
      contractError,
      supernodeVoteContract,
      multicallContract,
    }),
    [
      activeAccount,
      chainId,
      provider,
      type,
      enabled,
      accountManagerContract,
      normal,
      contractError,
      supernodeVoteContract,
      multicallContract,
    ],
  );
  const empty = useMemo<AccountRecordsResult>(
    () => ({
      activeAccount: scope.activeAccount,
      accountRecords: undefined,
      loading:
        scope.enabled &&
        !scope.contractError &&
        !!scope.activeAccount &&
        !!scope.accountManagerContract &&
        !!scope.multicallContract &&
        (scope.type !== AccountRecordUseType.Voted ||
          !!scope.supernodeVoteContract),
      totalIdCount: undefined,
      totalIds: undefined,
      error: scope.contractError,
    }),
    [scope],
  );
  const [snapshot, setSnapshot] = useState<{
    scope: typeof scope;
    result: AccountRecordsResult;
  }>({ scope, result: empty });
  const [progress, setProgress] = useState<{
    synced: number;
    total?: number;
    percent: number;
  }>({ synced: 0, percent: 0 });
  const currentScope = snapshot.scope === scope;
  const displayedProgress = currentScope ? progress.percent : 0;
  const syncedCount = currentScope ? progress.synced : 0;
  const totalCount = currentScope ? progress.total : undefined;
  const refreshRef = useRef<() => void>(() => {});
  // A background refresh must never shrink or clear what is already displayed.
  const hasDisplayedDataRef = useRef(false);
  hasDisplayedDataRef.current =
    snapshot.scope === scope &&
    (snapshot.result.accountRecords?.length ?? 0) > 0;

  useEffect(() => {
    const {
      activeAccount: address,
      accountManagerContract: manager,
      normal: hasUseInfo,
      contractError: unsupported,
      multicallContract: multicall,
      supernodeVoteContract: voteContract,
      enabled: isEnabled,
      type: recordType,
    } = scope;
    let cancelled = false;
    let loading = false;
    const update = (patch: Partial<AccountRecordsResult>) => {
      if (cancelled) {
        return;
      }
      setSnapshot((previous) => ({
        scope,
        result: {
          ...(previous.scope === scope ? previous.result : empty),
          ...patch,
        },
      }));
    };
    // Await the RPC directly so a rejected aggregate always reaches the error handler.
    const aggregate = async (calls: CallMulticallAggregateContractCall[]) => {
      if (!multicall || cancelled || calls.length === 0) {
        return;
      }
      const encoded = calls.map((call) => [
        call.contract.address,
        call.contract.interface.encodeFunctionData(
          call.functionName,
          call.params,
        ),
      ]);
      const data = await multicall.callStatic.aggregate(encoded);
      const raws = data.returnData ?? data[1];
      calls.forEach((call, index) => {
        const decoded = call.contract.interface.decodeFunctionResult(
          call.functionName,
          raws[index],
        );
        call.result = decoded.length === 1 ? decoded[0] : decoded;
      });
    };
    const refresh = async () => {
      if (
        loading ||
        cancelled ||
        !isEnabled ||
        unsupported ||
        !address ||
        !manager ||
        !multicall ||
        (recordType === AccountRecordUseType.Voted && !voteContract)
      ) {
        return;
      }
      loading = true;
      // The first load streams batches for a fast first paint; later refreshes
      // accumulate in the background and replace the list atomically.
      const streamDetails = !hasDisplayedDataRef.current;
      update({ loading: true, error: undefined });
      setProgress({ synced: 0, percent: 0 });
      try {
        const idsContract =
          recordType === AccountRecordUseType.Total ? manager : voteContract!;
        const totalIdCount =
          recordType === AccountRecordUseType.Total
            ? (await manager.callStatic.getTotalAmount(address))[1].toNumber()
            : (
                await idsContract.callStatic.getVotedIDNum4Voter(address)
              ).toNumber();
        if (cancelled) {
          return;
        }
        setProgress({ synced: 0, total: totalIdCount, percent: 0 });
        const allIDs: number[] = [];
        for (
          let offset = 0;
          offset < totalIdCount;
          offset += CONTRACT_GET_IDS_MAX * AGGREGATE_IDS_CALLS
        ) {
          if (cancelled) {
            return;
          }
          const calls: CallMulticallAggregateContractCall[] = [];
          for (
            let start = offset;
            start <
            Math.min(
              offset + CONTRACT_GET_IDS_MAX * AGGREGATE_IDS_CALLS,
              totalIdCount,
            );
            start += CONTRACT_GET_IDS_MAX
          ) {
            calls.push({
              contract: idsContract,
              functionName:
                recordType === AccountRecordUseType.Total
                  ? 'getTotalIDs'
                  : 'getVotedIDs4Voter',
              params: [
                address,
                start,
                Math.min(CONTRACT_GET_IDS_MAX, totalIdCount - start),
              ],
            });
          }
          // Sequential batches bound RPC load and allow cancellation between requests.
          // eslint-disable-next-line no-await-in-loop
          await aggregate(calls);
          if (cancelled) {
            return;
          }
          calls.forEach((call) =>
            allIDs.push(...call.result.map((id: BigNumber) => id.toNumber())),
          );
        }
        allIDs.sort((a, b) => b - a);
        const accountRecords: AccountRecord[] = [];
        for (
          let offset = 0;
          offset < allIDs.length;
          offset += AGGREGATE_ACCOUNT_RECORDS
        ) {
          if (cancelled) {
            return;
          }
          const functions = hasUseInfo
            ? ['getRecordByID', 'getRecordUseInfo']
            : ['getRecordByID'];
          const calls: CallMulticallAggregateContractCall[] = allIDs
            .slice(offset, offset + AGGREGATE_ACCOUNT_RECORDS)
            .flatMap((id) =>
              functions.map((functionName) => ({
                contract: manager,
                functionName,
                params: [id],
              })),
            );
          // Sequential batches bound RPC load and allow cancellation between requests.
          // eslint-disable-next-line no-await-in-loop
          await aggregate(calls);
          if (cancelled) {
            return;
          }
          for (let index = 0; index < calls.length; index += functions.length) {
            accountRecords.push({
              ...formatAccountRecord(calls[index].result),
              recordUseInfo: hasUseInfo
                ? formatRecordUseInfo(calls[index + 1].result)
                : undefined,
              contractAddress: manager.address,
            });
          }
          if (streamDetails) {
            update({
              accountRecords: [...accountRecords],
              totalIdCount,
              totalIds: allIDs,
              loading: accountRecords.length < allIDs.length,
            });
          }
          setProgress({
            synced: accountRecords.length,
            total: totalIdCount,
            percent: Math.ceil((accountRecords.length * 100) / allIDs.length),
          });
        }
        update({
          accountRecords,
          totalIdCount,
          totalIds: allIDs,
          loading: false,
        });
        setProgress({
          synced: accountRecords.length,
          total: totalIdCount,
          percent: 100,
        });
      } catch (error) {
        update({
          loading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        loading = false;
      }
    };
    refreshRef.current = () => {
      refresh();
    };
    setSnapshot({ scope, result: empty });
    setProgress({ synced: 0, percent: 0 });
    refresh();
    return () => {
      cancelled = true;
    };
  }, [scope, empty]);

  useEffect(() => {
    if (blockNumber) {
      refreshRef.current();
    }
  }, [blockNumber]);

  const result = snapshot.scope === scope ? snapshot.result : empty;
  function Render() {
    return (
      <Tooltip
        title={
          <Text style={{ color: 'white' }}>
            {result.error
              ? `${result.error}（将自动重试）`
              : `已同步锁仓记录: ${syncedCount} / ${totalCount ?? '—'}`}
          </Text>
        }
      >
        <Progress
          size={24}
          percent={displayedProgress}
          status={result.error ? 'normal' : undefined}
          strokeColor={result.error ? '#faad14' : undefined}
          type="circle"
        />
      </Tooltip>
    );
  }
  return { result, Render, refresh: () => refreshRef.current() };
};
