export interface SharedPostPutResponseItem {
  id: string | null;
  updatedAt: string | null;
  companyName: string | null;
  companyHomepageUrl: string | null;
  companyImageUrl: string | null;
}

export interface SharedPostPutResponse {
  posts: SharedPostPutResponseItem[];
}
