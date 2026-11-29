import { Transaction } from 'sequelize';
import { SharedPostIdCreationParameter } from '../definition/sharedPostIdCreationParameter';
import { SharedPostSaveParameter } from '../definition/sharedPostSaveParameter';
import { SharedPostSaveResult } from '../definition/sharedPostSaveResult';
import SharedPost from '@s/common/sequelize/models/sharedPost';
import CompanyMaster from '@s/common/sequelize/models/companyMaster';

export interface SharedPostSaveLogic {
  /**
   * 会社ホームページのOG画像のURL。外部サイトの応答を待つ間にDBの接続と投稿のロックを持ち続けないよう、トランザクションの前に呼ぶ。
   * 会社のホームページURLが登録済みのときは、投稿でURLも画像も変えないため、外部サイトへ要求せず空文字を返す
   */
  getCompanyImageUrl(
    companyNumber: string,
    companyHomepageUrl: string,
  ): Promise<string>;

  /**
   * 会社が未登録なら入力の内容で登録する。登録済みなら会社名・ホームページURLを変えず、ホームページURLが登録されていないときだけ、入力のURLと画像を登録する。続けて、投稿と投稿詳細を保存する。
   * 結果には、保存後に登録されている会社の情報を含める
   */
  createModels(
    parameter: SharedPostSaveParameter,
    companyImageUrl: string,
    transaction: Transaction,
    createSharedPost: (company: CompanyMaster) => Promise<SharedPost>,
  ): Promise<SharedPostSaveResult>;

  createSharedPostId(parameter: SharedPostIdCreationParameter): string;
}
