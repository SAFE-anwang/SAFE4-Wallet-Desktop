import { Contract, ethers } from 'ethers';
import { useCallback } from 'react';
import { useWeb3React } from '@web3-react/core';
import { AccountRecord } from '../../../../../../structs/AccountManager';
import { useWalletsActiveAccount } from '../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../state/transactions/hooks';
import EstimateTx from '../../../../../../utils/EstimateTx';

export default function useSafeBatchWithdrawTransaction(
  accountManagerContract: Contract | null | undefined,
) {
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const addTransaction = useTransactionAdder();

  const withdraw = useCallback(
    async (records: AccountRecord[]): Promise<string | undefined> => {
      if (
        !activeAccount ||
        !accountManagerContract ||
        !chainId ||
        !provider ||
        records.length === 0
      ) {
        return undefined;
      }
      const ids = records.map((record) => record.id);
      const data = accountManagerContract.interface.encodeFunctionData(
        'withdrawByID',
        [ids],
      );
      let tx: ethers.providers.TransactionRequest = {
        to: accountManagerContract.address,
        data,
        chainId,
      };
      tx = await EstimateTx(activeAccount, chainId, tx, provider);
      const { signedTx, error } = await window.electron.wallet.signTransaction(
        activeAccount,
        tx,
      );
      if (error) {
        throw error;
      }
      if (!signedTx) {
        return undefined;
      }
      const response = await provider.sendTransaction(signedTx);
      const { hash, data: responseData } = response;
      addTransaction({ to: accountManagerContract.address }, response, {
        call: {
          from: activeAccount,
          to: accountManagerContract.address,
          input: responseData ?? data,
          value: '0',
        },
      });
      return hash;
    },
    [activeAccount, accountManagerContract, addTransaction, chainId, provider],
  );

  return { withdraw };
}
