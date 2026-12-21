import { BigNumber, ethers } from 'ethers';
import { useCallback, useEffect, useState } from 'react';
import { useWeb3React } from '@web3-react/core';
import { Token } from '@uniswap/sdk';
import {
  useIERC20Contract,
  useSRC20LockFactoryContract,
} from '../../../../../../../hooks/useContracts';
import {
  useTokenAllowanceWithLoadingIndicator,
  useWalletsActiveAccount,
} from '../../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../../state/transactions/hooks';
import { useBlockNumber } from '../../../../../../../state/application/hooks';
import EstimateTx from '../../../../../../../utils/EstimateTx';

export type SRC20LockApprovalPhase =
  | 'checking'
  | 'needApproval'
  | 'approving'
  | 'ready';

export default function useSRC20LockApproval({
  token,
  amountRaw,
}: {
  token: Token;
  amountRaw: BigNumber;
}) {
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const tokenContract = useIERC20Contract(token.address);
  const factory = useSRC20LockFactoryContract();
  const addTransaction = useTransactionAdder();
  const [allowances, allowanceLoading] = useTokenAllowanceWithLoadingIndicator(
    activeAccount,
    factory?.address,
    [token],
  );
  const allowance = allowances[token.address];
  const blockNumber = useBlockNumber();
  const [approveInFlight, setApproveInFlight] = useState(false);
  const [waitingAllowance, setWaitingAllowance] = useState(false);
  const [error, setError] = useState<string>();

  const allowanceRaw = allowance
    ? BigNumber.from(allowance.raw.toString())
    : undefined;
  const amountKey = amountRaw.toString();
  const hasEnoughAllowance = !!allowanceRaw && allowanceRaw.gte(amountRaw);

  let phase: SRC20LockApprovalPhase = 'needApproval';
  if (hasEnoughAllowance) {
    phase = 'ready';
  } else if (approveInFlight || waitingAllowance) {
    phase = 'approving';
  } else if (!allowanceRaw || allowanceLoading) {
    phase = 'checking';
  }

  useEffect(() => {
    setApproveInFlight(false);
    setWaitingAllowance(false);
    setError(undefined);
  }, [token.address, amountKey]);

  useEffect(() => {
    if (!waitingAllowance) {
      return;
    }
    if (hasEnoughAllowance) {
      setWaitingAllowance(false);
    }
  }, [waitingAllowance, hasEnoughAllowance, blockNumber]);

  const approve = useCallback(async () => {
    if (!tokenContract || !factory || !provider || !chainId) {
      return;
    }
    if (approveInFlight || waitingAllowance || phase === 'ready') {
      return;
    }
    setApproveInFlight(true);
    setWaitingAllowance(false);
    setError(undefined);
    try {
      const data = tokenContract.interface.encodeFunctionData('approve', [
        factory.address,
        ethers.constants.MaxUint256,
      ]);
      let tx: ethers.providers.TransactionRequest = {
        to: tokenContract.address,
        data,
        chainId,
      };
      tx = await EstimateTx(activeAccount, chainId, tx, provider);
      const { signedTx, error: signError } =
        await window.electron.wallet.signTransaction(activeAccount, tx);
      if (signError) {
        setError(signError.reason ?? signError.message);
        return;
      }
      if (!signedTx) {
        return;
      }
      const response = await provider.sendTransaction(signedTx);
      addTransaction({ to: tokenContract.address }, response, {
        call: {
          from: activeAccount,
          to: tokenContract.address,
          input: data,
          value: '0',
        },
      });
      const receipt = await response.wait();
      if (receipt.status !== 1) {
        throw new Error('approve transaction failed');
      }
      // Keep the approving state until the next allowance read (driven by
      // blockNumber) shows enough allowance for this lock amount.
      setWaitingAllowance(true);
    } catch (cause: any) {
      setWaitingAllowance(false);
      setError(cause?.reason ?? cause?.message ?? String(cause));
    } finally {
      setApproveInFlight(false);
    }
  }, [
    activeAccount,
    addTransaction,
    approveInFlight,
    chainId,
    factory,
    phase,
    provider,
    tokenContract,
    waitingAllowance,
  ]);

  return {
    phase,
    error,
    approve,
  };
}
