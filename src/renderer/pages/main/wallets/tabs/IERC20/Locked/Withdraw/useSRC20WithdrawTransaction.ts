import { ethers } from 'ethers';
import { useCallback } from 'react';
import { useWeb3React } from '@web3-react/core';
import { Token } from '@uniswap/sdk';
import { useSRC20LockFactoryContract } from '../../../../../../../hooks/useContracts';
import { useWalletsActiveAccount } from '../../../../../../../state/wallets/hooks';
import { useTransactionAdder } from '../../../../../../../state/transactions/hooks';
import EstimateTx from '../../../../../../../utils/EstimateTx';
import { SRC20LockRecord } from '../../../../../../../structs/SRC20Locked';

export default function useSRC20WithdrawTransaction() {
  const activeAccount = useWalletsActiveAccount();
  const { chainId, provider } = useWeb3React();
  const factory = useSRC20LockFactoryContract();
  const addTransaction = useTransactionAdder();

  const withdraw = useCallback(
    async (
      token: Token,
      records: SRC20LockRecord[],
      options?: { waitForReceipt?: boolean },
    ): Promise<string | undefined> => {
      if (!factory || !provider || !chainId || records.length === 0) {
        return undefined;
      }
      const data = factory.interface.encodeFunctionData('withdrawByID', [
        token.address,
        records.map((record) => record.id),
      ]);
      let tx: ethers.providers.TransactionRequest = {
        to: factory.address,
        data,
        chainId,
      };
      tx = await EstimateTx(activeAccount, chainId, tx, provider);
      const { signedTx, error: signError } =
        await window.electron.wallet.signTransaction(activeAccount, tx);
      if (signError) {
        throw new Error(signError.reason ?? signError.message);
      }
      if (!signedTx) {
        return undefined;
      }
      const response = await provider.sendTransaction(signedTx);
      addTransaction({ to: factory.address }, response, {
        call: {
          from: activeAccount,
          to: factory.address,
          input: data,
          value: '0',
        },
      });
      if (options?.waitForReceipt !== false) {
        const receipt = await response.wait();
        if (receipt.status !== 1) {
          throw new Error('withdraw transaction failed');
        }
      }
      return response.hash;
    },
    [activeAccount, addTransaction, chainId, factory, provider],
  );

  return { withdraw };
}
