import { useState } from 'react';
import { Contract } from 'ethers';
import { AccountRecord } from '../../../../../structs/AccountManager';
import { useWalletsActiveAccount } from '../../../../../state/wallets/hooks';
import WalletWithdrawModal from './withdraws/WalletWithdrawModal';
import AddLockModal from './addLockDays/AddLockModal';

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
        <AddLockModal
          selectedAccountRecord={selection.record}
          openAddModal={selection.action === 'add'}
          setOpenAddModal={(isOpen) => {
            if (!isOpen) setSelection(undefined);
          }}
        />
        <WalletWithdrawModal
          selectedAccountRecord={selection.record}
          accountManagerContract={contract}
          openWithdrawModal={selection.action === 'withdraw'}
          setOpenWithdrawModal={(isOpen) => {
            if (!isOpen) setSelection(undefined);
          }}
        />
      </>
    ),
  };
}
