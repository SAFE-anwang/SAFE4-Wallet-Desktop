import {
  Alert,
  Button,
  Col,
  DatePicker,
  Divider,
  Input,
  Row,
  Space,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import locale from 'antd/es/date-picker/locale/zh_CN';
import 'dayjs/locale/zh-cn';
import { ethers } from 'ethers';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import {
  useTokenBalance,
  useWalletsActiveAccount,
} from '../../../../../../../state/wallets/hooks';
import { GetNextMonth } from '../../../../../../../utils/DateUtils';

const { Text } = Typography;

export interface SRC20BatchLockParams {
  perLockAmount: string;
  lockTimes: number;
  startLockMonth: string;
  periodMonth: number;
  toAddress: string;
}

const disabledDate = (current: any) =>
  current && current < dayjs().endOf('month');

export default function SRC20BatchLockModalInput({
  token,
  goNext,
}: {
  token: Token;
  goNext: (params: SRC20BatchLockParams) => void;
}) {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const balance = useTokenBalance(activeAccount, token);
  const [params, setParams] = useState<SRC20BatchLockParams>({
    perLockAmount: '',
    lockTimes: 36,
    startLockMonth: GetNextMonth(),
    periodMonth: 1,
    toAddress: activeAccount,
  });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const totalRaw = useMemo(() => {
    try {
      return ethers.utils
        .parseUnits(params.perLockAmount || '0', token.decimals)
        .mul(params.lockTimes || 0);
    } catch {
      return undefined;
    }
  }, [params.perLockAmount, params.lockTimes, token.decimals]);

  const totalLockAmount =
    totalRaw !== undefined
      ? ethers.utils.formatUnits(totalRaw, token.decimals)
      : '0';

  const next = () => {
    const nextErrors: Record<string, string | undefined> = {};
    let perAmountRaw: ethers.BigNumber | undefined;
    if (!params.perLockAmount) {
      nextErrors.perLockAmount =
        t('please_enter') + t('wallet_batchLock_eachLockAmount');
    } else {
      try {
        perAmountRaw = ethers.utils.parseUnits(
          params.perLockAmount,
          token.decimals,
        );
        if (perAmountRaw.lte(0)) {
          nextErrors.perLockAmount =
            t('enter_correct') + t('wallet_batchLock_eachLockAmount');
        }
      } catch {
        nextErrors.perLockAmount =
          t('enter_correct') + t('wallet_batchLock_eachLockAmount');
      }
    }
    if (
      !Number.isInteger(params.lockTimes) ||
      params.lockTimes <= 0 ||
      params.lockTimes > 360
    ) {
      nextErrors.lockTimes =
        t('enter_correct') + t('wallet_batchLock_totalLockCount');
    }
    if (!params.startLockMonth) {
      nextErrors.startLockMonth =
        t('please_enter') + t('wallet_batchLock_startMonth');
    }
    if (
      !Number.isInteger(params.periodMonth) ||
      params.periodMonth <= 0 ||
      params.periodMonth > 12
    ) {
      nextErrors.periodMonth =
        t('enter_correct') + t('wallet_batchLock_periodMonth');
    }
    if (!ethers.utils.isAddress(params.toAddress)) {
      nextErrors.toAddress =
        t('enter_correct') + t('wallet_batchLock_lockWalletAddress');
    }
    if (perAmountRaw && balance) {
      try {
        const total = perAmountRaw.mul(params.lockTimes || 0);
        if (total.gt(ethers.BigNumber.from(balance.raw.toString()))) {
          nextErrors.perLockAmount = t('wallet_lock_amountgeavaiable');
        }
      } catch {
        nextErrors.perLockAmount =
          t('enter_correct') + t('wallet_batchLock_eachLockAmount');
      }
    }
    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }
    goNext(params);
  };

  return (
    <div style={{ minHeight: '300px' }}>
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_batchLock_eachLockAmount')}</Text>
          <br />
          <Space.Compact style={{ width: '100%' }}>
            <Input
              size="large"
              value={params.perLockAmount}
              onChange={(event) => {
                setErrors({ ...errors, perLockAmount: undefined });
                setParams({ ...params, perLockAmount: event.target.value });
              }}
              placeholder={t('enter') + t('wallet_batchLock_eachLockAmount')}
              suffix={token.symbol}
            />
          </Space.Compact>
        </Col>
        <Col span={10}>
          <Text style={{ float: 'right' }} strong>
            {t('wallet_current_available')}
          </Text>
          <br />
          <Text
            style={{ float: 'right', fontSize: '18px', lineHeight: '36px' }}
          >
            {balance ? `${balance.toFixed(6)} ${token.symbol}` : '-'}
          </Text>
        </Col>
        {errors.perLockAmount && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.perLockAmount}
            />
          </Col>
        )}
      </Row>
      <br />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_batchLock_totalLockCount')}</Text>
          <br />
          <Input
            value={params.lockTimes}
            size="large"
            suffix={t('times')}
            onChange={(event) => {
              setErrors({ ...errors, lockTimes: undefined });
              setParams({
                ...params,
                lockTimes: Number(event.target.value),
              });
            }}
          />
        </Col>
        {errors.lockTimes && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.lockTimes}
            />
          </Col>
        )}
      </Row>
      <br />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_batchLock_totalLockAmount')}</Text>
          <br />
          <Text strong style={{ fontSize: '18px', lineHeight: '36px' }}>
            {totalLockAmount} {token.symbol}
          </Text>
        </Col>
      </Row>
      <br />
      <Row>
        <Col span={24}>
          <Text strong>{t('wallet_batchLock_lockWalletAddress')}</Text>
          <br />
          <Input
            value={params.toAddress}
            size="large"
            onChange={(event) => {
              setErrors({ ...errors, toAddress: undefined });
              setParams({ ...params, toAddress: event.target.value });
            }}
            placeholder={t('enter') + t('wallet_batchLock_lockWalletAddress')}
          />
        </Col>
        {errors.toAddress && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.toAddress}
            />
          </Col>
        )}
      </Row>
      <Divider />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_batchLock_startMonth')}</Text>
          <br />
          <DatePicker
            value={
              params.startLockMonth ? dayjs(params.startLockMonth) : undefined
            }
            disabledDate={disabledDate}
            size="large"
            style={{ width: '100%' }}
            picker="month"
            format="YYYY-MM"
            locale={locale}
            onChange={(value) => {
              if (value) {
                setErrors({ ...errors, startLockMonth: undefined });
                setParams({
                  ...params,
                  startLockMonth: value.format('YYYY-MM'),
                });
              }
            }}
          />
        </Col>
        {errors.startLockMonth && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.startLockMonth}
            />
          </Col>
        )}
      </Row>
      <br />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_batchLock_periodMonth')}</Text>
          <br />
          <Input
            value={params.periodMonth}
            size="large"
            suffix={t('months')}
            onChange={(event) => {
              setErrors({ ...errors, periodMonth: undefined });
              setParams({
                ...params,
                periodMonth: Number(event.target.value),
              });
            }}
          />
        </Col>
        {errors.periodMonth && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.periodMonth}
            />
          </Col>
        )}
      </Row>
      <Row style={{ marginTop: '10px' }}>
        <Col span={24}>
          <Alert
            type="warning"
            message={
              <>
                <div>
                  {t('wallet_src20_lock_batch_desc0', {
                    startLockMonth: params.startLockMonth,
                    periodMonth: params.periodMonth,
                    perLockAmount: params.perLockAmount || '0',
                    symbol: token.symbol,
                  })}
                </div>
                <div>
                  {t('wallet_src20_lock_batch_desc1', {
                    lockTimes: params.lockTimes,
                    totalLockAmount,
                    symbol: token.symbol,
                  })}
                </div>
              </>
            }
          />
        </Col>
      </Row>
      <Divider />
      <Row style={{ width: '100%', textAlign: 'right' }}>
        <Col span={24}>
          <Button type="primary" style={{ float: 'right' }} onClick={next}>
            {t('next')}
          </Button>
        </Col>
      </Row>
    </div>
  );
}
