


import { Typography, Button, Row, Col, Modal, Space, Alert, Input, Checkbox } from 'antd';
import { useAccountManagerContract, useMasternodeStorageContract, useMulticallContract } from '../../../hooks/useContracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MasternodeInfo, formatMasternode } from '../../../structs/Masternode';
import Table, { ColumnsType } from 'antd/es/table';
import { CurrencyAmount, JSBI } from '@uniswap/sdk';
import { ethers } from 'ethers';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { applicationControlAppendMasternode, applicationControlUpdateEditMasternodeId } from '../../../state/application/action';
import { useWalletsActiveAccount, useWalletsActiveWallet } from '../../../state/wallets/hooks';
import { RenderNodeState } from '../supernodes/NodeState';
import AddressComponent from '../../components/AddressComponent';
import { Safe4_Business_Config } from '../../../config';
import { useBlockNumber, useTimestamp } from '../../../state/application/hooks';
import Masternode from './Masternode';
import useAddrNodeInfo from '../../../hooks/useAddrIsNode';
import { useTranslation } from 'react-i18next';
import { AccountRecord, formatAccountRecord, formatRecordUseInfo } from '../../../structs/AccountManager';
import { DateTimeFormat } from '../../../utils/DateUtils';
import { LockOutlined, UnlockOutlined } from '@ant-design/icons';
import BatchSyncNodeModal from './BatchSyncNodeModal';
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from '../../../state/multicall/CallMulticallAggregate';

