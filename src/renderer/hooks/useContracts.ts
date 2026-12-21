import { useMemo } from "react";
import { Contract } from '@ethersproject/contracts'
import { useWalletsActiveWallet } from "../state/wallets/hooks";
import { SysContractABI, SystemContract } from "../constants/SystemContracts";
import { useWeb3React } from "@web3-react/core";
import { IERC20_Interface, INFT_1155_Interface, INFT_721_Interface, ISRC20_Factory_Interface } from "../abis";
import { Application_Crosschain, DAppManager, MiniChefV2, Safe4NetworkChainId, SafeswapV2FactoryAddreess, SafeswapV2RouterAddress, SRC20LockFactory, WSAFE } from "../config";
import ApplicationContractAbiConfig from "../constants/ApplicationContractAbiConfig";
import { SwapV2FactoryABI, SwapV2RouterABI } from "../constants/SafeswapAbiConfig";
import { BatchLockContract, BatchLockLevel } from "../constants/BatchLockContract";
import { MiniChefV2ABI } from "../constants/MiniChefV2AbiConfig";
import { DAppManagerABI } from "../constants/SystemContractAbiConfig";


export function useContract(address: string | undefined, ABI: any, withSignerIfPossible = true): Contract | null {
  const { provider } = useWeb3React();
  const activeWallet = useWalletsActiveWallet();
  return useMemo(() => {
    if (!address || !ABI || !provider || !activeWallet) return null
    try {
      return new Contract(
        address, ABI,
        // withSignerIfPossible && signer ? signer : provider
        provider
      )
    } catch (error) {
      console.error('Failed to get contract', error)
      return null
    }
  }, [address, ABI, provider, withSignerIfPossible, activeWallet])
}

export function useMulticallContract(): Contract | null | undefined {
  return useContract(SystemContract.MultiCall, SysContractABI[SystemContract.MultiCall], false);
}

export function useIERC20Contract(address: string, withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(address, IERC20_Interface, withSignerIfPossible);
}

export function useINFT721Contract(address: string, withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(address, INFT_721_Interface, withSignerIfPossible);
}

export function useINFT1155Contract(address: string, withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(address, INFT_1155_Interface, withSignerIfPossible);
}



export function useAccountManagerContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.AccountManager, SysContractABI[SystemContract.AccountManager], withSignerIfPossible);
}

export function useBatchLockTenCentsContract() {
  const { chainId } = useWeb3React();
  if (!chainId) return undefined;
  return useContract(BatchLockContract[chainId][BatchLockLevel.TEN_CENTS], SysContractABI[SystemContract.AccountManager], undefined);
}

export function useBatchLockOneCentContract() {
  const { chainId } = useWeb3React();
  if (!chainId) return undefined;
  return useContract(BatchLockContract[chainId][BatchLockLevel.ONE_CENT], SysContractABI[SystemContract.AccountManager], undefined);
}

export function useOneCentContract() {
  return useContract(SystemContract.AccountManager, SysContractABI[SystemContract.AccountManager], undefined);
}

export function useSupernodeStorageContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.SuperNodeStorage, SysContractABI[SystemContract.SuperNodeStorage], withSignerIfPossible);
}

export function useSupernodeVoteContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.SNVote, SysContractABI[SystemContract.SNVote], withSignerIfPossible);
}

export function useSupernodeLogicContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.SuperNodeLogic, SysContractABI[SystemContract.SuperNodeLogic], withSignerIfPossible);
}

export function useMasternodeStorageContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.MasterNodeStorage, SysContractABI[SystemContract.MasterNodeStorage], withSignerIfPossible);
}

export function useMasternodeLogicContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.MasterNodeLogic, SysContractABI[SystemContract.MasterNodeLogic], withSignerIfPossible);
}

export function useProposalContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.Proposal, SysContractABI[SystemContract.Proposal], withSignerIfPossible);
}

export function useSafe3Contract(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SystemContract.SAFE3, SysContractABI[SystemContract.SAFE3], withSignerIfPossible);
}

export function useSafeswapV2Router(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SafeswapV2RouterAddress, SwapV2RouterABI, withSignerIfPossible);
}

export function useSafeswapV2Factory(withSignerIfPossible?: boolean): Contract | null | undefined {
  return useContract(SafeswapV2FactoryAddreess, SwapV2FactoryABI, withSignerIfPossible);
}

export function useCrosschainContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  const { chainId } = useWeb3React();
  if (chainId && chainId in Safe4NetworkChainId) {
    return useContract(Application_Crosschain[chainId as Safe4NetworkChainId], ApplicationContractAbiConfig.Safe4USDTABI, withSignerIfPossible);
  }
  return undefined;
}

export function useWSAFEContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  const { chainId } = useWeb3React();
  if (chainId && chainId in Safe4NetworkChainId) {
    return useContract(WSAFE[chainId as Safe4NetworkChainId].address, ApplicationContractAbiConfig.WSAFEABI, withSignerIfPossible);
  }
  return undefined;
}

export function useSRC20LockFactoryContract(withSignerIfPossible?: boolean): Contract | null | undefined {
  const { chainId } = useWeb3React();
  if (chainId && chainId in Safe4NetworkChainId) {
    return useContract(SRC20LockFactory[chainId as Safe4NetworkChainId], ISRC20_Factory_Interface, undefined);
  }
  return undefined;
}

export function useMiniChefV2(): Contract | null | undefined {
  const { chainId } = useWeb3React();
  if (chainId && chainId in Safe4NetworkChainId) {
    return useContract(MiniChefV2[chainId as Safe4NetworkChainId], MiniChefV2ABI, undefined);
  }
  return undefined;
}

export function useDAppManagerContract(): Contract | null {
  const { chainId } = useWeb3React();
  const address = chainId && chainId in Safe4NetworkChainId
    ? DAppManager[chainId as Safe4NetworkChainId]
    : undefined;
  return useContract(address, DAppManagerABI, undefined);
}

