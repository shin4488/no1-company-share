import { inject, injectable } from 'inversify';
import { Transaction } from 'sequelize';
import { SharedPostIdCreationParameter } from './definition/sharedPostIdCreationParameter';
import { SharedPostSaveLogic } from './interface/saveLogic';
import { SharedPostSaveParameter } from './definition/sharedPostSaveParameter';
import { SharedPostSaveResult } from './definition/sharedPostSaveResult';
import { types } from '@s/common/dependencyInjection/types';
import { DateHandler } from '@s/common/date/interface/dateHandler';
import { StringUtil } from '@c/util/stringUtil';
import companyMaster from '@s/common/sequelize/models/companyMaster';
import sharedPost from '@s/common/sequelize/models/sharedPost';
import { CompanyMasterDao } from '@s/commonBL/dao/company/interface/dao';
import { ArrayUtil } from '@c/util/arrayUtil';
import { OpenGraphLogic } from '@s/commonBL/openGraph/interface/logic';
import { OpenGraphType } from '@s/commonBL/openGraph/definition/openGraphType';

@injectable()
export class SharedPostSaveLogicImpl implements SharedPostSaveLogic {
  private companyMasterDao: CompanyMasterDao;
  private dateHandler: DateHandler;
  private openGraphLogic: OpenGraphLogic;

  constructor(
    @inject(types.CompanyMasterDao) companyMasterDao: CompanyMasterDao,
    @inject(types.DateHandler) dateHandler: DateHandler,
    @inject(types.OpenGraphLogic) openGraphLogic: OpenGraphLogic,
  ) {
    this.companyMasterDao = companyMasterDao;
    this.dateHandler = dateHandler;
    this.openGraphLogic = openGraphLogic;
  }

  // 会社画像は日次バッチでデータ保存するが、バッチ実行まではデータ保存されないため会社マスタ作成時に一度画像保存しておく
  public async getCompanyImageUrl(
    companyNumber: string,
    companyHomepageUrl: string,
  ): Promise<string> {
    const company = await this.companyMasterDao.findCompany(companyNumber);
    if (StringUtil.isNotEmpty(company?.homepageUrl)) {
      return '';
    }

    const ogResult = await this.openGraphLogic.getOpenGraph(
      companyHomepageUrl,
      [OpenGraphType.IMAGE],
    );
    return ogResult.image;
  }

  public async createModels(
    parameter: SharedPostSaveParameter,
    companyImageUrl: string,
    transaction: Transaction,
    createSharedPost: (company: companyMaster) => Promise<sharedPost>,
  ): Promise<SharedPostSaveResult> {
    const company = await this.companyMasterDao.createCompanyIfAbsent(
      {
        companyNumber: parameter.companyNumber,
        companyJapaneseName: parameter.companyName,
        homepageUrl: parameter.companyHomepageUrl,
        imageUrl: companyImageUrl,
      },
      transaction,
    );
    // 会社名・ホームページURLは同じ会社のほかのユーザーの投稿にも表示されるため、登録済みの内容を投稿の入力で変えない
    if (
      StringUtil.isEmpty(company.homepageUrl) &&
      StringUtil.isNotEmpty(parameter.companyHomepageUrl)
    ) {
      await company.update(
        {
          homepageUrl: parameter.companyHomepageUrl,
          imageUrl: companyImageUrl,
        },
        { transaction },
      );
    }

    const createdPost = await createSharedPost(company);

    // 投稿詳細はリクエストの内容で全件置換する。upsertだけでは、利用者が削除した明細が残ってしまう。
    const currentDetails = await createdPost.getSharedPostDetails({
      transaction,
    });
    if (ArrayUtil.isNotEmpty(currentDetails)) {
      await Promise.all(
        currentDetails.map(async (x) => await x.destroy({ transaction })),
      );
    }

    const details = parameter.postDetails;
    await Promise.all(
      details.map(async (detail, index) => {
        await createdPost.createSharedPostDetail(
          {
            id: index,
            no1Content: detail.no1Content,
            no1Division: Number(detail.no1Division),
          },
          {
            transaction,
          },
        );
      }),
    );

    return {
      id: createdPost.id,
      updatedAt: createdPost.updatedAt.toISOString(),
      companyName: StringUtil.ifEmpty(company.companyJapaneseName),
      companyHomepageUrl: StringUtil.ifEmpty(company.homepageUrl),
      companyImageUrl: StringUtil.ifEmpty(company.imageUrl),
    };
  }

  // 投稿IDは法人番号13桁・ユーザID28文字・作成日時17桁（年月日時分秒ミリ秒）を連結した58文字で、shared_post.idのVARCHAR(58)に収まる
  public createSharedPostId(parameter: SharedPostIdCreationParameter): string {
    const currentDate = this.dateHandler.getCurrentDate();
    const month = currentDate.getMonth() + 1;
    const paddingMonth = this.padZeroByTwoDigitString(month);
    const date = currentDate.getDate();
    const paddingDate = this.padZeroByTwoDigitString(date);
    const hour = currentDate.getHours();
    const paddingHour = this.padZeroByTwoDigitString(hour);
    const minute = currentDate.getMinutes();
    const paddingMinute = this.padZeroByTwoDigitString(minute);
    const second = currentDate.getSeconds();
    const paddingSecond = this.padZeroByTwoDigitString(second);
    const milliSecond = currentDate.getMilliseconds();
    const paddingMilliSecond = this.padZeroByTwoDigitString(milliSecond, 3);
    const joinedDateTimeString =
      `${currentDate.getFullYear()}${paddingMonth}${paddingDate}` +
      `${paddingHour}${paddingMinute}${paddingSecond}${paddingMilliSecond}`;
    const companyNumber = parameter.companyNumber;
    const userId = parameter.userId;
    const postId = `${companyNumber}${userId}${joinedDateTimeString}`;

    return postId;
  }

  private padZeroByTwoDigitString(
    value: number,
    maxLength: number = 2,
  ): string {
    return StringUtil.toString(value).padStart(maxLength, '0');
  }
}
