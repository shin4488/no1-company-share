import { inject, injectable } from 'inversify';
import { SharedPostGetResponse } from './definition/sharedPostGetResponse';
import { SharedPostService } from './interface/service';
import { SharedPostPostParameter } from './definition/sharedPostPostParameter';
import {
  SharedPostPostResponse,
  SharedPostPostResponseItem,
} from './definition/sharedPostPostResponse';
import { SharedPostSaveLogic } from './interface/saveLogic';
import { SharedPostComplexValidator } from './interface/complexValidator';
import { SharedPostPutParameter } from './definition/sharedPostPutParameter';
import {
  SharedPostPutResponse,
  SharedPostPutResponseItem,
} from './definition/sharedPostPutResponse';
import { SharedPostGetParameter } from './definition/sharedPostGetParameter';
import { SharedPostDeleteParameter } from './definition/sharedPostDeleteParameter';
import { ReportPostParameter } from './definition/reportPostParameter';
import { types } from '@s/common/dependencyInjection/types';
import { SequelizeHandler } from '@s/common/sequelize/logic/interface/SequelizeHandler';
import CompanyMaster from '@s/common/sequelize/models/companyMaster';
import SharedPost from '@s/common/sequelize/models/sharedPost';
import { SharedPostParameterDto } from '@s/commonBL/dao/sharedPost/definition/sharedPostParameterDto';
import { SharedPostLogic } from '@s/commonBL/sharedPost/interface/logic';
import { SharedPostDao } from '@s/commonBL/dao/sharedPost/interface/dao';

// pg_advisory_xact_lockの1つ目のキー。ほかの用途のロックとキーが重ならないよう、投稿の作成を表す値にする
const insertSharedPostLockKind = 1;

@injectable()
export class SharedPostServiceImpl implements SharedPostService {
  private sequelizeHandler: SequelizeHandler;
  private complexValidator: SharedPostComplexValidator;
  private saveLogic: SharedPostSaveLogic;
  private sharedPostLogic: SharedPostLogic;
  private sharedPostDao: SharedPostDao;

  constructor(
    @inject(types.SequelizeHandler) sequelizeHandler: SequelizeHandler,
    @inject(types.SharedPostComplexValidator)
    complexValidator: SharedPostComplexValidator,
    @inject(types.SharedPostSaveLogic) saveLogic: SharedPostSaveLogic,
    @inject(types.SharedPostLogic) sharedPostLogic: SharedPostLogic,
    @inject(types.SharedPostDao) sharedPostDao: SharedPostDao,
  ) {
    this.sequelizeHandler = sequelizeHandler;
    this.complexValidator = complexValidator;
    this.saveLogic = saveLogic;
    this.sharedPostLogic = sharedPostLogic;
    this.sharedPostDao = sharedPostDao;
  }

  public async getAliveSharedPosts(
    parameter: SharedPostGetParameter,
  ): Promise<SharedPostGetResponse> {
    const parameterDto: SharedPostParameterDto = {
      limit: parameter.limit,
      postId: parameter.postId,
      userId: parameter.userId,
      isMyPostOnly: parameter.isMyPostOnly,
      isMyBookmarkOnly: false,
      baseDateTime: parameter.baseDateTime,
    };
    const responsePosts =
      await this.sharedPostLogic.getSharedPosts(parameterDto);
    const response: SharedPostGetResponse = {
      posts: responsePosts,
    };

    return response;
  }

