import { AccountRecord } from '../../../../../../structs/AccountManager';

// SAFE account manager withdrawByID currently accepts at most 20 ids per tx.
export const SAFE_WITHDRAW_CONTRACT_GROUP_LIMIT = 20;
// Current batch withdrawal submits 20 records per group.
export const SAFE_WITHDRAW_GROUP_SIZE = 20;

export interface SAFEWithdrawGroup {
  key: string;
  records: AccountRecord[];
}

export function groupSAFEWithdrawRecords(
  records: AccountRecord[],
): SAFEWithdrawGroup[] {
  const groups: SAFEWithdrawGroup[] = [];
  for (
    let offset = 0;
    offset < records.length;
    offset += SAFE_WITHDRAW_GROUP_SIZE
  ) {
    groups.push({
      key: `safe-withdraw-group-${groups.length}`,
      records: records.slice(offset, offset + SAFE_WITHDRAW_GROUP_SIZE),
    });
  }
  return groups;
}