const { Text, Link } = Typography;
const Masternodes_Page_Size = 10;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Lock records are an optional enrichment: keep the previous record when a
// refresh cannot reload it, so the table does not flicker.
function mergePreviousLockRecords(
  next: MasternodeInfo[],
  previous: MasternodeInfo[],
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
  queryMyMasternodes,
  queryJoinMasternodes
}: {
  queryMyMasternodes: boolean,
  queryJoinMasternodes: boolean,
}) => {

  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const timestamp = useTimestamp();
  const accountManagerContract = useAccountManagerContract();
  const multicallContract = useMulticallContract();
  const masternodeStorageContract = useMasternodeStorageContract();
  const [loading, setLoading] = useState<boolean>(true);
  const [masternodes, setMasternodes] = useState<MasternodeInfo[]>([]);
  const [pageError, setPageError] = useState<string>();
  const [refreshToken, setRefreshToken] = useState<number>(0);
  const [openMasternodeModal, setOpenMasternodeModal] = useState<boolean>(false);
  const [openMasternodeInfo, setOpenMasternodeInfo] = useState<MasternodeInfo>();

  const [queryKey, setQueryKey] = useState<string>();
  const [queryKeyError, setQueryKeyError] = useState<string>();

  const [pagination, setPagination] = useState<
    | {
        total: number | undefined;
        pageSize: number | undefined;
        current: number | undefined;
      }
    | undefined
  >({ current: 1, pageSize: Masternodes_Page_Size, total: undefined });
  const pageKeyRef = useRef<string>();
  const requestIdRef = useRef(0);
  const doSearchRef = useRef<() => void>(() => {});
  const masternodesRef = useRef<MasternodeInfo[]>(masternodes);
  masternodesRef.current = masternodes;

  const activeAccount = useWalletsActiveAccount();
  const blockNumber = useBlockNumber();
  const addrNodeInfo = useAddrNodeInfo(activeAccount);
  useEffect(() => {
    let cancelled = false;
    if (!masternodeStorageContract) {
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
        const pageSize = previous?.pageSize ?? Masternodes_Page_Size;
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
    if (queryMyMasternodes) {
      // getAddrNum4Creator
      masternodeStorageContract.callStatic
        .getAddrNum4Creator(activeAccount)
        .then((data: any) => applyTotal(data.toNumber()))
        .catch(handleError);
    } else if (queryJoinMasternodes) {
      masternodeStorageContract.callStatic
        .getAddrNum4Partner(activeAccount)
        .then((data: any) => applyTotal(data.toNumber()))
        .catch(handleError);
    } else {
      // function getNum() external view returns (uint);
      masternodeStorageContract.callStatic
        .getNum()
        .then((data: any) => applyTotal(data.toNumber()))
        .catch(handleError);
    }
    return () => {
      cancelled = true;
    };
  }, [
    masternodeStorageContract,
    activeAccount,
    blockNumber,
    queryKey,
    queryMyMasternodes,
    queryJoinMasternodes,
  ]);

  const [checkedMNIds, setCheckedMNIds] = useState<number[]>([]);

  const fetchCoreMasternodes = useCallback(
    async (addresses: string[]): Promise<MasternodeInfo[]> => {
      if (!masternodeStorageContract || !multicallContract) {
        return [];
      }
      const calls: CallMulticallAggregateContractCall[] = addresses.map(
        (address) => ({
          contract: masternodeStorageContract,
          functionName: 'getInfo',
          params: [address],
        }),
      );
      await SyncCallMulticallAggregate(multicallContract, calls);
      const infos = calls.map((call) => formatMasternode(call.result));
      let filtered = infos;
      if (queryMyMasternodes) {
        filtered = infos.filter(
          (masternode) => masternode.creator == activeAccount,
        );
      } else if (queryJoinMasternodes) {
        // JOIN means "masternodes I joined", so the creator row is excluded.
        filtered = infos.filter(
          (masternode) =>
            masternode.founders.map((founder) => founder.addr).indexOf(activeAccount) > 0,
        );
      }
      return [...filtered].sort((m0, m1) => m1.id - m0.id);
    },
    [
      masternodeStorageContract,
      multicallContract,
      queryMyMasternodes,
      queryJoinMasternodes,
      activeAccount,
    ],
  );

  const fetchLockRecords = useCallback(
    async (infos: MasternodeInfo[]): Promise<void> => {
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
    async (
      addresses: string[],
      requestId: number,
      mergePrevious: boolean,
    ) => {
      const isCurrent = () => requestId === requestIdRef.current;
      if (addresses.length === 0) {
        if (isCurrent()) {
          setMasternodes([]);
          setLoading(false);
          setPageError(undefined);
        }
        return;
      }
      try {
        const core = await fetchCoreMasternodes(addresses);
        if (!isCurrent()) {
          return;
        }
        if (mergePrevious) {
          mergePreviousLockRecords(core, masternodesRef.current);
        }
        // Render the node data first; lock records are an optional enrichment.
        setMasternodes(core);
        setLoading(false);
        setPageError(undefined);
        if (accountManagerContract) {
          try {
            await fetchLockRecords(core);
            if (isCurrent()) {
              setMasternodes([...core]);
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
    [fetchCoreMasternodes, fetchLockRecords, accountManagerContract],
  );

  useEffect(() => {
    if (
      !pagination ||
      !masternodeStorageContract ||
      !multicallContract
    ) {
      return;
    }
    const { pageSize, current, total } = pagination;
    if (!current || !pageSize) {
      return;
    }
    let queryType = 'all';
    if (queryMyMasternodes) {
      queryType = 'my';
    } else if (queryJoinMasternodes) {
      queryType = 'join';
    }
    const pageKey = `${queryType}:${activeAccount}:${current}:${pageSize}`;
    const isSamePage = pageKeyRef.current === pageKey;
    if (!isSamePage) {
      // New page / tab / account: this is the only place that clears + spins.
      pageKeyRef.current = pageKey;
      setMasternodes([]);
      setPageError(undefined);
      setLoading(true);
    }
    if (total === undefined) {
      // Total is still loading; the count effect will bump refreshToken.
      return;
    }
    if (total === 0) {
      requestIdRef.current += 1;
      setMasternodes([]);
      setLoading(false);
      setPageError(undefined);
      return;
    }

    // Reverse window keeps the newest IDs on the first page.
    const position = Math.max(0, total - pageSize * current);
    const offset = pageSize + Math.min(0, total - pageSize * current);
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const handleError = (error: unknown) => {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setPageError(errorMessage(error));
      }
    };
    if (queryMyMasternodes) {
      masternodeStorageContract.callStatic
        .getAddrs4Creator(activeAccount, position, offset)
        .then((addresses: any) => loadPage(addresses, requestId, isSamePage))
        .catch(handleError);
    } else if (queryJoinMasternodes) {
      masternodeStorageContract.callStatic
        .getAddrs4Partner(activeAccount, position, offset)
        .then((addresses: any) => loadPage(addresses, requestId, isSamePage))
        .catch(handleError);
    } else {
      masternodeStorageContract.callStatic
        .getAll(position, offset)
        .then((addresses: any) => loadPage(addresses, requestId, isSamePage))
        .catch(handleError);
    }
  }, [
    pagination,
    refreshToken,
    activeAccount,
    masternodeStorageContract,
    multicallContract,
    loadPage,
    queryMyMasternodes,
    queryJoinMasternodes,
  ]);

  const columns: ColumnsType<MasternodeInfo> = [
    {
      title: t("wallet_masternodes_state"),
      dataIndex: 'state',
      key: 'state',
      render: (state, masternodeInfo) => {
        const { accountRecord } = masternodeInfo;
        let locked = true;
        let unlockHeight = accountRecord?.unlockHeight;
        let unlockDateTime = undefined;
        if (unlockHeight) {
          locked = unlockHeight > blockNumber;
          unlockDateTime = unlockHeight - blockNumber > 0 ? DateTimeFormat(((unlockHeight - blockNumber) * 30 + timestamp) * 1000) : undefined;
        }
        return <>
          <Row>
            <Col span={24}>
              {RenderNodeState(state, t)}
              {
                locked && <LockOutlined style={{ float: "right", marginTop: "4px" }} />
              }
              {
                !locked && <UnlockOutlined style={{ float: "right", marginTop: "4px", color: "#9c9c9c", fontSize: "18px" }} />
              }
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_masternodes_id"),
      dataIndex: 'id',
      key: '_id',
      render: (id) => {
        return <>
          <Row>
            <Col>
              <Text strong>{id}</Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_masternodes_address"),
      dataIndex: 'addr',
      key: 'addr',
      render: (addr) => {
        return <>
          <Row>
            <Col span={24}>
              <Text strong>
                <AddressComponent address={addr} qrcode copyable />
              </Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: "IP",
      dataIndex: 'enode',
      key: 'enode',
      render: (enode) => {
        const IP_MATCH = enode.match(/@([\d.]+):\d+/);
        const IP = IP_MATCH ? IP_MATCH[1] : null;
        return <>
          <Row>
            <Col span={24}>
              <Text strong>
                {IP}
              </Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_masternodes_stake"),
      dataIndex: 'id',
      key: '_id2',
      width: "300px",
      render: (id, masternodeInfo: MasternodeInfo) => {
        const amount = masternodeInfo.founders.reduce<CurrencyAmount>(
          (amount, memberInfo) => amount.add(memberInfo.amount),
          CurrencyAmount.ether(JSBI.BigInt(0))
        )
        const masternodeTarget = CurrencyAmount.ether(ethers.utils.parseEther(Safe4_Business_Config.Masternode.Create.LockAmount + "").toBigInt());
        const couldAddPartner = masternodeTarget.greaterThan(amount) && (addrNodeInfo && !addrNodeInfo.isNode);
        return <>
          <Row>
            <Col span={12}>
              {amount.toFixed(2)} SAFE
            </Col>
            <Col span={12}>
              <Space direction='horizontal' style={{ float: "right" }}>
                <Button size='small' style={{ float: "right" }}
                  type={couldAddPartner ? "primary" : "default"}
                  onClick={() => {
                    if (couldAddPartner) {
                      dispatch(applicationControlAppendMasternode(masternodeInfo.addr))
                      navigate("/main/masternodes/append")
                    } else {
                      setOpenMasternodeInfo(masternodeInfo);
                      setOpenMasternodeModal(true);
                    }
                  }}>
                  {couldAddPartner ? t("join") : t("view")}
                </Button>
                {
                  queryMyMasternodes &&
                  <>
                    <Button type={masternodeInfo.state != 1 ? "primary" : "default"} size='small' style={{ float: "right" }}
                      onClick={() => {
                        dispatch(applicationControlUpdateEditMasternodeId(masternodeInfo.id));
                        navigate("/main/masternodes/selectSyncMode")
                      }}>
                      {t("sync")}
                    </Button>
                    <Checkbox
                      checked={checkedMNIds.includes(masternodeInfo.id)}
                      style={{ float: "right" }} onChange={() => {
                        setCheckedMNIds((current) =>
                          current.includes(masternodeInfo.id)
                            ? current.filter((id) => id != masternodeInfo.id)
                            : [...current, masternodeInfo.id],
                        );
                      }} />
                  </>
                }
              </Space>
            </Col>
          </Row>
        </>
      },
    },
  ];

  const doSearch = useCallback(async () => {
    if (!masternodeStorageContract || !queryKey) {
      return;
    }
    const searchKey = `search:${queryKey}:${activeAccount}`;
    const isSamePage = pageKeyRef.current === searchKey;
    const startRequest = () => {
      // Same search key: keep the current data and refresh silently.
      if (!isSamePage) {
        pageKeyRef.current = searchKey;
        setMasternodes([]);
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
        setQueryKeyError(t('enter_correct') + t('wallet_masternodes_address'));
        return;
      }
      const addr = queryKey;
      const requestId = startRequest();
      try {
        const exist = await masternodeStorageContract.callStatic.exist(addr);
        if (!isCurrent(requestId)) {
          return;
        }
        if (exist) {
          const _masternodeInfo =
            await masternodeStorageContract.callStatic.getInfo(addr);
          if (!isCurrent(requestId)) {
            return;
          }
          setQueryKeyError(undefined);
          setPagination(undefined);
          loadPage([_masternodeInfo.addr], requestId, isSamePage);
        } else {
          pageKeyRef.current = searchKey;
          setMasternodes([]);
          setPagination(undefined);
          setQueryKeyError(t('wallet_masternodes_address') + t('notExist'));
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
      setQueryKeyError(t('wallet_masternodes_query_invalid'));
      return;
    }
    const requestId = startRequest();
    try {
      const exist = await masternodeStorageContract.callStatic.existID(id);
      if (!isCurrent(requestId)) {
        return;
      }
      if (exist) {
        const _masternodeInfo =
          await masternodeStorageContract.callStatic.getInfoByID(id);
        if (!isCurrent(requestId)) {
          return;
        }
        setQueryKeyError(undefined);
        setPagination(undefined);
        loadPage([_masternodeInfo.addr], requestId, isSamePage);
      } else {
        pageKeyRef.current = searchKey;
        setMasternodes([]);
        setPagination(undefined);
        setQueryKeyError(t('wallet_masternodes_id') + t('notExist'));
        setLoading(false);
        setPageError(undefined);
      }
    } catch (error) {
      handleError(requestId, error);
    }
  }, [
    masternodeStorageContract,
    queryKey,
    activeAccount,
    loadPage,
    t,
  ]);

  doSearchRef.current = doSearch;
  const [openBatchNodeModal, setOpenBatchNodeModal] = useState(false);

  const hasMnemonic = useWalletsActiveWallet()?.path != undefined;

  useEffect(() => {
    setCheckedMNIds([]);
  }, [activeAccount])

  return <>
    {
      <Row style={{ marginBottom: "20px" }}>
        <Col span={12}>
          <Input.Search size='large' placeholder={`${t("wallet_masternodes_id")} | ${t("wallet_masternodes_address")}`} onChange={(event) => {
            setQueryKeyError(undefined);
            if (!event.target.value) {
              setQueryKey(undefined);
            }
          }} onSearch={setQueryKey} />
          {
            queryKeyError &&
            <Alert type='error' showIcon message={queryKeyError} style={{ marginTop: "5px" }} />
          }
        </Col>
        <Col span={12} style={{ textAlign: "right" }}>
          <Space>
            {
              checkedMNIds && checkedMNIds.length > 0 && <>
                <Link onClick={() => { setCheckedMNIds([]) }}>(已选 {checkedMNIds.length} 个主节点)</Link>
              </>
            }
            {
              queryMyMasternodes && <Button disabled={!((masternodes && masternodes.length > 0) && hasMnemonic)} onClick={() => setOpenBatchNodeModal(true)}>批量同步</Button>
            }
          </Space>
        </Col>
      </Row>
    }
    {
      queryMyMasternodes && <Row style={{ marginBottom: "20px" }}>
        <Col span={24}>
          <Alert type='info' message={<>
            <Text>{t("wallet_masternodes_mytip0")}</Text><br />
            <Text>{t("wallet_masternodes_mytip1")} <Text strong>{t("sync")}</Text>,{t("wallet_masternodes_mytip2")}</Text><br />
            <Text strong>{t("wallet_masternodes_my_tip3")}</Text><br />
          </>} />
        </Col>
      </Row>
    }
    {pageError && (
      <Alert
        style={{ marginBottom: '16px' }}
        type='error'
        showIcon
        message={pageError}
      />
    )}

    <Table loading={loading} onChange={(nextPagination) => {
      const { current, pageSize, total } = nextPagination;
      setPagination({
        current, pageSize, total
      })
    }} dataSource={masternodes} columns={columns} size="large" pagination={pagination} />

    <Modal destroyOnClose open={openMasternodeModal} width={1100} footer={null} closable onCancel={() => {
      setOpenMasternodeInfo(undefined);
      setOpenMasternodeModal(false);
    }}>
      {
        openMasternodeInfo && <Masternode masternodeInfo={openMasternodeInfo} />
      }
    </Modal>
    {
      openBatchNodeModal && <BatchSyncNodeModal
        openBatchNodeModal={openBatchNodeModal}
        setOpenBatchNodeModal={setOpenBatchNodeModal}
        checkedMNIds={checkedMNIds}
      />
    }
  </>
}
