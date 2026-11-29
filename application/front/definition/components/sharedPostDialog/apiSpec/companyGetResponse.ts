export interface CompanyResponse {
  number: string | null;
  name: string | null;
  homepageUrl: string | null;
  imageUrl: string | null;
  isPostedByLoginUser: boolean | null;
}

export interface CompanyGetResponse {
  companies: CompanyResponse[];
}
