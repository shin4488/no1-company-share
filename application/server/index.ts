import express, { json, urlencoded } from 'express';
import { getFirebaseApp } from '@s/firebaseApp';
import { appContainer } from '@s/common/dependencyInjection/inversify.config';
import { types } from '@s/common/dependencyInjection/types';
import { LogHandler } from '@s/common/logger/interface/LogHandler';
import { SequelizeHandler } from '@s/common/sequelize/logic/interface/SequelizeHandler';
import { logRequestResponse } from '@s/common/middleware/logger';
import { catchError } from '@s/common/middleware/appErrorHandler';
import { appRouter } from '@s/feature/router';

const logger = appContainer.get<LogHandler>(types.LogHandler);
// SequelizeHandlerImplのコンストラクタがSequelizeとモデルを初期化するため、モデルの静的メソッドを使う前にここで一度取得しておく
appContainer.get<SequelizeHandler>(types.SequelizeHandler);

getFirebaseApp();

const app = express();
app.disable('x-powered-by');
// 同じサーバのリバースプロキシとSSR（どちらもループバックから接続する）が付けたX-Forwarded-Forだけを信頼し、request.ipを利用者の接続元にする
app.set('trust proxy', 'loopback');
// JSONのリクエストボディを解析する。解析対象がないリクエストではbodyはundefinedのまま
app.use(json());
app.use(urlencoded({ extended: true }));
// アクセスログをログファイルに出力
const accessLoggerMiddleware = logger.getAccessLoggerMiddleware();
app.use(accessLoggerMiddleware);
app.use(logRequestResponse);

// 投稿一覧の取得はSSRとブラウザのどちらでも /localhost 付きのパスを使うため、同じAPIへ渡す
app.use('/api/v1/localhost', appRouter);
app.use('/api/v1', appRouter);

// 例外発生キャッチ用のミドルウェアはルーティング後に追加する必要がある
// 参照：「エラー処理を記述する」：https://expressjs.com/ja/guide/error-handling.html
app.use(catchError);

export default app;
