import { useState } from 'react';
import { Contract } from 'ethers';
import { AccountRecord } from '../../../../../structs/AccountManager';
import { useWalletsActiveAccount } from '../../../../../state/wallets/hooks';
import SafeWithdrawModal from './withdraws/SafeWithdrawModal';
import SafeWithdrawRewards from './withdraws/SafeWithdrawRewards';
import SafeAddLockDaysModal from './addLockDays/SafeAddLockDaysModal';

export default function useRecordActions(
  contract: Contract | null | undefined,
) {
  const account = useWalletsActiveAccount();
  const [selection, setSelection] = useState<{
    record: AccountRecord;
    action: 'add' | 'withdraw';
  }>();
  const open = (record: AccountRecord, action: 'add' | 'withdraw') => {
    if (
      contract &&
      record.addr.toLowerCase() === account.toLowerCase() &&
      record.contractAddress?.toLowerCase() === contract.address.toLowerCase()
    ) {
      setSelection({ record, action });
    }
  };
  return {
    close: () => setSelection(undefined),
    actions: {
      addLockDay: (record: AccountRecord) => open(record, 'add'),
      withdraw: (record: AccountRecord) => open(record, 'withdraw'),
    },
    modals: selection && contract && (
      <>
        <SafeAddLockDaysModal
          selectedAccountRecord={selection.record}
          openAddModal={selection.action === 'add'}
          setOpenAddModal={(isOpen) => {
            if (!isOpen) setSelection(undefined);
          }}
        />
        {selection.record.id === 0 ? (
          <SafeWithdrawRewards
            selectedAccountRecord={selection.record}
            accountManagerContract={contract}
            openWithdrawModal={selection.action === 'withdraw'}
            setOpenWithdrawModal={(isOpen) => {
              if (!isOpen) setSelection(undefined);
            }}
          />
        ) : (
          <SafeWithdrawModal
            selectedAccountRecord={selection.record}
            accountManagerContract={contract}
            openWithdrawModal={selection.action === 'withdraw'}
            setOpenWithdrawModal={(isOpen) => {
              if (!isOpen) setSelection(undefined);
            }}
          />
        )}
      </>
    ),
  };
}
