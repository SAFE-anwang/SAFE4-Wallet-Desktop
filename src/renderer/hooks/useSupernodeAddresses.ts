import { useEffect, useMemo, useRef, useState } from 'react';
import { useWeb3React } from '@web3-react/core';
import {
  useMulticallContract,
  useSupernodeStorageContract,
} from './useContracts';
import { useBlockNumber } from '../state/application/hooks';

interface SupernodeAddressesState {
  addresses: string[];
  loading: boolean;
  // True once a complete list has loaded successfully in the current scope.
  ready: boolean;
  error?: string;
}

export function useSupernodeAddressesState(): SupernodeAddressesState {
  const { chainId, provider } = useWeb3React();
  const storage = useSupernodeStorageContract();
  const multicall = useMulticallContract();
  const blockNumber = useBlockNumber();
  const scope = useMemo(
    () => ({ chainId, provider, storage, multicall }),
    [chainId, provider, storage, multicall],
  );
  const empty = useMemo<SupernodeAddressesState>(
    () => ({ addresses: [], loading: false, ready: false }),
    [],
  );
  const [snapshot, setSnapshot] = useState<{
    scope: typeof scope;
    state: SupernodeAddressesState;
  }>({ scope, state: empty });
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    const { storage: contract, multicall: aggregateContract } = scope;
    let cancelled = false;
    let inFlight = false;
    const update = (patch: Partial<SupernodeAddressesState>) => {
      if (cancelled) {
        return;
      }
      setSnapshot((previous) => ({
        scope,
        state: {
          ...(previous.scope === scope ? previous.state : empty),
          ...patch,
        },
      }));
    };
    const refresh = async () => {
      if (cancelled || inFlight || !contract || !aggregateContract) {
        return;
      }
      inFlight = true;
      update({ loading: true, error: undefined });
      try {
        const total = (await contract.getNum()).toNumber();
        if (cancelled) {
          return;
        }
        const addresses: string[] = [];
        if (total > 0) {
          const calls = [];
          for (let start = 0; start < total; start += 100) {
            calls.push([
              contract.address,
              contract.interface.encodeFunctionData('getAll', [
                start,
                Math.min(100, total - start),
              ]),
            ]);
          }
          const data = await aggregateContract.callStatic.aggregate(calls);
          if (cancelled) {
            return;
          }
          const raws = data.returnData ?? data[1];
          raws.forEach((raw: string) => {
            const decoded = contract.interface.decodeFunctionResult(
              'getAll',
              raw,
            )[0] as string[];
            addresses.push(...decoded);
          });
        }
        update({ addresses, loading: false, ready: true });
      } catch (error) {
        update({
          loading: false,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        inFlight = false;
      }
    };
    setSnapshot({ scope, state: empty });
    refreshRef.current = () => {
      refresh();
    };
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
  return snapshot.scope === scope ? snapshot.state : empty;
}

export default function useSupernodeAddresses(): string[] {
  return useSupernodeAddressesState().addresses;
}
