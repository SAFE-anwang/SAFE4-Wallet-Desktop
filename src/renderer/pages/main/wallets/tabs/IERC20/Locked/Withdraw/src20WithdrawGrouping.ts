import { SRC20LockRecord } from '../../../../../../../structs/SRC20Locked';

// 当前合约 withdrawByID 每组最多接受 30 个 id。
export const SRC20_WITHDRAW_CONTRACT_GROUP_LIMIT = 30;
// 钱包产品限制：每组最多 20 条记录拆分为多笔交易。
export const SRC20_WITHDRAW_GROUP_SIZE = 20;

export interface SRC20WithdrawGroup {
  key: string;
  records: SRC20LockRecord[];
}

export function groupSRC20WithdrawRecords(
  records: SRC20LockRecord[],
): SRC20WithdrawGroup[] {
  const groups: SRC20WithdrawGroup[] = [];
  for (
    let offset = 0;
    offset < records.length;
    offset += SRC20_WITHDRAW_GROUP_SIZE
  ) {
    groups.push({
      key: `withdraw-group-${groups.length}`,
      records: records.slice(offset, offset + SRC20_WITHDRAW_GROUP_SIZE),
    });
  }
  return groups;
}
