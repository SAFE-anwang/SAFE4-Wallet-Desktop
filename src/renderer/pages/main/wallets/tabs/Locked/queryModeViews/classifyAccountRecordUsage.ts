import { EmptyContract } from '../../../../../../constants/SystemContracts';
import { AccountRecord } from '../../../../../../structs/AccountManager';

export enum AccountRecordUsage {
  Normal = 'Normal',
  Voted = 'Voted',
  Supernode = 'Supernode',
  Masternode = 'Masternode',
}

const emptyAddress = (address: string | undefined) =>
  !address || address.toLowerCase() === EmptyContract.EMPTY;

export default function classifyAccountRecordUsage(
  record: AccountRecord,
  supernodes: ReadonlySet<string>,
  supernodesReady: boolean,
): AccountRecordUsage | undefined {
  const frozen = record.recordUseInfo?.frozenAddr ?? '';
  const voted = record.recordUseInfo?.votedAddr;
  if (emptyAddress(frozen)) {
    return emptyAddress(voted)
      ? AccountRecordUsage.Normal
      : AccountRecordUsage.Voted;
  }
  if (!supernodesReady) {
    return undefined;
  }
  return supernodes.has(frozen.toLowerCase())
    ? AccountRecordUsage.Supernode
    : AccountRecordUsage.Masternode;
}
