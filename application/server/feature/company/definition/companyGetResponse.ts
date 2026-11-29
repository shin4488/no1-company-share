export interface CompanyListGetResponse {
  number: string;
  name: string;
  /**
   * 登録済みの会社のホームページURL。会社が未登録のとき、ホームページURLが登録されていないときは空文字
   */
  homepageUrl: string;
  /**
   * 登録済みの会社の画像のURL。登録されていないときは空文字
   */
  imageUrl: string;
  /**
   * ログイン中のユーザーが、この企業の投稿（通報・削除されていないもの）をすでに持っている
   */
  isPostedByLoginUser: boolean;
}

export interface CompanyGetResponse {
  companies: CompanyListGetResponse[];
}
