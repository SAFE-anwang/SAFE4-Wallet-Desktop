import { Wallet } from '../state/wallets/reducer';
import { SupportChildWalletType } from '../utils/GenerateChildWallet';

export const CHILD_NODE_SEARCH_DEPTH = 200;

export interface ChildNodeAddressMatch {
  wallet: Wallet;
  type: SupportChildWalletType;
  path: string;
  address: string;
  alsoRegistered?: boolean;
}

export interface RegisteredNodeAddressMatch {
  wallet: Wallet;
  type: SupportChildWalletType;
  address: string;
}

export interface ChildNodeAddressWalletResult {
  wallet: Wallet;
  hasMnemonic: boolean;
  snCount: number;
  mnCount: number;
  registeredMnCount?: number;
  registeredSnCount?: number;
  matches: ChildNodeAddressMatch[];
  registeredMatches: RegisteredNodeAddressMatch[];
  errors: string[];
}

export interface ChildNodeAddressSearchResult {
  matches: ChildNodeAddressMatch[];
  registeredMatches: RegisteredNodeAddressMatch[];
  wallets: ChildNodeAddressWalletResult[];
  skipped: string[];
  errors: string[];
}

export interface DerivedChildWalletAddresses {
  depth: number;
  hasMnemonic: boolean;
  sn: { address: string; path: string }[];
  mn: { address: string; path: string }[];
}

export interface DerivedChildWallets {
  [walletAddress: string]: DerivedChildWalletAddresses;
}

export interface RegisteredNodeAddresses {
  count: number;
  addresses: string[];
}

export interface RegisteredNodes {
  [walletAddress: string]: {
    masternode?: RegisteredNodeAddresses;
    supernode?: RegisteredNodeAddresses;
  };
}

export interface MatchOptions {
  depth: number;
  derived: DerivedChildWallets;
  registered: RegisteredNodes;
}

export function matchChildNodeAddresses(
  address: string,
  wallets: Wallet[],
  { depth, derived, registered }: MatchOptions,
): ChildNodeAddressSearchResult {
  const target = address.trim().toLowerCase();
  const matches: ChildNodeAddressMatch[] = [];
  const registeredMatches: RegisteredNodeAddressMatch[] = [];
  const skipped: string[] = [];
  const walletResults: ChildNodeAddressWalletResult[] = [];
  wallets.forEach((wallet) => {
    const derivedEntry = derived[wallet.address] ?? {
      depth,
      hasMnemonic: false,
      sn: [],
      mn: [],
    };
    const walletResult: ChildNodeAddressWalletResult = {
      wallet,
      hasMnemonic: derivedEntry.hasMnemonic,
      snCount: derivedEntry.sn.length,
      mnCount: derivedEntry.mn.length,
      matches: [],
      registeredMatches: [],
      errors: [],
    };
    if (!derivedEntry.hasMnemonic) {
      skipped.push(wallet.address);
    }
    const derivedSources = [
      {
        type: SupportChildWalletType.MN,
        list: derivedEntry.mn,
      },
      {
        type: SupportChildWalletType.SN,
        list: derivedEntry.sn,
      },
    ];
    derivedSources.forEach(({ type, list }) => {
      const hit = list.find((item) => item.address.toLowerCase() === target);
      if (hit) {
        const match = {
          wallet,
          type,
          path: hit.path,
          address: hit.address,
        };
        matches.push(match);
        walletResult.matches.push(match);
      }
    });
    const registeredSource = registered[wallet.address];
    const registeredSources = [
      {
        type: SupportChildWalletType.MN,
        entry: registeredSource?.masternode,
      },
      {
        type: SupportChildWalletType.SN,
        entry: registeredSource?.supernode,
      },
    ];
    registeredSources.forEach(({ type, entry }) => {
      if (!entry) {
        return;
      }
      if (type === SupportChildWalletType.MN) {
        walletResult.registeredMnCount = entry.count;
      } else {
        walletResult.registeredSnCount = entry.count;
      }
      entry.addresses.forEach((registeredAddress) => {
        if (registeredAddress.toLowerCase() !== target) {
          return;
        }
        const registeredMatch = { wallet, type, address: registeredAddress };
        walletResult.registeredMatches.push(registeredMatch);
        registeredMatches.push(registeredMatch);
        const derivedMatch = walletResult.matches.find(
          (match) =>
            match.type === type && match.address.toLowerCase() === target,
        );
        if (derivedMatch) {
          derivedMatch.alsoRegistered = true;
        }
      });
    });
    walletResults.push(walletResult);
  });
  return {
    matches,
    registeredMatches,
    wallets: walletResults,
    skipped,
    errors: [],
  };
}
