/**
 * 保存後に登録されている会社の情報。投稿取得のレスポンスの同じ名前の項目と同じ値。
 * 登録済みの会社では、リクエストの会社名・ホームページURLと異なることがある
 */
export interface SharedPostSavedCompany {
  companyName: string;
  companyHomepageUrl: string;
  companyImageUrl: string;
}
