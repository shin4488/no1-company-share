/**
 * 会社ホームページURLに求める条件。保存した値は画面のリンク先になり、OG画像の取得ではサーバーが取得しに行くため、どちらの検査でもhttp・httpsのスキームを必須にする
 */
export const httpUrlOptions = {
  protocols: ['http', 'https'],
  require_protocol: true,
};
