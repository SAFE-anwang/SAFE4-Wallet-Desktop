import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import {
  Typography,
  Row,
  Col,
  Progress,
  Table,
  Button,
  Space,
  Alert,
  Divider,
  Input,
} from 'antd';
import { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useAccountManagerContract,
  useMulticallContract,
  useSupernodeStorageContract,
  useSupernodeVoteContract,
} from '../../../hooks/useContracts';
import { formatSupernodeInfo, SupernodeInfo } from '../../../structs/Supernode';
import { ethers } from 'ethers';
import { useWalletsActiveAccount } from '../../../state/wallets/hooks';
import AddressComponent from '../../components/AddressComponent';
import {
  useBlockNumber,
  useSNAddresses,
  useTimestamp,
} from '../../../state/application/hooks';
import { RenderNodeState } from './NodeState';
import {
  AccountRecord,
  formatAccountRecord,
  formatRecordUseInfo,
} from '../../../structs/AccountManager';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../../../state/multicall/CallMulticallAggregate';
import { DateTimeFormat } from '../../../utils/DateUtils';
import { useTranslation } from 'react-i18next';
import { LockOutlined, UnlockOutlined } from '@ant-design/icons';

const { Text } = Typography;

export function toFixedNoRound(number: number, decimalPlaces: number) {
  const str = number.toString();
  const decimalIndex = str.indexOf('.');
  if (decimalIndex === -1) {
    return str;
  }
  const truncatedStr = str.substring(0, decimalIndex + decimalPlaces + 1);
  return parseFloat(truncatedStr).toFixed(decimalPlaces);
}

const Supernode_Page_Size = 5;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function mergePreviousLockRecords(
  next: SupernodeInfo[],
  previous: SupernodeInfo[],
) {
  if (previous.length === 0) {
    return;
  }
  const byLockId = new Map<number, AccountRecord>();
  previous.forEach((info) => {
    const lockID = info.founders[0]?.lockID;
    if (lockID != null && info.accountRecord) {
      byLockId.set(lockID, info.accountRecord);
    }
  });
  if (byLockId.size === 0) {
    return;
  }
  next.forEach((info) => {
    const lockID = info.founders[0]?.lockID;
    const accountRecord = lockID != null ? byLockId.get(lockID) : undefined;
    if (accountRecord) {
      info.accountRecord = accountRecord;
    }
  });
}

