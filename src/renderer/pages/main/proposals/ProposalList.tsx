import { Alert, Badge, Button, Col, Input, Row, Table, Typography } from "antd";
import { ColumnsType } from "antd/es/table";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useMulticallContract, useProposalContract } from "../../../hooks/useContracts"
import { applicationControlVoteProposal } from "../../../state/application/action";
import { useTimestamp } from "../../../state/application/hooks";
import { useWalletsActiveAccount } from "../../../state/wallets/hooks";
import { formatProposalInfo, ProposalInfo } from "../../../structs/Proposal";
import { DateTimeFormat } from "../../../utils/DateUtils";
import AddressComponent from "../../components/AddressComponent";
import { useUnreadProposalIds } from "../../../state/proposals/hooks";
import {
  CallMulticallAggregateContractCall,
  SyncCallMulticallAggregate,
} from "../../../state/multicall/CallMulticallAggregate";

const { Text } = Typography;
const Proposals_Page_Size = 10;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const RenderProposalState = (state: number, startPayTime: number, latestBlockTimestamp: number, t?: any) => {
  switch (state) {
    case 0:
      if (latestBlockTimestamp >= startPayTime) {
        return <Badge status="default" text={<Text style={{ color: "#00000040" }}>{t ? t("wallet_proposals_state_invalid") : "失效"}</Text>} />
      }
      return <Badge status="processing" text={t ? t("wallet_proposals_state_voting") : "正在投票"} />
    case 1:
      return <Badge status="success" text={<Text strong type="success">{t ? t("wallet_proposals_state_pass") : "通过"}</Text>} />
    case 2:
      return <Badge status="error" text={t ? t("wallet_proposals_state_rejected") : "未通过"} />
    default:
      return <Badge status="default" text={<Text style={{ color: "#00000040" }}>{t ? t("wallet_proposals_state_invalid") : "失效"}</Text>} />
  }
}

export const RenderTextColor = (state: number, startPayTime: number, latestBlockTimestamp: number) => {
  switch (state) {
    case 0:
      if (latestBlockTimestamp >= startPayTime) {
        return "#00000040"
      }
      return ""
    case 1:
      return ""
    case 2:
      return ""
    default:
      return ""
  }
}

