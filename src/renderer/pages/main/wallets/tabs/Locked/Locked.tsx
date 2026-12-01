import LockAmountOverview from './LockAmountOverview';
import LockRecordList from './LockRecordList';

export { LockContractType, ListQueryMode } from './LockRecordList';

export default function Locked() {
  return (
    <>
      <LockAmountOverview />
      <LockRecordList />
    </>
  );
}
