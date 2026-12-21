import { CurrencyAmount, JSBI } from "@uniswap/sdk";



/*
    struct LockRecord {
        uint256 id;
        address addr;
        uint256 amount;
        uint256 lockDay;
        uint256 startHeight;
        uint256 unlockHeight;
    }
*/
export interface SRC20LockRecord {
  id: number,
  addr: string,
  amount: CurrencyAmount,
  lockDay: number,
  startHeight: number,
  unlockHeight: number,
}

export function formatSRC20LockRecord(src20LockRecord: any): SRC20LockRecord {
  const {
    id, addr, amount, lockDay, startHeight, unlockHeight
  } = src20LockRecord;
  let _lockDay = Number.NaN;
  let _unlockHeight = Number.NaN;
  let _startHeight = Number.NaN;
  try {
    _lockDay = lockDay.toNumber()
    _unlockHeight = unlockHeight.toNumber();
    _startHeight = startHeight.toNumber();
  } catch (err) {

  }
  return {
    id: id.toNumber(),
    addr: addr.toString(),
    amount: CurrencyAmount.ether(JSBI.BigInt(amount.toString())),
    lockDay: _lockDay,
    startHeight: _startHeight,
    unlockHeight: _unlockHeight
  }
}