export default ({
  queryMyProposals
}: {
  queryMyProposals?: boolean
}) => {
  const { t } = useTranslation();
  const proposalContract = useProposalContract();
  const activeAccount = useWalletsActiveAccount();
  const multicallContract = useMulticallContract();
  const timestamp = useTimestamp();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [proposalInfos, setProposalInfos] = useState<ProposalInfo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string>();
  const [refreshToken, setRefreshToken] = useState<number>(0);
  const [queryKey, setQueryKey] = useState<string>();
  const [queryKeyError, setQueryKeyError] = useState<string>();

  const [pagination, setPagination] = useState<
    | {
        total: number | undefined;
        pageSize: number | undefined;
        current: number | undefined;
        pageSizeOptions: [];
      }
    | undefined
  >({
    total: undefined,
    pageSize: Proposals_Page_Size,
    current: 1,
    pageSizeOptions: [],
  });
  const pageKeyRef = useRef<string>();
  const requestIdRef = useRef(0);
  const doSearchRef = useRef<() => void>(() => {});
  const unreadProposalIds = useUnreadProposalIds();

  useEffect(() => {
    let cancelled = false;
    if (!proposalContract) {
      return undefined;
    }
    if (queryKey && !queryMyProposals) {
      doSearchRef.current();
      return undefined;
    }
    const applyTotal = (total: number) => {
      if (cancelled) {
        return;
      }
      setPagination((previous) => {
        const pageSize = previous?.pageSize ?? Proposals_Page_Size;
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
          pageSizeOptions: [],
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
    if (queryMyProposals) {
      // function getMineNum() external view returns (uint);
      proposalContract.callStatic
        .getMineNum(activeAccount)
        .then((data: any) => applyTotal(data.toNumber()))
        .catch(handleError);
    } else {
      // function getNum() external view returns (uint);
      proposalContract.callStatic
        .getNum()
        .then((data: any) => applyTotal(data.toNumber()))
        .catch(handleError);
    }
    return () => {
      cancelled = true;
    };
  }, [
    proposalContract,
    activeAccount,
    timestamp,
    queryKey,
    queryMyProposals,
  ]);

  const fetchProposalInfos = useCallback(
    async (ids: any[]): Promise<ProposalInfo[]> => {
      if (!proposalContract || !multicallContract) {
        return [];
      }
      const proposalIds = ids
        .map((id) => id.toNumber())
        .sort((id0: number, id1: number) => id1 - id0);
      const calls: CallMulticallAggregateContractCall[] = proposalIds.map(
        (proposalId: number) => ({
          contract: proposalContract,
          functionName: 'getInfo',
          params: [proposalId],
        }),
      );
      await SyncCallMulticallAggregate(multicallContract, calls);
      return calls.map((call) => formatProposalInfo(call.result));
    },
    [proposalContract, multicallContract],
  );

  const loadPage = useCallback(
    async (ids: any[], requestId: number) => {
      const isCurrent = () => requestId === requestIdRef.current;
      if (ids.length === 0) {
        if (isCurrent()) {
          setProposalInfos([]);
          setLoading(false);
          setPageError(undefined);
        }
        return;
      }
      try {
        const infos = await fetchProposalInfos(ids);
        if (!isCurrent()) {
          return;
        }
        setProposalInfos(infos);
        setLoading(false);
        setPageError(undefined);
      } catch (error) {
        if (isCurrent()) {
          setLoading(false);
          setPageError(errorMessage(error));
        }
      }
    },
    [fetchProposalInfos],
  );

  useEffect(() => {
    if (!pagination || !proposalContract || !multicallContract) {
      return;
    }
    const { pageSize, current, total } = pagination;
    if (!current || !pageSize) {
      return;
    }
    const pageKey = `${
      queryMyProposals ? 'my' : 'all'
    }:${activeAccount}:${current}:${pageSize}`;
    const isSamePage = pageKeyRef.current === pageKey;
    if (!isSamePage) {
      // New page / tab / account: this is the only place that clears + spins.
      pageKeyRef.current = pageKey;
      setProposalInfos([]);
      setPageError(undefined);
      setLoading(true);
    }
    if (total === undefined) {
      // Total is still loading; the count effect will bump refreshToken.
      return;
    }
    if (total === 0) {
      requestIdRef.current += 1;
      setProposalInfos([]);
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
    const idsCall = queryMyProposals
      ? proposalContract.callStatic.getMines(activeAccount, position, offset)
      : proposalContract.callStatic.getAll(position, offset);
    idsCall
      .then((ids: any) => loadPage(ids, requestId))
      .catch(handleError);
  }, [
    pagination,
    refreshToken,
    activeAccount,
    proposalContract,
    multicallContract,
    loadPage,
    queryMyProposals,
  ]);

  const columns: ColumnsType<ProposalInfo> = [
    {
      title: "ID",
      dataIndex: 'id',
      key: '_id',
      render: (id, proposalInfo) => {
        return <>
          <Row>
            <Col>
              <Text strong style={{ color: RenderTextColor(proposalInfo.state, proposalInfo.startPayTime, timestamp) }}>{id}</Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_state"),
      dataIndex: 'state',
      key: 'state',
      render: (state, proposalInfo: ProposalInfo) => {
        return <>
          <Row>
            <Col span={24}>
              {RenderProposalState(state, proposalInfo.startPayTime, timestamp, t)}
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_creator"),
      dataIndex: 'creator',
      key: 'creator',
      render: (creator, proposalInfo) => {
        return <>
          <Row>
            <Col span={24}>
              <Text strong style={{ color: RenderTextColor(proposalInfo.state, proposalInfo.startPayTime, timestamp) }} >
                <AddressComponent address={creator} ellipsis copyable qrcode />
              </Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_title"),
      dataIndex: 'title',
      key: 'title',
      render: (title, proposalInfo) => {
        return <>
          <Row>
            <Col span={24}>
              {
                unreadProposalIds && unreadProposalIds.indexOf(proposalInfo.id) > -1 ?
                  <Badge style={{ marginRight: "3px" }} dot>
                    <Text strong ellipsis italic style={{ width: "120px", color: "blue" }}>
                      {title}
                    </Text>
                  </Badge>
                  :
                  <Text strong ellipsis style={{ width: "120px", color: RenderTextColor(proposalInfo.state, proposalInfo.startPayTime, timestamp) }}>
                    {title}
                  </Text>
              }
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_payAmount"),
      dataIndex: 'payAmount',
      key: 'payAmount',
      render: (payAmount, proposalInfo) => {
        return <>
          <Row>
            <Col span={24}>
              <Text strong style={{ color: RenderTextColor(proposalInfo.state, proposalInfo.startPayTime, timestamp) }}>
                {payAmount.toFixed(2)} SAFE
              </Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_endtime"),
      dataIndex: 'startPayTime',
      key: 'startPayTime',
      render: (startPayTime, proposalInfo) => {
        return <>
          <Row>
            <Col span={24}>
              <Text strong style={{ color: RenderTextColor(proposalInfo.state, proposalInfo.startPayTime, timestamp) }}>
                {DateTimeFormat(startPayTime * 1000)}
              </Text>
            </Col>
          </Row>
        </>
      },
    },
    {
      title: t("wallet_proposals_operation"),
      dataIndex: 'id',
      key: '_id',
      render: (id) => {
        return <>
          <Row>
            <Col span={24}>
              <Button onClick={() => {
                dispatch(applicationControlVoteProposal(id))
                navigate("/main/proposals/vote")
              }}>{t("view")}</Button>
            </Col>
          </Row>
        </>
      },
    },
  ];

  const doSearch = useCallback(async () => {
    if (!proposalContract || !queryKey) {
      return;
    }
    const searchKey = `search:${queryKey}:${activeAccount}`;
    const isSamePage = pageKeyRef.current === searchKey;
    const startRequest = () => {
      // Same search key: keep the current data and refresh silently.
      if (!isSamePage) {
        pageKeyRef.current = searchKey;
        setProposalInfos([]);
        setPageError(undefined);
        setLoading(true);
      }
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      return requestId;
    };
    const id = Number(queryKey);
    if (!id || id <= 0) {
      setQueryKeyError(t('enter_correct') + t('wallet_proposals_id'));
      return;
    }
    const requestId = startRequest();
    try {
      const raw = await proposalContract.callStatic.getInfo(id);
      if (requestId !== requestIdRef.current) {
        return;
      }
      const proposalInfo = formatProposalInfo(raw);
      if (id === proposalInfo.id) {
        setProposalInfos([proposalInfo]);
        setPagination(undefined);
        setLoading(false);
        setPageError(undefined);
        setQueryKeyError(undefined);
      } else {
        setProposalInfos([]);
        setPagination(undefined);
        setQueryKeyError(t('wallet_proposals_id') + ' ' + t('notExist'));
        setLoading(false);
        setPageError(undefined);
      }
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setPageError(errorMessage(error));
      }
    }
  }, [proposalContract, queryKey, activeAccount, t]);

  doSearchRef.current = doSearch;


  return <>

    {
      !queryMyProposals &&
      <Row style={{ marginBottom: "20px" }}>
        <Col span={12}>
          <Input.Search size='large' placeholder={t("enter") + t("wallet_proposals_id")} onChange={(event) => {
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
        current, pageSize, total,
        pageSizeOptions: []
      })
    }} dataSource={proposalInfos} columns={columns} size="large" pagination={pagination} />

  </>

}
