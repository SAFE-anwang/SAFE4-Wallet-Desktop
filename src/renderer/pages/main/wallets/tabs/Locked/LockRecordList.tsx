import { useMemo, useRef, useState } from 'react';
import { Button, Card, Radio, Select, Space } from 'antd';
import { AppstoreFilled, HolderOutlined } from '@ant-design/icons';
import { useWeb3React } from '@web3-react/core';
import { useWalletsActiveAccount } from '../../../../../state/wallets/hooks';
import {
  useAccountManagerContract,
  useBatchLockOneCentContract,
  useBatchLockTenCentsContract,
} from '../../../../../hooks/useContracts';
import { AccountRecordRenderType } from './AccountRecordRender';
import AllQueryModeView from './queryModeViews/AllQueryModeView';
import AvailableQueryModeView from './queryModeViews/AvailableQueryModeView';
import ConditionalQueryModeView from './queryModeViews/ConditionalQueryModeView';

export enum LockContractType {
  Normal = 'normal',
  TEN_CENTS = 'ten_cents',
  ONE_CENT = 'one_cent',
}
export enum ListQueryMode {
  All = 'All',
  Available = 'Available',
  Conditional = 'Conditional',
}

export default function LockRecordList() {
  const account = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const normalContract = useAccountManagerContract();
  const tenCents = useBatchLockTenCentsContract();
  const oneCent = useBatchLockOneCentContract();
  const [lockType, setLockType] = useState(LockContractType.Normal);
  const [mode, setMode] = useState(ListQueryMode.All);
  const [renderType, setRenderType] = useState(AccountRecordRenderType.Simple);
  const normal = lockType === LockContractType.Normal;
  const contracts = {
    [LockContractType.Normal]: normalContract,
    [LockContractType.TEN_CENTS]: tenCents,
    [LockContractType.ONE_CENT]: oneCent,
  };
  const contract = contracts[lockType];
  const contractAddress = contract?.address.toLowerCase();
  const identity = useMemo(
    () => ({ account, chainId, provider, contractAddress, lockType }),
    [account, chainId, provider, contractAddress, lockType],
  );
  const previousIdentity = useRef(identity);
  const identityVersion = useRef(0);
  if (previousIdentity.current !== identity) {
    previousIdentity.current = identity;
    identityVersion.current += 1;
  }
  return (
    <Card
      style={{ marginTop: '40px' }}
      title={
        <>
          <Space>
            <Select
              value={lockType}
              style={{ width: 200 }}
              onChange={(value) => {
                setLockType(value);
              }}
              options={[
                {
                  label: <span>普通锁仓</span>,
                  options: [
                    {
                      label: <span>锁仓列表</span>,
                      value: LockContractType.Normal,
                    },
                  ],
                },
                {
                  label: <span>小额锁仓</span>,
                  title: '小额锁仓',
                  options: [
                    {
                      label: <span>[0.1 ~ 1)</span>,
                      value: LockContractType.TEN_CENTS,
                    },
                    {
                      label: <span>[0.01 ~ 0.1)</span>,
                      value: LockContractType.ONE_CENT,
                    },
                  ],
                },
              ]}
            />
            <Radio.Group
              value={mode}
              optionType="button"
              buttonStyle="solid"
              onChange={(event) => setMode(event.target.value)}
              options={[
                { label: '全部', value: ListQueryMode.All },
                { label: '仅显示可提现', value: ListQueryMode.Available },
                {
                  label: '条件筛选',
                  value: ListQueryMode.Conditional,
                },
              ]}
            />
          </Space>
          <Space style={{ float: 'right' }}>
            <Button
              type={
                renderType === AccountRecordRenderType.Simple
                  ? 'primary'
                  : 'dashed'
              }
              icon={<AppstoreFilled />}
              onClick={() => setRenderType(AccountRecordRenderType.Simple)}
            />
            <Button
              type={
                renderType === AccountRecordRenderType.Small
                  ? 'primary'
                  : 'dashed'
              }
              icon={<HolderOutlined />}
              onClick={() => setRenderType(AccountRecordRenderType.Small)}
            />
          </Space>
        </>
      }
    >
      {mode === ListQueryMode.All && (
        <AllQueryModeView
          key={`all-${identityVersion.current}`}
          contract={contract}
          normal={normal}
          renderType={renderType}
        />
      )}
      {mode === ListQueryMode.Available && (
        <AvailableQueryModeView
          key={`available-${identityVersion.current}`}
          contract={contract}
          normal={normal}
          renderType={renderType}
        />
      )}
      {mode === ListQueryMode.Conditional && (
        <ConditionalQueryModeView
          key={`conditional-${identityVersion.current}`}
          contract={contract}
          normal={normal}
          renderType={renderType}
        />
      )}
    </Card>
  );
}