export default ({
  selectCallback,
  disabledSNAddresses,
}: {
  selectCallback: (supernodeInfo: SupernodeInfo) => void;
  disabledSNAddresses: string[];
}) => {
  const { t } = useTranslation();
  const blockNumber = useBlockNumber();
  const timestamp = useTimestamp();
  const supernodeStorageContract = useSupernodeStorageContract();
  const supernodeVoteContract = useSupernodeVoteContract();
  const accountManagerContract = useAccountManagerContract();
  const multicallContract = useMulticallContract();
  const activeAccount = useWalletsActiveAccount();
  const [supernodes, setSupernodes] = useState<SupernodeInfo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string>();
  const [refreshToken, setRefreshToken] = useState<number>(0);

  const [queryKey, setQueryKey] = useState<string>();
  const [queryKeyError, setQueryKeyError] = useState<string>();
  const [allVoteNum, setAllVoteNum] = useState<CurrencyAmount>(
    CurrencyAmount.ether(JSBI.BigInt(1)),
  );
  const [pagination, setPagination] = useState<
    | {
        current?: number;
        pageSize?: number;
        total?: number;
      }
    | undefined
  >({ current: 1, pageSize: Supernode_Page_Size });
  const pageKeyRef = useRef<string>();
  const requestIdRef = useRef(0);
  const doSearchRef = useRef<() => void>(() => {});
  const supernodesRef = useRef<SupernodeInfo[]>(supernodes);
  supernodesRef.current = supernodes;
  const snAddresses = useSNAddresses();

  useEffect(() => {
    if (supernodeVoteContract) {
      // 获取总得票
      supernodeVoteContract.callStatic.getAllVoteNum().then((data) => {
        if (!JSBI.EQ(JSBI.BigInt(data), JSBI.BigInt(0))) {
          setAllVoteNum(CurrencyAmount.ether(data));
        }
      });
    }
  }, [supernodeVoteContract, blockNumber]);

  useEffect(() => {
    let cancelled = false;
    if (!supernodeStorageContract || !supernodeVoteContract) {
      return undefined;
    }
    if (queryKey) {
      doSearchRef.current();
      return undefined;
    }
    const applyTotal = (total: number) => {
      if (cancelled) {
        return;
      }
      setPagination((previous) => {
        const pageSize = previous?.pageSize ?? Supernode_Page_Size;
        const current = previous?.current ?? 1;
        const maxPage = Math.max(1, Math.ceil(total / pageSize));
        const nextCurrent = Math.min(current, maxPage);
        if (
          previous &&
          previous.total === total &&
          previous.current === nextCurrent &&
          previous.pageSize === pageSize
        ) {
          return previous;
        }
        return {
          total,
          pageSize,
          current: nextCurrent,
        };
      });
      // Explicit trigger: same-page reloads stay silent.
      setRefreshToken((token) => token + 1);
    };
    const handleError = (error: unknown) => {
      if (!cancelled) {
        setLoading(false);
        setPageError(errorMessage(error));
      }
    };
    // function getNum() external view returns (uint);
    supernodeStorageContract.callStatic
      .getNum()
      .then((data: any) => applyTotal(data.toNumber()))
      .catch(handleError);
    return () => {
      cancelled = true;
    };
  }, [supernodeStorageContract, supernodeVoteContract, blockNumber, queryKey]);

  const fetchCoreInfos = useCallback(
    async (addresses: string[]): Promise<SupernodeInfo[]> => {
      if (
        !supernodeStorageContract ||
        !supernodeVoteContract ||
        !multicallContract
      ) {
        return [];
      }
      const calls: CallMulticallAggregateContractCall[] = [];
      addresses.forEach((address) => {
        calls.push({
          contract: supernodeStorageContract,
          functionName: 'getInfo',
          params: [address],
        });
        calls.push({
          contract: supernodeVoteContract,
          functionName: 'getTotalVoteNum',
          params: [address],
        });
        calls.push({
          contract: supernodeVoteContract,
          functionName: 'getTotalAmount',
          params: [address],
        });
      });
      await SyncCallMulticallAggregate(multicallContract, calls);
      return addresses.map((_, index) => {
        const info = formatSupernodeInfo(calls[index * 3].result);
        info.totalVoteNum = CurrencyAmount.ether(
          JSBI.BigInt(calls[index * 3 + 1].result.toString()),
        );
        info.totalAmount = CurrencyAmount.ether(
          JSBI.BigInt(calls[index * 3 + 2].result.toString()),
        );
        return info;
      });
    },
    [supernodeStorageContract, supernodeVoteContract, multicallContract],
  );

  const fetchLockRecords = useCallback(
    async (infos: SupernodeInfo[]): Promise<void> => {
      if (!accountManagerContract || !multicallContract || infos.length === 0) {
        return;
      }
      const calls: CallMulticallAggregateContractCall[] = [];
      infos.forEach((info) => {
        const lockID = info.founders[0]?.lockID;
        calls.push({
          contract: accountManagerContract,
          functionName: 'getRecordByID',
          params: [lockID],
        });
        calls.push({
          contract: accountManagerContract,
          functionName: 'getRecordUseInfo',
          params: [lockID],
        });
      });
      await SyncCallMulticallAggregate(multicallContract, calls);
      infos.forEach((info, index) => {
        const accountRecord = formatAccountRecord(calls[index * 2].result);
        accountRecord.recordUseInfo = formatRecordUseInfo(
          calls[index * 2 + 1].result,
        );
        info.accountRecord = accountRecord;
      });
    },
    [accountManagerContract, multicallContract],
  );

  const loadPage = useCallback(
    async (addresses: string[], requestId: number, mergePrevious: boolean) => {
      const isCurrent = () => requestId === requestIdRef.current;
      if (addresses.length === 0) {
        if (isCurrent()) {
          setSupernodes([]);
          setLoading(false);
          setPageError(undefined);
        }
        return;
      }
      try {
        const infos = await fetchCoreInfos(addresses);
        if (!isCurrent()) {
          return;
        }
        if (mergePrevious) {
          mergePreviousLockRecords(infos, supernodesRef.current);
        }
        // Render the node data first; lock records are an optional enrichment.
        setSupernodes(infos);
        setLoading(false);
        setPageError(undefined);
        if (accountManagerContract) {
          try {
            await fetchLockRecords(infos);
            if (isCurrent()) {
              setSupernodes([...infos]);
            }
          } catch {
            // Keep the node list and the previous lock records.
          }
        }
      } catch (error) {
        if (isCurrent()) {
          setLoading(false);
          setPageError(errorMessage(error));
        }
      }
    },
    [fetchCoreInfos, fetchLockRecords, accountManagerContract],
  );

  useEffect(() => {
    if (
      !pagination ||
      !supernodeStorageContract ||
      !supernodeVoteContract ||
      !multicallContract
    ) {
      return;
    }
    const { pageSize, current, total } = pagination;
    if (!current || !pageSize) {
      return;
    }
    const pageKey = `all:${activeAccount}:${current}:${pageSize}`;
    const isSamePage = pageKeyRef.current === pageKey;
    if (!isSamePage) {
      // New page / account: this is the only place that clears + spins.
      pageKeyRef.current = pageKey;
      setSupernodes([]);
      setPageError(undefined);
      setLoading(true);
    }
    if (total === undefined) {
      return;
    }
    if (total === 0) {
      requestIdRef.current += 1;
      setSupernodes([]);
      setLoading(false);
      setPageError(undefined);
      return;
    }

    const position = (current - 1) * pageSize;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const handleError = (error: unknown) => {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setPageError(errorMessage(error));
      }
    };
    supernodeStorageContract.callStatic
      .getAll(position, pageSize)
      .then((addresses: any) => loadPage(addresses, requestId, isSamePage))
      .catch(handleError);
  }, [
    pagination,
    refreshToken,
    activeAccount,
    supernodeStorageContract,
    supernodeVoteContract,
    multicallContract,
    loadPage,
  ]);

  const columns: ColumnsType<SupernodeInfo> = [
    {
      title: t('wallet_supernodes_rank'),
      dataIndex: 'id',
      key: '_id',
      render: (id, supernodeInfo: SupernodeInfo) => {
        const { state, accountRecord } = supernodeInfo;
        let locked = true;
        let unlockHeight = accountRecord?.unlockHeight;
        let unlockDateTime = undefined;
        if (unlockHeight) {
          locked = unlockHeight > blockNumber;
          unlockDateTime =
            unlockHeight - blockNumber > 0
              ? DateTimeFormat(
                  ((unlockHeight - blockNumber) * 30 + timestamp) * 1000,
                )
              : undefined;
        }
        const rank = snAddresses
          ? snAddresses.indexOf(supernodeInfo.addr) + 1
          : (pagination && pagination.current && pagination.pageSize
              ? (pagination.current - 1) * pagination.pageSize
              : 0) +
            (supernodes.indexOf(supernodeInfo) + 1);

        return (
          <>
            <Row>
              <Col>{<Text strong>{rank}</Text>}</Col>
            </Row>
            <Row>
              <Col span={24}>
                <Text>{RenderNodeState(state, t)}</Text>
                {locked && (
                  <LockOutlined style={{ float: 'right', marginTop: '4px' }} />
                )}
                {!locked && (
                  <UnlockOutlined
                    style={{ float: 'right', marginTop: '4px' }}
                  />
                )}
              </Col>
            </Row>
          </>
        );
      },
      width: '120px',
    },
    {
      title: t('wallet_supernodes_voted'),
      dataIndex: 'id',
      key: '_id',
      render: (_, supernodeInfo: SupernodeInfo) => {
        const { totalAmount, totalVoteNum } = supernodeInfo;
        const voteObtainedRate = totalVoteNum?.divide(allVoteNum).toFixed(6);
        return (
          <>
            <Row>
              <Col span={12} style={{ textAlign: 'left' }}>
                <Text strong>{totalVoteNum?.toFixed(2)}</Text>
              </Col>
              <Col span={12} style={{ textAlign: 'right' }}>
                <Text type="secondary">[{totalAmount?.toFixed(2)} SAFE]</Text>
              </Col>
            </Row>
            <Row>
              <Progress
                percent={Number(
                  toFixedNoRound(Number(voteObtainedRate) * 100, 1),
                )}
                status={'normal'}
              />
            </Row>
          </>
        );
      },
      width: '170px',
    },
    {
      title: t('wallet_supernodes_name'),
      dataIndex: 'name',
      key: 'name',
      render: (name, supernodeVO: SupernodeInfo) => {
        return (
          <>
            <Row>
              <Col span={24}>
                <Text title={name} strong style={{ width: '170px' }} ellipsis>
                  {name}
                </Text>
              </Col>
              <Col span={24}>
                <Text
                  title={supernodeVO.description}
                  type="secondary"
                  style={{ width: '170px', display: 'block' }}
                  ellipsis
                >
                  {supernodeVO.description}
                </Text>
              </Col>
            </Row>
          </>
        );
      },
      width: '150px',
    },
    {
      title: t('supernode'),
      dataIndex: 'addr',
      key: 'addr',
      render: (addr, supernodeInfo: SupernodeInfo) => {
        const { id, founders, incentivePlan } = supernodeInfo;
        return (
          <>
            <Row>
              <Col span={4}>
                <Text type="secondary">{t('address')}</Text>
              </Col>
              <Col span={20}>
                <Text strong>
                  <AddressComponent address={addr} ellipsis copyable qrcode />
                </Text>
              </Col>
            </Row>
            <Row>
              <Col span={4}>
                <Text type="secondary">ID:</Text>
              </Col>
              <Col span={20}>
                <Text>{id}</Text>
                <Divider type="vertical" />
                <Text type="secondary">投票分红:{incentivePlan.voter}%</Text>
                <Space direction="horizontal" style={{ float: 'right' }}>
                  <Button
                    disabled={disabledSNAddresses.indexOf(addr) >= 0}
                    size="small"
                    type="primary"
                    onClick={() => selectCallback(supernodeInfo)}
                  >
                    确定
                  </Button>
                </Space>
              </Col>
            </Row>
          </>
        );
      },
      width: '240px',
    },
  ];

  const doSearch = useCallback(async () => {
    if (!supernodeStorageContract || !queryKey) {
      return;
    }
    const searchKey = `search:${queryKey}:${activeAccount}`;
    const isSamePage = pageKeyRef.current === searchKey;
    const startRequest = () => {
      // Same search key: keep the current data and refresh silently.
      if (!isSamePage) {
        pageKeyRef.current = searchKey;
        setSupernodes([]);
        setPageError(undefined);
        setLoading(true);
      }
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      return requestId;
    };
    const isCurrent = (requestId: number) => requestId === requestIdRef.current;
    const handleError = (requestId: number, error: unknown) => {
      if (isCurrent(requestId)) {
        setLoading(false);
        setPageError(errorMessage(error));
      }
    };

    if (queryKey.indexOf('0x') == 0) {
      // do query as Address ;
      if (!ethers.utils.isAddress(queryKey)) {
        setQueryKeyError(t('enter_correct') + t('wallet_supernodes_address'));
        return;
      }
      const addr = queryKey;
      const requestId = startRequest();
      try {
        const exist = await supernodeStorageContract.callStatic.exist(addr);
        if (!isCurrent(requestId)) {
          return;
        }
        if (exist) {
          const _supernodeInfo =
            await supernodeStorageContract.callStatic.getInfo(addr);
          if (!isCurrent(requestId)) {
            return;
          }
          setQueryKeyError(undefined);
          setPagination(undefined);
          loadPage([_supernodeInfo.addr], requestId, isSamePage);
        } else {
          pageKeyRef.current = searchKey;
          setSupernodes([]);
          setPagination(undefined);
          setQueryKeyError(t('wallet_supernodes_address') + t('notExist'));
          setLoading(false);
          setPageError(undefined);
        }
      } catch (error) {
        handleError(requestId, error);
      }
      return;
    }

    const id = Number(queryKey);
    if (!id) {
      setQueryKeyError(t('wallet_supernodes_query_invalid'));
      return;
    }
    const requestId = startRequest();
    try {
      const exist = await supernodeStorageContract.callStatic.existID(id);
      if (!isCurrent(requestId)) {
        return;
      }
      if (exist) {
        const _supernodeInfo =
          await supernodeStorageContract.callStatic.getInfoByID(id);
        if (!isCurrent(requestId)) {
          return;
        }
        setQueryKeyError(undefined);
        setPagination(undefined);
        loadPage([_supernodeInfo.addr], requestId, isSamePage);
      } else {
        pageKeyRef.current = searchKey;
        setSupernodes([]);
        setPagination(undefined);
        setQueryKeyError(t('wallet_supernodes_id') + t('notExist'));
        setLoading(false);
        setPageError(undefined);
      }
    } catch (error) {
      handleError(requestId, error);
    }
  }, [supernodeStorageContract, queryKey, activeAccount, loadPage, t]);

  doSearchRef.current = doSearch;

  return (
    <>
      <Row style={{ marginBottom: '20px' }}>
        {
          <>
            <Col span={12}>
              <Input.Search
                size="large"
                placeholder={
                  t('wallet_supernodes_id') +
                  ' | ' +
                  t('wallet_supernodes_address')
                }
                onChange={(event) => {
                  setQueryKeyError(undefined);
                  if (!event.target.value) {
                    setQueryKey(undefined);
                  }
                }}
                onSearch={setQueryKey}
              />
              {queryKeyError && (
                <Alert
                  type="error"
                  showIcon
                  message={queryKeyError}
                  style={{ marginTop: '5px' }}
                />
              )}
            </Col>
          </>
        }
      </Row>

      {pageError && (
        <Alert
          style={{ marginBottom: '16px' }}
          type="error"
          showIcon
          message={pageError}
        />
      )}

      <Table
        loading={loading}
        onChange={(nextPagination) => {
          const { current, pageSize, total } = nextPagination;
          setPagination({
            current,
            pageSize,
            total,
          });
        }}
        dataSource={supernodes}
        columns={columns}
        size="large"
        pagination={pagination}
      />
    </>
  );
};
