import useCreatorNodeAddresses, {
  CreatorNodeAddressesState,
} from './useCreatorNodeAddresses';
import { useSupernodeStorageContract } from './useContracts';

export default function useWalletSupernodeAddresses(
  addresses: string[],
  options?: {
    enabled?: boolean;
    pageSize?: number;
    chunkSize?: number;
  },
): CreatorNodeAddressesState {
  const supernodeStorageContract = useSupernodeStorageContract();
  return useCreatorNodeAddresses(supernodeStorageContract, addresses, {
    ...options,
    cacheType: 'supernode',
  });
}
