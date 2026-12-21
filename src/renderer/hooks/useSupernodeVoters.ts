import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import { BigNumber } from 'ethers';
import { useEffect, useRef, useState } from 'react';
import { useMulticallContract, useSupernodeVoteContract } from './useContracts';
import { useBlockNumber } from '../state/application/hooks';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../state/multicall/CallMulticallAggregate';

export const SUPERNODE_VOTERS_PAGE_SIZE = 100;
export const SUPERNODE_VOTERS_PAGES_PER_AGGREGATE = 10;

export interface SupernodeVoter {
  address: string;
  votes: CurrencyAmount;
}

export interface SupernodeVotersData {
  voters: SupernodeVoter[];
  totalVotes: CurrencyAmount;
  totalVoterCount: number;
  // True only for the first load of this address (no data displayed yet).
  loading: boolean;
  // True when reloading after the first successful load; old data stays on screen.
  refreshing: boolean;
  error?: string;
}

export interface SupernodeVotersResult extends SupernodeVotersData {
  refresh: () => void;
}

const EMPTY_TOTAL = CurrencyAmount.ether(JSBI.BigInt(0));

export default function useSupernodeVoters(
  supernodeAddr: string,
  options: {
    enabled?: boolean;
    pageSize?: number;
    autoRefresh?: boolean;
  } = {},
): SupernodeVotersResult {
  const {
    enabled = true,
    pageSize = SUPERNODE_VOTERS_PAGE_SIZE,
    autoRefresh = true,
  } = options;
  const blockNumber = useBlockNumber();
  const supernodeVoteContract = useSupernodeVoteContract();
  const multicallContract = useMulticallContract();
  const [voters, setVoters] = useState<SupernodeVoter[]>([]);
  const [totalVotes, setTotalVotes] = useState<CurrencyAmount>(EMPTY_TOTAL);
  const [totalVoterCount, setTotalVoterCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const [refreshKey, setRefreshKey] = useState(0);
  const lastBlockRef = useRef<number>();
  const loadingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const autoRefreshRef = useRef(autoRefresh);
  autoRefreshRef.current = autoRefresh;
  const loadedAddressRef = useRef<string>();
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
      !supernodeVoteContract ||
      !multicallContract
    ) {
      return undefined;
    }
    let cancelled = false;
    loadingRef.current = true;
    const isInitialLoad = loadedAddressRef.current !== supernodeAddr;
    setLoading(isInitialLoad);
    setRefreshing(!isInitialLoad);
    const load = async () => {
      setError(undefined);
      try {
        // function getVoterNum(address _addr) external view returns (uint);
        const total =
          await supernodeVoteContract.callStatic.getVoterNum(supernodeAddr);
        const count = total.toNumber();
        if (cancelled) {
          return;
        }
        setTotalVoterCount(count);
        const calls: CallMulticallAggregateContractCall[] = [];
        for (let start = 0; start < count; start += pageSize) {
          calls.push({
            contract: supernodeVoteContract,
            functionName: 'getVoters',
            params: [supernodeAddr, start, Math.min(pageSize, count - start)],
          });
        }
        for (
          let offset = 0;
          offset < calls.length;
          offset += SUPERNODE_VOTERS_PAGES_PER_AGGREGATE
        ) {
          if (cancelled) {
            return;
          }
          // eslint-disable-next-line no-await-in-loop
          await SyncCallMulticallAggregate(
            multicallContract,
            calls.slice(offset, offset + SUPERNODE_VOTERS_PAGES_PER_AGGREGATE),
            { blockTag: 'pending' },
          );
        }
        if (cancelled) {
          return;
        }
        const result: SupernodeVoter[] = [];
        let totalRaw = BigNumber.from(0);
        calls.forEach((call) => {
          const [addresses, votes] = call.result ?? [[], []];
          addresses.forEach((address: string, index: number) => {
            const vote = BigNumber.from(votes[index]);
            totalRaw = totalRaw.add(vote);
            result.push({
              address,
              votes: CurrencyAmount.ether(JSBI.BigInt(vote.toString())),
            });
          });
        });
        setVoters(result);
        setTotalVotes(CurrencyAmount.ether(JSBI.BigInt(totalRaw.toString())));
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      } finally {
        loadingRef.current = false;
        loadedAddressRef.current = supernodeAddr;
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
    supernodeVoteContract,
    multicallContract,
    pageSize,
    refreshKey,
  ]);
  return {
    voters,
    totalVotes,
    totalVoterCount,
    loading,
    refreshing,
    error,
    refresh: () => setRefreshKey((previous) => previous + 1),
  };
}

export function getVoterShare(
  voters: SupernodeVoter[],
  totalVotes: CurrencyAmount,
  address: string,
) {
  const voter = voters.find(
    (item) => item.address.toLowerCase() === address.toLowerCase(),
  );
  const votes = voter?.votes ?? EMPTY_TOTAL;
  const votesValue = Number(votes.toFixed(2));
  const totalValue = Number(totalVotes.toFixed(2));
  const percent = totalValue > 0 ? (votesValue / totalValue) * 100 : 0;
  return { votes, percent };
}