  public async insertSharedPosts(
    parameter: SharedPostPostParameter,
  ): Promise<SharedPostPostResponse> {
    await this.complexValidator.validateForInsert(parameter);

    const posts = parameter.posts;
    const companyImageUrls = await Promise.all(
      posts.map((post) =>
        this.saveLogic.getCompanyImageUrl(
          post.companyNumber,
          post.companyHomepageUrl,
        ),
      ),
    );
    const response: SharedPostPostResponse = { posts: [] };
    await this.sequelizeHandler.transact(async (transaction) => {
      // 同じユーザーの投稿が同時に届くと、どちらも上の検査を通って同じ企業の投稿が2件保存される。
      // 検査から保存までをユーザーごとのロックで1件ずつ行い、ロックを取ってから検査し直す。
      // ロックはトランザクションの終了で外れる。ユーザーIDのハッシュが別のユーザーと重なっても、待つだけになる
      await this.sequelizeHandler.sequelize.query(
        'SELECT pg_advisory_xact_lock(:lockKind, hashtext(:userId))',
        {
          replacements: {
            lockKind: insertSharedPostLockKind,
            userId: parameter.userId,
          },
          transaction,
        },
      );
      await this.complexValidator.validateSameCompanyPostsInTransaction(
        parameter,
        transaction,
      );

      // 会社マスタは、未登録の会社と、登録されていないホームページURLだけを登録する
      // TODO:将来的には複数件一括で登録したい
      response.posts = await Promise.all(
        posts.map<Promise<SharedPostPostResponseItem>>(async (post, index) => {
          const responseItem = await this.saveLogic.createModels(
            post,
            companyImageUrls[index],
            transaction,
            async (company: CompanyMaster): Promise<SharedPost> => {
              // 同じユーザー・同じ企業の有効な投稿は1件だけだが、通報・削除された投稿のレコードは残るため、投稿IDには作成日時も含める
              const postId = this.saveLogic.createSharedPostId({
                companyNumber: post.companyNumber,
                userId: parameter.userId,
              });
              const createdPost = await company.createSharedPost(
                {
                  id: postId,
                  userId: parameter.userId,
                  isDeleted: false,
                  isReported: false,
                  remarks: post.remarks,
                },
                {
                  transaction,
                },
              );
              return createdPost;
            },
          );

          return {
            key: post.key,
            id: responseItem.id,
            updatedAt: responseItem.updatedAt,
          };
        }),
      );
    });

    return response;
  }

  public async updateSharedPosts(
    parameter: SharedPostPutParameter,
  ): Promise<SharedPostPutResponse> {
    await this.complexValidator.validateForUpdate(parameter);

    const posts = parameter.posts;
    const companyImageUrls = await Promise.all(
      posts.map((post) =>
        this.saveLogic.getCompanyImageUrl(
          post.companyNumber,
          post.companyHomepageUrl,
        ),
      ),
    );
    const response: SharedPostPutResponse = { posts: [] };
    await this.sequelizeHandler.transact(async (transaction) => {
      // 会社マスタは、未登録の会社と、登録されていないホームページURLだけを登録する
      // TODO:将来的には複数件一括で登録したい
      response.posts = await Promise.all(
        posts.map<Promise<SharedPostPutResponseItem>>(async (post, index) => {
          const responseItem = await this.saveLogic.createModels(
            post,
            companyImageUrls[index],
            transaction,
            async (): Promise<SharedPost> => {
              const postId = post.id;
              // 投稿ID・会社・投稿者・削除と通報の状態は変えない。検査の後に削除・通報されても、元に戻さないため
              await SharedPost.update(
                {
                  remarks: post.remarks,
                },
                {
                  where: {
                    id: postId,
                  },
                  transaction,
                },
              );
              const updatedSharedPost = await SharedPost.findByPk(postId, {
                transaction,
              });
              // 更新処理成功後であるため、検索結果はnullになり得ない想定
              return updatedSharedPost as SharedPost;
            },
          );

          return {
            id: responseItem.id,
            updatedAt: responseItem.updatedAt,
          };
        }),
      );
    });

    return response;
  }

  public async deleteSharedPostsLogically(
    parameter: SharedPostDeleteParameter,
  ): Promise<void> {
    await this.complexValidator.validateForDelete(parameter);

    await this.sequelizeHandler.transact(async (transaction) => {
      const parameterPosts = parameter.posts;
      const logicalDeletedPostIds = parameterPosts.map((x) => x.id);
      await this.sharedPostDao.updateForLogicalDelete(
        logicalDeletedPostIds,
        transaction,
      );
    });
  }

  public async reportSharedPosts(
    parameter: ReportPostParameter,
  ): Promise<void> {
    await this.complexValidator.validateForReport(parameter);

    await this.sequelizeHandler.transact(async (transaction) => {
      const parameterPosts = parameter.posts;
      for (const post of parameterPosts) {
        // 既に同じ投稿が通報されている場合は、既存の通報詳細を上書き
        await SharedPost.update(
          {
            reportDetail: post.reportDetail,
            isReported: true,
          },
          {
            where: {
              id: post.id,
            },
            transaction,
          },
        );
      }
    });
  }
}
