import { Alert, Button, Col, Input, Row, Space, Typography } from 'antd';
import { ethers } from 'ethers';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import {
  useTokenBalance,
  useWalletsActiveAccount,
} from '../../../../../../../state/wallets/hooks';

const { Text } = Typography;

export interface SRC20LockParams {
  amount: string;
  lockDay: number;
}

export default function SRC20LockModalInput({
  token,
  goNext,
}: {
  token: Token;
  goNext: (params: SRC20LockParams) => void;
}) {
  const { t } = useTranslation();
  const activeAccount = useWalletsActiveAccount();
  const balance = useTokenBalance(activeAccount, token);
  const [amount, setAmount] = useState('');
  const [lockDay, setLockDay] = useState('');
  const [errors, setErrors] = useState<{
    amount?: string;
    lockDay?: string;
  }>({});

  const next = useCallback(() => {
    const nextErrors: { amount?: string; lockDay?: string } = {};
    let amountRaw: ethers.BigNumber | undefined;
    if (!amount) {
      nextErrors.amount = t('please_enter') + t('wallet_lock_amount');
    } else {
      try {
        amountRaw = ethers.utils.parseUnits(amount, token.decimals);
      } catch {
        nextErrors.amount = t('enter_correct') + t('wallet_lock_amount');
      }
    }
    if (amountRaw) {
      if (amountRaw.lte(0)) {
        nextErrors.amount = t('enter_correct') + t('wallet_lock_amount');
      }
      if (
        balance &&
        amountRaw.gt(ethers.BigNumber.from(balance.raw.toString()))
      ) {
        nextErrors.amount = t('wallet_lock_amountgeavaiable');
      }
    }
    const day = Number(lockDay);
    if (!lockDay) {
      nextErrors.lockDay = t('please_enter') + t('wallet_lock_lockday');
    } else if (!Number.isInteger(day) || day <= 0 || day > 3666) {
      nextErrors.lockDay = t('enter_correct') + t('wallet_lock_lockday');
    }
    if (nextErrors.amount || nextErrors.lockDay) {
      setErrors(nextErrors);
      return;
    }
    goNext({ amount, lockDay: day });
  }, [amount, lockDay, balance, goNext, t, token.decimals]);

  return (
    <div style={{ minHeight: '300px' }}>
      <Alert
        showIcon
        type="info"
        message={t('wallet_src20_lock_tip0', { symbol: token.symbol })}
      />
      <br />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_lock_amount')}</Text>
          <br />
          <Space.Compact style={{ width: '100%' }}>
            <Input
              size="large"
              value={amount}
              onChange={(event) => {
                setErrors({ ...errors, amount: undefined });
                setAmount(event.target.value);
              }}
              placeholder={t('enter') + t('wallet_lock_amount')}
              suffix={token.symbol}
            />
            <Button
              size="large"
              onClick={() => {
                setErrors({ ...errors, amount: undefined });
                setAmount(balance?.toExact() ?? '');
              }}
            >
              {t('wallet_send_max')}
            </Button>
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
        {errors.amount && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.amount}
            />
          </Col>
        )}
      </Row>
      <br />
      <Row>
        <Col span={14}>
          <Text strong>{t('wallet_lock_lockday')}</Text>
          <br />
          <Input
            size="large"
            value={lockDay}
            onChange={(event) => {
              setErrors({ ...errors, lockDay: undefined });
              setLockDay(event.target.value);
            }}
            placeholder={t('enter') + t('wallet_lock_lockday')}
            suffix={t('days')}
          />
        </Col>
        {errors.lockDay && (
          <Col span={24}>
            <Alert
              style={{ marginTop: '5px' }}
              type="error"
              showIcon
              message={errors.lockDay}
            />
          </Col>
        )}
      </Row>
      <br />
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
