import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, AppState } from '../state';
import { walletsSearchUpdateChildWallets } from '../state/wallets/action';
import { Wallet } from '../state/wallets/reducer';
import { SupportChildWalletType } from '../utils/GenerateChildWallet';
import { DerivedChildWallets } from './searchChildNodeAddresses';

// Wallets are derived sequentially to keep the main process responsive.
/* eslint-disable no-await-in-loop */

export default function useLoadChildNodeAddresses() {
  const dispatch = useDispatch<AppDispatch>();
  const cache = useSelector(
    (state: AppState) => state.wallets.search.childWallets,
  );
  return useCallback(
    async (
      wallets: Wallet[],
      depth: number,
      force?: boolean,
      onProgress?: (done: number, total: number) => void,
      onWalletLoaded?: (
        wallet: Wallet,
        entry: DerivedChildWallets[string],
      ) => void,
    ): Promise<DerivedChildWallets> => {
      const shouldForce = force ?? false;
      const result: DerivedChildWallets = {};
      for (let index = 0; index < wallets.length; index += 1) {
        const wallet = wallets[index];
        const cached = shouldForce ? undefined : cache[wallet.address];
        let sn = cached?.sn ?? [];
        let mn = cached?.mn ?? [];
        let hasMnemonic = cached?.hasMnemonic ?? false;
        const cachedDepth = cached?.depth ?? 0;
        if ((!cached || cachedDepth < depth) && depth > cachedDepth) {
          try {
            // eslint-disable-next-line no-await-in-loop
            const snList =
              await window.electron.wallet.generateNodeChildWallets(
                wallet.address,
                SupportChildWalletType.SN,
                cachedDepth,
                depth - cachedDepth,
              );
            // eslint-disable-next-line no-await-in-loop
            const mnList =
              await window.electron.wallet.generateNodeChildWallets(
                wallet.address,
                SupportChildWalletType.MN,
                cachedDepth,
                depth - cachedDepth,
              );
            if (snList || mnList) {
              hasMnemonic = true;
            }
            sn = [
              ...sn,
              ...(snList ?? []).map(({ address, path }) => ({ address, path })),
            ];
            mn = [
              ...mn,
              ...(mnList ?? []).map(({ address, path }) => ({ address, path })),
            ];
            dispatch(
              walletsSearchUpdateChildWallets({
                walletAddress: wallet.address,
                depth,
                hasMnemonic,
                sn: sn.slice(0, depth),
                mn: mn.slice(0, depth),
                updatedAt: Date.now(),
              }),
            );
          } catch {
            // Keep whatever was loaded before; the matcher will still run.
          }
        }
        const entry = {
          depth,
          hasMnemonic,
          sn: sn.slice(0, depth),
          mn: mn.slice(0, depth),
        };
        result[wallet.address] = entry;
        onWalletLoaded?.(wallet, entry);
        onProgress?.(index + 1, wallets.length);
      }
      return result;
    },
    [cache, dispatch],
  );
}
