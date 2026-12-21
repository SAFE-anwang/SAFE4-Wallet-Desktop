import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Contract } from 'ethers';
import { useWeb3React } from '@web3-react/core';
import { useBlockNumber } from '../../../../../state/application/hooks';
import { useWalletsActiveAccount } from '../../../../../state/wallets/hooks';
import { useMulticallContract } from '../../../../../hooks/useContracts';
import {
  AccountRecord,
  formatAccountRecord,
  formatRecordUseInfo,
} from '../../../../../structs/AccountManager';

export default function useContractAccountRecords({
  contract,
  normal,
  available = false,
}: {
  contract: Contract | null | undefined;
  normal: boolean;
  available?: boolean;
}) {
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const multicall = useMulticallContract();
  const blockNumber = useBlockNumber();
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [searchText, setSearchText] = useState('');
  const [queryId, setQueryId] = useState<number>();
  const contractAddress = contract?.address.toLowerCase();
  const multicallAddress = multicall?.address.toLowerCase();
  // Keep the latest instances without treating the same address as a new query.
  const contractInstances = useRef({ contract, multicall });
  contractInstances.current = { contract, multicall };
  const scope = useMemo(
    () => ({
      contractAddress,
      normal,
      available,
      activeAccount,
      chainId,
      provider,
      multicallAddress,
    }),
    [
      contractAddress,
      normal,
      available,
      activeAccount,
      chainId,
      provider,
      multicallAddress,
    ],
  );
  const pageScope = useMemo(
    () => ({ scope, current, pageSize, queryId }),
    [scope, current, pageSize, queryId],
  );
  const latestScope = useRef(pageScope);
  latestScope.current = pageScope;
  const [page, setPage] = useState<{
    scope: typeof pageScope;
    records: AccountRecord[];
    total: number;
    loading: boolean;
    error?: string;
  }>({ scope: pageScope, records: [], total: 0, loading: true });

  const pageRef = useRef(page);
  pageRef.current = page;

  useEffect(() => {
    setCurrent(1);
    setSearchText('');
    setQueryId(undefined);
  }, [scope]);

  useEffect(() => {
    let cancelled = false;
    const valid = () => !cancelled && latestScope.current === pageScope;
    const {
      scope: request,
      current: pageNumber,
      pageSize: limitPerPage,
      queryId: searchId,
    } = pageScope;
    const {
      activeAccount: address,
      normal: isNormal,
      available: onlyAvailable,
    } = request;
    const { contract: manager, multicall: multicallContract } =
      contractInstances.current;
    const isSamePage = pageRef.current.scope === pageScope;
    if (!isSamePage) {
      // New page / search / mode / contract: clear and spin once.
      setPage({ scope: pageScope, records: [], total: 0, loading: true });
    }
    const load = async () => {
      if (!manager || !multicallContract || !address) {
        if (valid()) {
          setPage({ scope: pageScope, records: [], total: 0, loading: false });
        }
        return;
      }
      try {
        const countMethod = onlyAvailable
          ? 'getAvailableAmount'
          : 'getTotalAmount';
        const count = searchId
          ? 1
          : (await manager.callStatic[countMethod](address))[1].toNumber();
        if (!valid()) {
          return;
        }
        const lastPage = Math.max(1, Math.ceil(count / limitPerPage));
        if (pageNumber > lastPage) {
          setCurrent(lastPage);
          return;
        }
        if (count === 0) {
          setPage({ scope: pageScope, records: [], total: 0, loading: false });
          return;
        }
        const start = Math.max(0, count - limitPerPage * pageNumber);
        const limit = Math.min(
          limitPerPage,
          count - (pageNumber - 1) * limitPerPage,
        );
        const idsMethod = onlyAvailable ? 'getAvailableIDs' : 'getTotalIDs';
        const ids = searchId
          ? [searchId]
          : await manager.callStatic[idsMethod](address, start, limit);
        if (!valid()) {
          return;
        }
        const recordIds = ids
          .map((id: any) => (id.toNumber ? id.toNumber() : id))
          .filter((id: number) => id > 0);
        const functions = isNormal
          ? ['getRecordByID', 'getRecordUseInfo']
          : ['getRecordByID'];
        const calls = recordIds.flatMap((id: number) =>
          functions.map((functionName) => [
            manager.address,
            manager.interface.encodeFunctionData(functionName, [id]),
          ]),
        );
        const records: AccountRecord[] = [];
        if (calls.length > 0) {
          const data = await multicallContract.callStatic.aggregate(calls);
          if (!valid()) {
            return;
          }
          const raws = data.returnData ?? data[1];
          recordIds.forEach((_id: number, index: number) => {
            const offset = index * functions.length;
            const record = formatAccountRecord(
              manager.interface.decodeFunctionResult(
                'getRecordByID',
                raws[offset],
              )[0],
            );
            record.contractAddress = manager.address;
            if (isNormal) {
              record.recordUseInfo = formatRecordUseInfo(
                manager.interface.decodeFunctionResult(
                  'getRecordUseInfo',
                  raws[offset + 1],
                )[0],
              );
            }
            if (record.addr.toLowerCase() === address.toLowerCase()) {
              records.push(record);
            }
          });
        }
        if (valid()) {
          // Same page: replace silently, keeping the previous rows until here.
          setPage({
            scope: pageScope,
            records: records.sort((a, b) => b.id - a.id),
            total: searchId ? records.length : count,
            loading: false,
          });
        }
      } catch (cause) {
        if (valid()) {
          setPage((previous) =>
            previous.scope === pageScope
              ? {
                  ...previous,
                  loading: false,
                  error: cause instanceof Error ? cause.message : String(cause),
                }
              : {
                  scope: pageScope,
                  records: [],
                  total: 0,
                  loading: false,
                  error: cause instanceof Error ? cause.message : String(cause),
                },
          );
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [pageScope, blockNumber]);

  const records = useMemo(
    () => (page.scope === pageScope ? page.records : []),
    [page, pageScope],
  );

  return {
    records,
    loading: page.scope !== pageScope || page.loading,
    error: page.scope === pageScope ? page.error : undefined,
    queryId,
    search: {
      value: searchText,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        setSearchText(event.target.value);
        if (!event.target.value.trim()) {
          setQueryId(undefined);
          setCurrent(1);
        }
      },
      onSearch: (value: string) => {
        const id = Number(value);
        if (Number.isSafeInteger(id) && id > 0) {
          setQueryId(id);
          setCurrent(1);
        }
      },
    },
    pagination: {
      total: page.scope === pageScope ? page.total : 0,
      current,
      pageSize,
      pageSizeOptions: [40, 80 /** ,120 */],
      showSizeChanger: true,
      onChange: (nextPage: number, nextSize: number) => {
        setCurrent(nextSize === pageSize ? nextPage : 1);
        setPageSize(nextSize);
      },
    },
  };
}
