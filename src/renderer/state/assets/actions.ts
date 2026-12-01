import { createAction } from '@reduxjs/toolkit';
import type { PendingAccountRecordSnapshot } from './reducer';

export type PendingAccountRecordAction = 'addLockDays';

export const assetsAddPendingAccountRecord = createAction<{
  chainId: number;
  id: number;
  accountRecord: PendingAccountRecordSnapshot;
  action: PendingAccountRecordAction;
  timestamp: number;
}>('assets/addPendingAccountRecord');

export const assetsRemovePendingAccountRecord = createAction<{
  chainId: number;
  id: number;
}>('assets/removePendingAccountRecord');

export const assetsClearPendingAccountRecords = createAction<{
  chainId?: number;
}>('assets/clearPendingAccountRecords');
