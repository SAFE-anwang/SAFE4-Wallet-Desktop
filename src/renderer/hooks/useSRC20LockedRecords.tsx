import { Contract } from 'ethers';
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Progress, Tooltip, Typography } from 'antd';
import { useWeb3React } from '@web3-react/core';
import { useBlockNumber } from '../state/application/hooks';
import { useWalletsActiveAccount } from '../state/wallets/hooks';
import {
  useMulticallContract,
  useSRC20LockFactoryContract,
} from './useContracts';
import { formatSRC20LockRecord, SRC20LockRecord } from '../structs/SRC20Locked';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../state/multicall/CallMulticallAggregate';

const { Text } = Typography;

const CONTRACT_GET_IDS_MAX = 100;
const AGGREGATE_IDS_CALLS = 10;
const AGGREGATE_RECORDS = 100;
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export interface SRC20LockedRecordsResult {
  created: boolean;
  lockAddress?: string;
  records: SRC20LockRecord[];
  totalIdCount?: number;
  loading: boolean;
  refreshing: boolean;
  error?: string;
  Render: () => ReactNode;
  refresh: () => void;
}

interface Scope {
  tokenAddress?: string;
  account?: string;
  factoryAddress?: string;
  multicallAddress?: string;
  chainId?: number;
}

interface State {
  scope: Scope;
  created: boolean;
  lockAddress?: string;
  records: SRC20LockRecord[];
  totalIdCount?: number;
  progress: { synced: number; total?: number; percent: number };
  loading: boolean;
  refreshing: boolean;
  error?: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function useSRC20LockedRecords(
  tokenAddress: string,
  options: {
    enabled?: boolean;
    account?: string;
    contract?: Contract | null;
  } = {},
): SRC20LockedRecordsResult {
  const { enabled = true } = options;
  const defaultFactory = useSRC20LockFactoryContract();
  const factory = Object.prototype.hasOwnProperty.call(options, 'contract')
    ? options.contract
    : defaultFactory;
  const defaultAccount = useWalletsActiveAccount();
  const account = options.account ?? defaultAccount;
  const multicall = useMulticallContract();
  const { chainId } = useWeb3React();
  const blockNumber = useBlockNumber();
  const [refreshToken, setRefreshToken] = useState(0);

  const scope = useMemo<Scope>(
    () => ({
      tokenAddress: tokenAddress?.toLowerCase(),
      account: account?.toLowerCase(),
      factoryAddress: factory?.address.toLowerCase(),
      multicallAddress: multicall?.address.toLowerCase(),
      chainId,
    }),
    [tokenAddress, account, factory?.address, multicall?.address, chainId],
  );

  const [state, setState] = useState<State>({
    scope,
    created: false,
    records: [],
    progress: { synced: 0, percent: 0 },
    loading: true,
    refreshing: false,
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const requestRef = useRef(0);
  // A background refresh must never shrink or clear what is already displayed.
  const hasDisplayedDataRef = useRef(false);
  hasDisplayedDataRef.current =
    state.scope === scope && state.records.length > 0;

  useEffect(() => {
    let cancelled = false;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const isCurrent = () => !cancelled && requestId === requestRef.current;
    const streamDetails = !hasDisplayedDataRef.current;

    const isSameScope = stateRef.current.scope === scope;
    if (!isSameScope) {
      setState({
        scope,
        created: false,
        records: [],
        progress: { synced: 0, percent: 0 },
        loading: true,
        refreshing: false,
      });
    } else {
      setState((previous) =>
        previous.scope === scope
          ? {
              ...previous,
              progress: { synced: 0, percent: 0 },
              refreshing: previous.records.length > 0,
              error: undefined,
            }
          : previous,
      );
    }

    const load = async () => {
      if (
        !enabled ||
        !scope.tokenAddress ||
        !factory ||
        !multicall ||
        !account
      ) {
        if (isCurrent()) {
          setState({
            scope,
            created: false,
            records: [],
            progress: { synced: 0, percent: 0 },
            loading: false,
            refreshing: false,
          });
        }
        return;
      }
      try {
        // The lock contract is deployed lazily on the first lock, so check it
        // before calling the wrapper views (they revert when it is missing).
        const lockAddress = await factory.callStatic.getLock(
          scope.tokenAddress,
        );
        if (!isCurrent()) {
          return;
        }
        const created =
          !!lockAddress &&
          lockAddress.toLowerCase() !== ZERO_ADDRESS &&
          lockAddress !== '0x';
        if (!created) {
          setState({
            scope,
            created: false,
            records: [],
            progress: { synced: 0, percent: 0 },
            loading: false,
            refreshing: false,
          });
          return;
        }

        setState((previous) =>
          previous.scope === scope
            ? {
                ...previous,
                created: true,
                lockAddress,
              }
            : previous,
        );

        const totalIdCount = (
          await factory.callStatic.getTotalIDNum(
            scope.tokenAddress,
            scope.account,
          )
        ).toNumber();
        if (!isCurrent()) {
          return;
        }
        if (totalIdCount === 0) {
          setState({
            scope,
            created: true,
            lockAddress,
            records: [],
            totalIdCount: 0,
            progress: { synced: 0, total: 0, percent: 100 },
            loading: false,
            refreshing: false,
          });
          return;
        }
        setState((previous) =>
          previous.scope === scope
            ? {
                ...previous,
                ...(streamDetails ? { loading: true } : {}),
                progress: { synced: 0, total: totalIdCount, percent: 0 },
              }
            : previous,
        );

        const allIds: number[] = [];
        const maxIdsPerAggregate = CONTRACT_GET_IDS_MAX * AGGREGATE_IDS_CALLS;
        for (
          let offset = 0;
          offset < totalIdCount;
          offset += maxIdsPerAggregate
        ) {
          if (!isCurrent()) {
            return;
          }
          const calls: CallMulticallAggregateContractCall[] = [];
          for (
            let start = offset;
            start < Math.min(offset + maxIdsPerAggregate, totalIdCount);
            start += CONTRACT_GET_IDS_MAX
          ) {
            calls.push({
              contract: factory,
              functionName: 'getTotalIDs',
              params: [
                scope.tokenAddress,
                scope.account,
                start,
                Math.min(CONTRACT_GET_IDS_MAX, totalIdCount - start),
              ],
            });
          }
          // Sequential batches bound RPC load and allow cancellation.
          // eslint-disable-next-line no-await-in-loop
          await SyncCallMulticallAggregate(multicall, calls);
          if (!isCurrent()) {
            return;
          }
          calls.forEach((call) =>
            allIds.push(...call.result.map((id: any) => id.toNumber())),
          );
        }
        allIds.sort((a, b) => b - a);

        const records: SRC20LockRecord[] = [];
        for (
          let offset = 0;
          offset < allIds.length;
          offset += AGGREGATE_RECORDS
        ) {
          if (!isCurrent()) {
            return;
          }
          const calls: CallMulticallAggregateContractCall[] = allIds
            .slice(offset, offset + AGGREGATE_RECORDS)
            .map((id) => ({
              contract: factory,
              functionName: 'getRecordByID',
              params: [scope.tokenAddress, id],
            }));
          // Sequential batches bound RPC load and allow cancellation.
          // eslint-disable-next-line no-await-in-loop
          await SyncCallMulticallAggregate(multicall, calls);
          if (!isCurrent()) {
            return;
          }
          calls.forEach((call) =>
            records.push(formatSRC20LockRecord(call.result)),
          );
          setState((previous) =>
            previous.scope === scope
              ? {
                  ...previous,
                  ...(streamDetails
                    ? {
                        records: [...records],
                        totalIdCount,
                        loading: true,
                      }
                    : {}),
                  progress: {
                    synced: records.length,
                    total: totalIdCount,
                    percent: Math.ceil((records.length * 100) / totalIdCount),
                  },
                }
              : previous,
          );
        }
        records.sort((a, b) => b.id - a.id);

        setState({
          scope,
          created: true,
          lockAddress,
          records,
          totalIdCount,
          progress: {
            synced: records.length,
            total: totalIdCount,
            percent: 100,
          },
          loading: false,
          refreshing: false,
        });
      } catch (error) {
        if (isCurrent()) {
          setState((previous) =>
            previous.scope === scope
              ? {
                  ...previous,
                  loading: false,
                  refreshing: false,
                  error: errorMessage(error),
                }
              : {
                  scope,
                  created: false,
                  records: [],
                  progress: { synced: 0, percent: 0 },
                  loading: false,
                  refreshing: false,
                  error: errorMessage(error),
                },
          );
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [scope, blockNumber, refreshToken, enabled, account, factory, multicall]);

  const refresh = useCallback(() => setRefreshToken((token) => token + 1), []);

  function Render() {
    const currentProgress =
      state.scope === scope ? state.progress : { synced: 0, percent: 0 };
    const currentError = state.scope === scope ? state.error : undefined;
    return (
      <Tooltip
        title={
          <Text style={{ color: 'white' }}>
            {currentError
              ? `${currentError}（将自动重试）`
              : `已同步锁仓记录: ${currentProgress.synced} / ${currentProgress.total ?? '—'}`}
          </Text>
        }
      >
        <Progress
          size={24}
          percent={currentProgress.percent}
          status={currentError ? 'normal' : undefined}
          strokeColor={currentError ? '#faad14' : undefined}
          type="circle"
        />
      </Tooltip>
    );
  }

  return {
    created: state.scope === scope ? state.created : false,
    lockAddress: state.scope === scope ? state.lockAddress : undefined,
    records: state.scope === scope ? state.records : [],
    totalIdCount: state.scope === scope ? state.totalIdCount : undefined,
    loading: state.scope !== scope || state.loading,
    refreshing: state.scope === scope ? state.refreshing : false,
    error: state.scope === scope ? state.error : undefined,
    Render,
    refresh,
  };
}
