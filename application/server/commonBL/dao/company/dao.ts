import { injectable } from 'inversify';
import { Transaction } from 'sequelize';
import { CompanyMasterDao } from './interface/dao';
import CompanyMaster, {
  CompanyMasterModelAttribute,
} from '@s/common/sequelize/models/companyMaster';

@injectable()
export class CompanyMasterDaoImpl implements CompanyMasterDao {
  public async findCompany(
    companyNumber: string,
  ): Promise<CompanyMaster | null> {
    return await CompanyMaster.findByPk(companyNumber);
  }

  public async findCompanies(
    companyNumbers: string[],
  ): Promise<CompanyMaster[]> {
    return await CompanyMaster.findAll({
      where: { companyNumber: companyNumbers },
    });
  }

  public async createCompanyIfAbsent(
    company: CompanyMasterModelAttribute,
    transaction: Transaction,
  ): Promise<CompanyMaster> {
    // 同じ会社の最初の投稿が同時に届いても、主キーの重複でどちらかを失敗させない
    await CompanyMaster.bulkCreate(
      [
        {
          companyNumber: company.companyNumber,
          companyJapaneseName: company.companyJapaneseName,
          imageUrl: company.imageUrl,
          homepageUrl: company.homepageUrl,
        },
      ],
      { ignoreDuplicates: true, transaction },
    );
    const registeredCompany = await CompanyMaster.findByPk(
      company.companyNumber,
      { transaction, lock: transaction.LOCK.NO_KEY_UPDATE },
    );
    // 直前に登録を試みているため、検索結果はnullになり得ない想定
    return registeredCompany as CompanyMaster;
  }
}
