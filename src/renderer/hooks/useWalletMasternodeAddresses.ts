import useCreatorNodeAddresses, {
  CreatorNodeAddressesState,
} from './useCreatorNodeAddresses';
import { useMasternodeStorageContract } from './useContracts';

export default function useWalletMasternodeAddresses(
  addresses: string[],
  options?: {
    enabled?: boolean;
    pageSize?: number;
    chunkSize?: number;
  },
): CreatorNodeAddressesState {
  const masternodeStorageContract = useMasternodeStorageContract();
  return useCreatorNodeAddresses(masternodeStorageContract, addresses, {
    ...options,
    cacheType: 'masternode',
  });
}
