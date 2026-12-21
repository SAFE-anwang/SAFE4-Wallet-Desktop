import { Modal, Tabs } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Token } from '@uniswap/sdk';
import SRC20LockModalInput, { SRC20LockParams } from './SRC20LockModal-Input';
import SRC20LockModalConfirm from './SRC20LockModal-Confirm';
import SRC20BatchLockModalInput, {
  SRC20BatchLockParams,
} from './SRC20BatchLockModal-Input';
import SRC20BatchLockModalConfirm from './SRC20BatchLockModal-Confirm';

type LockType = 'normal' | 'batch';
const STEP_INPUT = 0;
const STEP_CONFIRM = 1;

export default function SRC20LockModal({
  token,
  open,
  setOpen,
  onLocked,
}: {
  token: Token;
  open: boolean;
  setOpen: (open: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  onLocked?: () => void;
}) {
  const { t } = useTranslation();
  const [lockType, setLockType] = useState<LockType>('normal');
  const [step, setStep] = useState(STEP_INPUT);
  const [normalParams, setNormalParams] = useState<SRC20LockParams>();
  const [batchParams, setBatchParams] = useState<SRC20BatchLockParams>();

  useEffect(() => {
    if (!open) {
      setLockType('normal');
      setStep(STEP_INPUT);
      setNormalParams(undefined);
      setBatchParams(undefined);
    }
  }, [open]);

  const close = () => {
    setOpen(false);
  };

  return (
    <Modal
      open={open}
      destroyOnClose
      footer={null}
      width={720}
      title={
        <Tabs
          activeKey={lockType}
          items={[
            {
              key: 'normal',
              label: t('wallet_lock'),
              disabled: step === STEP_CONFIRM && lockType !== 'normal',
            },
            {
              key: 'batch',
              label: t('wallet_batchLock'),
              disabled: step === STEP_CONFIRM && lockType !== 'batch',
            },
          ]}
          onChange={(key) => {
            setLockType(key as LockType);
            setStep(STEP_INPUT);
          }}
        />
      }
      onCancel={close}
    >
      {step === STEP_INPUT && lockType === 'normal' && (
        <SRC20LockModalInput
          token={token}
          goNext={(nextParams) => {
            setNormalParams(nextParams);
            setStep(STEP_CONFIRM);
          }}
        />
      )}
      {step === STEP_CONFIRM && lockType === 'normal' && normalParams && (
        <SRC20LockModalConfirm
          token={token}
          amount={normalParams.amount}
          lockDay={normalParams.lockDay}
          close={close}
          onLocked={onLocked}
        />
      )}
      {step === STEP_INPUT && lockType === 'batch' && (
        <SRC20BatchLockModalInput
          token={token}
          goNext={(nextParams) => {
            setBatchParams(nextParams);
            setStep(STEP_CONFIRM);
          }}
        />
      )}
      {step === STEP_CONFIRM && lockType === 'batch' && batchParams && (
        <SRC20BatchLockModalConfirm
          token={token}
          perLockAmount={batchParams.perLockAmount}
          lockTimes={batchParams.lockTimes}
          startLockMonth={batchParams.startLockMonth}
          periodMonth={batchParams.periodMonth}
          toAddress={batchParams.toAddress}
          close={close}
          onLocked={onLocked}
        />
      )}
    </Modal>
  );
}
