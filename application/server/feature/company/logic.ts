import { inject, injectable } from 'inversify';
import { CompanyLogic } from './interface/logic';
import { CompanyListGetResponse } from './definition/companyGetResponse';
import { CompanyResponseCreationParameterItem } from './definition/companyResponseCreationParameter';
import { types } from '@s/common/dependencyInjection/types';
import { SharedPostDao } from '@s/commonBL/dao/sharedPost/interface/dao';
import { CompanyMasterDao } from '@s/commonBL/dao/company/interface/dao';
import { StringUtil } from '@c/util/stringUtil';

@injectable()
export class CompanyLogicImpl implements CompanyLogic {
  private sharedPostDao: SharedPostDao;
  private companyMasterDao: CompanyMasterDao;

  constructor(
    @inject(types.SharedPostDao) sharedPostDao: SharedPostDao,
    @inject(types.CompanyMasterDao) companyMasterDao: CompanyMasterDao,
  ) {
    this.sharedPostDao = sharedPostDao;
    this.companyMasterDao = companyMasterDao;
  }

  public async createCompanyResponseByFetchingCompanyMaster(
    parameters: CompanyResponseCreationParameterItem[],
    userId: string,
  ): Promise<CompanyListGetResponse[]> {
    const companyNumberList = parameters.map((x) => x.companyNumber);
    // 未ログイン（userIdが空文字）のときは自分の投稿がない
    // 法人番号は重複しない想定であるため、SetにせずListのまま検索
    const postedCompanies = StringUtil.isEmpty(userId)
      ? []
      : await this.sharedPostDao.getNonReportedAliveByUserAndCompanyNumbers(
          userId,
          companyNumberList,
        );
    const postedCompanyNumbers = postedCompanies.map((x) => x.companyNumber);
    const registeredCompanies =
      await this.companyMasterDao.findCompanies(companyNumberList);
    const registeredCompanyOf = new Map(
      registeredCompanies.map((x) => [x.companyNumber, x]),
    );

    return parameters.map<CompanyListGetResponse>((x) => {
      const registeredCompany = registeredCompanyOf.get(x.companyNumber);
      return {
        number: x.companyNumber,
        // TODO:将来的に会社名はユーザの使用言語によって英語・日本語を切り替える
        name: x.japaneseName,
        homepageUrl: StringUtil.ifEmpty(registeredCompany?.homepageUrl),
        imageUrl: StringUtil.ifEmpty(registeredCompany?.imageUrl),
        isPostedByLoginUser: postedCompanyNumbers.includes(x.companyNumber),
      };
    });
  }
}
