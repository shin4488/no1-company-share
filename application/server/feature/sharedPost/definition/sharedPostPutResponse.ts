import { SharedPostSavedCompany } from './sharedPostSavedCompany';

export interface SharedPostPutResponseItem extends SharedPostSavedCompany {
  id: string;
  updatedAt: string;
}

export interface SharedPostPutResponse {
  posts: SharedPostPutResponseItem[];
}
