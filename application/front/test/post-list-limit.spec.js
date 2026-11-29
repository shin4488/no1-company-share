// @vitest-environment node
import 'reflect-metadata';
import express from 'express';
import { appContainer } from '../../server/common/dependencyInjection/inversify.config';
import { types } from '../../server/common/dependencyInjection/types';
import { ApiResponseHandlerImpl } from '../../server/common/apiResponse/apiResponseHandler';
import { catchError } from '../../server/common/middleware/appErrorHandler';
import { sharedPostRouter } from '../../server/feature/sharedPost/controller';
import { bookmarkRouter } from '../../server/feature/bookmark/controller';

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: () => Promise.resolve({ uid: 'user-a' }),
  }),
}));
vi.mock('../../server/common/dependencyInjection/inversify.config', () => ({
  appContainer: { get: vi.fn() },
}));

// ルート、入力検査、エラー変換は本物を使い、DBを使うサービスだけを差し替える
const service = {
  getAliveSharedPosts: vi.fn(),
  getBookmarks: vi.fn(),
};
let server;
let base;

beforeAll(async () => {
  const app = express();
  app.use('/api/v1', sharedPostRouter, bookmarkRouter);
  app.use(catchError);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
beforeEach(() => {
  vi.clearAllMocks();
  service.getAliveSharedPosts.mockResolvedValue({ posts: [] });
  service.getBookmarks.mockResolvedValue({ posts: [] });
  appContainer.get.mockImplementation((type) => {
    if (type === types.ApiResponseHandler) {
      return new ApiResponseHandlerImpl();
    }
    if (type === types.LogHandler) {
      return { error: vi.fn() };
    }
    if ([types.SharedPostService, types.BookmarkService].includes(type)) {
      return service;
    }
    throw new Error(`Unexpected dependency ${String(type)}`);
  });
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe.each([
  ['投稿一覧', '/shared-posts/', 'getAliveSharedPosts'],
  ['お気に入り一覧', '/bookmarked-posts/', 'getBookmarks'],
])('%sの取得件数上限', (_, path, operation) => {
  const get = (query) =>
    fetch(`${base}${path}${query}`, {
      headers: { authorization: 'Bearer test-token' },
    });

  test.each([
    ['1', 1],
    ['12', 12],
    ['100', 100],
  ])('limit=%s は、その件数を上限として取得する', async (value, limit) => {
    expect((await get(`?limit=${value}`)).status).toBe(200);
    expect(service[operation]).toHaveBeenCalledWith(
      expect.objectContaining({ limit }),
    );
  });

  test('limitを省略すると、100件を上限として取得する', async () => {
    expect((await get('')).status).toBe(200);
    expect(service[operation]).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 100 }),
    );
  });

  test.each(['0', '101', '-1', '1.5', '1e2', '100000000000000000000', 'abc'])(
    'limit=%s は400で拒否し、取得しない',
    async (value) => {
      const response = await get(`?limit=${value}`);
      expect(response.status).toBe(400);
      expect((await response.json()).messages).toEqual([
        { message: '取得件数上限:1以上100以下の整数を入力してください。' },
      ]);
      expect(service[operation]).not.toHaveBeenCalled();
    },
  );
});
