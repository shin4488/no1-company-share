import { SharedPostSavedCompany } from './sharedPostSavedCompany';

export interface SharedPostSaveResult extends SharedPostSavedCompany {
  id: string;
  updatedAt: string;
}
