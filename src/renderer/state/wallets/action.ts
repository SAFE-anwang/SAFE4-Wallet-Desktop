import { createAction } from '@reduxjs/toolkit';
import { SupportChildWalletType } from '../../utils/GenerateChildWallet';

export const walletsLoadWallets = createAction<
  {
    publicKey: string;
    address: string;
    path?: string;
  }[]
>('wallets/loadWallets');

export const walletsUpdateActiveWallet = createAction<string>(
  'wallets/updateActiveWallet',
);

export const walletsLoadWalletNames = createAction<
  { address: string; name: string; active: boolean }[]
>('wallets/loadWalletNames');

export const walletsUpdateWalletName = createAction<{
  address: string;
  name: string;
}>('wallets/updateWalletName');

export const walletsUpdateWalletChildWallets = createAction<{
  address: string;
  type: SupportChildWalletType;
  loading: boolean;
  result?: {
    map: {
      [address: string]: {
        path: string;
        exist: boolean;
      };
    };
  };
}>('wallets/updateWalletChildWallets');

export const walletsUpdateUsedChildWalletAddress = createAction<{
  address: string | undefined;
  used: boolean;
}>('wallets/updateUsedChildWalletAddress');

export const walletsClearWalletChildWallets = createAction(
  'wallets/clearWalletChildWallets',
);

export const walletsUpdateLocked = createAction<boolean>('walletsUpdateLocked');

export const walletsUpdateForceOpen =
  createAction<boolean>('walletsUpdateForce');

export const walletsForceLock = createAction('walletsForceClose');

export type WalletSearchNodeType = 'masternode' | 'supernode';

export const walletsSearchUpdateChildWallets = createAction<{
  walletAddress: string;
  depth: number;
  hasMnemonic: boolean;
  sn: { address: string; path: string }[];
  mn: { address: string; path: string }[];
  updatedAt: number;
}>('wallets/search/updateChildWallets');

export const walletsSearchUpdateRegisteredNodes = createAction<{
  walletAddress: string;
  type: WalletSearchNodeType;
  count: number;
  addresses: string[];
  updatedAt: number;
}>('wallets/search/updateRegisteredNodes');

export const walletsSearchClearChildWallets = createAction(
  'wallets/search/clearChildWallets',
);

export const walletsSearchClearRegisteredNodes = createAction(
  'wallets/search/clearRegisteredNodes',
);

export const walletsSearchClear = createAction('wallets/search/clear');
