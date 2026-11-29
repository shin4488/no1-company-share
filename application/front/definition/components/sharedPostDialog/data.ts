/**
 * 会社選択肢のAutoComplete内容
 */
export interface SelectItemAutoComplete {
  text: string;
  value: string;
  disabled: boolean;
  /**
   * 候補の会社名の下に表示する補足。空文字でも空の行が表示されるため、補足がないときはundefinedにする
   */
  subtitle?: string;
  /**
   * 登録済みの会社のホームページURL。登録されていないときは空文字
   */
  registeredHomepageUrl: string;
  /**
   * 登録済みの会社の画像のURL。登録されていないときは空文字
   */
  registeredImageUrl: string;
}

/**
 * 投稿詳細
 */
export interface SharedPostDialogDetailData {
  postDetailId: number | null;
  no1Content: string;
  no1Division: string;
}

/**
 * 投稿ダイアログのデータ
 */
export interface SharedPostDialogData {
  isOpenDialog: boolean;
  selectableCompanies: SelectItemAutoComplete[];
  isAutocompleteLoadingShown: boolean;
  imageAlternativeMessage: string;
  isImageLoadingShown: boolean;
  /**
   * 選択中の会社にホームページURLが登録されている。登録済みのURLは投稿で変えられないため、入力欄を読み取り専用にする
   */
  isCompanyHomepageUrlRegistered: boolean;
  /**
   * 入力欄のURLと画像を、会社の登録内容（登録がなければ空）で置き換えた回数。置き換える前に始めた画像の取得結果を使わないために数える
   */
  companyHomepageShownCount: number;

  // 投稿関連
  postId: string;
  companyNumber: string;
  companyName: string;
  companyHomepageUrl: string;
  companyImageUrl: string;
  remarks: string;
  updatedAt: string;
  postDetails: SharedPostDialogDetailData[];
}
