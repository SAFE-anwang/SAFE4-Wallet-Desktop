import { Contract } from 'ethers';
import { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, AppState } from '../state';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../state/multicall/CallMulticallAggregate';
import {
  WalletSearchNodeType,
  walletsSearchClearRegisteredNodes,
  walletsSearchUpdateRegisteredNodes,
} from '../state/wallets/action';
import { useMulticallContract } from './useContracts';

export const CREATOR_NODE_PAGE_SIZE = 100;
export const CREATOR_NODE_CHUNK_SIZE = 100;

export interface CreatorNodeAddresses {
  byCreator: {
    [creator: string]: {
      count: number;
      addresses: string[];
    };
  };
  all: { address: string; creator: string }[];
}

export interface CreatorNodeAddressesState extends CreatorNodeAddresses {
  loading: boolean;
  error?: string;
  load: (
    force?: boolean,
    onProgress?: (done: number, total: number) => void,
  ) => Promise<CreatorNodeAddresses>;
  refresh: () => void;
}

const EMPTY: CreatorNodeAddresses = { byCreator: {}, all: [] };

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export default function useCreatorNodeAddresses(
  nodeStorageContract: Contract | null | undefined,
  addresses: string[],
  options: {
    enabled?: boolean;
    pageSize?: number;
    chunkSize?: number;
    cacheType?: WalletSearchNodeType;
  } = {},
): CreatorNodeAddressesState {
  const {
    enabled = true,
    pageSize = CREATOR_NODE_PAGE_SIZE,
    chunkSize = CREATOR_NODE_CHUNK_SIZE,
    cacheType,
  } = options;
  const multicallContract = useMulticallContract();
  const dispatch = useDispatch<AppDispatch>();
  const cache = useSelector(
    (state: AppState) => state.wallets.search.registeredNodes,
  );
  const [data, setData] = useState<CreatorNodeAddresses>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const runWithFallback = useCallback(
    async (calls: CallMulticallAggregateContractCall[]) => {
      const batches = chunk(calls, chunkSize);
      for (let index = 0; index < batches.length; index += 1) {
        const batch = batches[index];
        try {
          // eslint-disable-next-line no-await-in-loop
          await SyncCallMulticallAggregate(multicallContract, batch, {
            blockTag: 'pending',
          });
        } catch (batchError) {
          for (let callIndex = 0; callIndex < batch.length; callIndex += 1) {
            const call = batch[callIndex];
            // eslint-disable-next-line no-await-in-loop
            call.result = await call.contract.callStatic[call.functionName](
              ...call.params,
            );
          }
        }
      }
    },
    [multicallContract, chunkSize],
  );
  const load = useCallback(
    async (
      force?: boolean,
      onProgress?: (done: number, total: number) => void,
    ): Promise<CreatorNodeAddresses> => {
      const shouldForce = force ?? false;
      if (
        !enabled ||
        !multicallContract ||
        !nodeStorageContract ||
        addresses.length === 0
      ) {
        return EMPTY;
      }
      setLoading(true);
      setError(undefined);
      const byCreator: CreatorNodeAddresses['byCreator'] = {};
      const all: CreatorNodeAddresses['all'] = [];
      const missing: string[] = [];
      addresses.forEach((creator) => {
        const cached = cacheType ? cache[creator]?.[cacheType] : undefined;
        if (!shouldForce && cached) {
          byCreator[creator] = {
            count: cached.count,
            addresses: cached.addresses,
          };
          cached.addresses.forEach((address) => all.push({ address, creator }));
        } else {
          missing.push(creator);
        }
      });
      let processed = addresses.length - missing.length;
      onProgress?.(processed, addresses.length);
      try {
        if (missing.length > 0) {
          const countCalls: CallMulticallAggregateContractCall[] = missing.map(
            (creator) => ({
              contract: nodeStorageContract,
              functionName: 'getAddrNum4Creator',
              params: [creator],
            }),
          );
          await runWithFallback(countCalls);
          const counts = countCalls.map((call) => {
            const { result } = call;
            return result?.toNumber !== undefined
              ? result.toNumber()
              : Number(result ?? 0);
          });
          const pageCalls: (CallMulticallAggregateContractCall & {
            creator: string;
          })[] = [];
          missing.forEach((creator, creatorIndex) => {
            const count = counts[creatorIndex];
            for (let position = 0; position < count; position += pageSize) {
              pageCalls.push({
                contract: nodeStorageContract,
                functionName: 'getAddrs4Creator',
                params: [
                  creator,
                  position,
                  Math.min(pageSize, count - position),
                ],
                creator,
              });
            }
          });
          await runWithFallback(pageCalls);
          const pagesByCreator: { [creator: string]: string[] } = {};
          pageCalls.forEach((call) => {
            if (!Array.isArray(call.result)) {
              return;
            }
            pagesByCreator[call.creator] = [
              ...(pagesByCreator[call.creator] ?? []),
              ...call.result,
            ];
          });
          missing.forEach((creator, creatorIndex) => {
            const count = counts[creatorIndex];
            const creatorAddresses = pagesByCreator[creator] ?? [];
            byCreator[creator] = { count, addresses: creatorAddresses };
            creatorAddresses.forEach((address) =>
              all.push({ address, creator }),
            );
            if (cacheType) {
              dispatch(
                walletsSearchUpdateRegisteredNodes({
                  walletAddress: creator,
                  type: cacheType,
                  count,
                  addresses: creatorAddresses,
                  updatedAt: Date.now(),
                }),
              );
            }
            processed += 1;
            onProgress?.(processed, addresses.length);
          });
        }
        const result = { byCreator, all };
        setData(result);
        return result;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
        const partial = { byCreator, all };
        setData(partial);
        return partial;
      } finally {
        setLoading(false);
      }
    },
    [
      enabled,
      multicallContract,
      nodeStorageContract,
      addresses,
      cache,
      cacheType,
      dispatch,
      pageSize,
      runWithFallback,
    ],
  );
  const refresh = useCallback(() => {
    dispatch(walletsSearchClearRegisteredNodes());
    setData(EMPTY);
  }, [dispatch]);
  return { ...data, loading, error, load, refresh };
}
