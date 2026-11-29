import { Transaction } from 'sequelize';
import CompanyMaster, {
  CompanyMasterModelAttribute,
} from '@s/common/sequelize/models/companyMaster';

export interface CompanyMasterDao {
  /**
   * 登録されている会社。未登録のときはnull
   */
  findCompany(companyNumber: string): Promise<CompanyMaster | null>;

  /**
   * 指定した法人番号のうち、登録されている会社
   */
  findCompanies(companyNumbers: string[]): Promise<CompanyMaster[]>;

  /**
   * 会社が未登録のときだけ登録し、登録されている会社を返す。登録済みの会社の内容は変えない。
   * 同時に届いたほかの投稿が同じ会社の内容を確かめて書き換えないよう、返す行をトランザクションの終了までロックする
   */
  createCompanyIfAbsent(
    company: CompanyMasterModelAttribute,
    transaction: Transaction,
  ): Promise<CompanyMaster>;
}
