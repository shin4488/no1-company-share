import { SharedPostSavedCompany } from './sharedPostSavedCompany';

export interface SharedPostPostResponseItem extends SharedPostSavedCompany {
  key: string | null;
  id: string;
  updatedAt: string;
}

export interface SharedPostPostResponse {
  posts: SharedPostPostResponseItem[];
}
