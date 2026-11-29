// @vitest-environment node
import 'reflect-metadata';
import { createServer } from 'node:http';
import { getAuth } from 'firebase-admin/auth';
import { apiRateLimiter } from '../../server/common/middleware/apiRateLimit';
import { appContainer } from '../../server/common/dependencyInjection/inversify.config';
import { types } from '../../server/common/dependencyInjection/types';
import { ApiResponseHandlerImpl } from '../../server/common/apiResponse/apiResponseHandler';

vi.mock('firebase-admin/auth', () => ({ getAuth: vi.fn() }));
vi.mock('../../server/common/dependencyInjection/inversify.config', () => ({
  appContainer: { get: vi.fn() },
}));

// HTTP、本番と同じAPIのアプリ（転送ヘッダーの信頼設定を含む）、認証ミドルウェア、実ルート、入力検証、エラー変換は本物を使う。
// Firebaseの検証と、ログ出力、DB・外部APIに接続するサービスだけを境界で差し替える。
const service = {
  save: vi.fn(),
  getBookmarks: vi.fn(),
  postNewBookmarks: vi.fn(),
  deleteBookmarks: vi.fn(),
  getAliveSharedPosts: vi.fn(),
  insertSharedPosts: vi.fn(),
  updateSharedPosts: vi.fn(),
  deleteSharedPostsLogically: vi.fn(),
  reportSharedPosts: vi.fn(),
  getOpenGraph: vi.fn(),
  getCompanies: vi.fn(),
};
const validUser = {
  iconImageUrl: 'https://example.com/icon.png',
  displayedName: '利用者',
};
const routes = [
  ['POST', '/users/', validUser, 'save'],
  ['GET', '/bookmarked-posts/post-1', undefined, 'getBookmarks'],
  ['POST', '/bookmarked-posts/post-1', {}, 'postNewBookmarks'],
  ['DELETE', '/bookmarked-posts/post-1', {}, 'deleteBookmarks'],
  ['GET', '/shared-posts/post-1', undefined, 'getAliveSharedPosts'],
  ['POST', '/shared-posts/', { posts: [] }, 'insertSharedPosts'],
  ['PUT', '/shared-posts/post-1', { posts: [] }, 'updateSharedPosts'],
  [
    'DELETE',
    '/shared-posts/post-1',
    { posts: [] },
    'deleteSharedPostsLogically',
  ],
  ['POST', '/reported-shared-posts/', { posts: [] }, 'reportSharedPosts'],
  ['GET', '/companies/?companyName=a', undefined, 'getCompanies'],
  ['POST', '/development/users', {}, null],
];
// 文書用のアドレス。clientA・clientBはリバースプロキシの先にいる利用者、directPeerはプロキシを通さずに接続してきた相手
const clientA = '203.0.113.1';
const clientB = '203.0.113.2';
const directPeer = '198.51.100.7';
const servers = [];
let base;
let directBase;
let user;
let sequence = 0;
const keys = new Set();

function mockContainer() {
  appContainer.get.mockImplementation((type) => {
    if (type === types.ApiResponseHandler) {
      return new ApiResponseHandlerImpl();
    }
    if (type === types.LogHandler) {
      return {
        log: vi.fn(),
        error: vi.fn(),
        getAccessLoggerMiddleware: () => (_request, _response, next) => next(),
      };
    }
    if (type === types.SequelizeHandler) {
      return {};
    }
    if (
      [
        types.UserService,
        types.BookmarkService,
        types.SharedPostService,
        types.OpenGraphService,
        types.CompanyService,
      ].includes(type)
    ) {
      return service;
    }
    throw new Error('Unexpected DB access');
  });
}
async function listen(handler) {
  const server = createServer(handler).listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

beforeAll(async () => {
  // 開発用のルートも対象にするため、ルートを登録する前に開発環境にする
  vi.stubEnv('NODE_ENV', 'development');
  mockContainer();
  const { default: app } = await import('../../server/index');
  base = await listen(app);
  // テストの接続はすべてループバックから届くため、接続元のアドレスだけを差し替える
  directBase = await listen((incoming, outgoing) => {
    Object.defineProperty(incoming.socket, 'remoteAddress', {
      value: directPeer,
      configurable: true,
    });
    app(incoming, outgoing);
  });
});
beforeEach(() => {
  vi.clearAllMocks();
  user = `rate-test-${++sequence}`;
  getAuth.mockReturnValue({
    verifyIdToken: (token) => {
      if (!token.startsWith('valid:')) {
        return Promise.reject(new Error('invalid token'));
      }
      return Promise.resolve({ uid: token.slice(6) });
    },
  });
  mockContainer();
});
afterEach(() => {
  for (const key of keys) {
    apiRateLimiter.resetKey(key);
  }
  keys.clear();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  for (const server of servers) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

async function request(
  method,
  path,
  body,
  { uid = user, alias = false, headers = {}, direct = false } = {},
) {
  keys.add(`user:${uid}`);
  for (const address of ['127.0.0.1', clientA, clientB, directPeer]) {
    keys.add(`ip:${address}`);
  }
  return await fetch(
    `${direct ? directBase : base}/api/v1${alias ? '/localhost' : ''}${path}`,
    {
      method,
      headers: {
        'content-type': 'application/json',
        ...(uid ? { authorization: `valid:${uid}` } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
}
// 未ログインの一覧取得を、転送ヘッダー forwardedFor（省略時はなし）で送る
function readAnonymously(forwardedFor, options = {}) {
  return request('GET', '/shared-posts/', undefined, {
    uid: null,
    headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
    ...options,
  });
}
function remaining(response) {
  return Number(response.headers.get('ratelimit').match(/r=(\d+)/)[1]);
}
async function exhaust(options = {}) {
  // 並行リクエストでも120件だけ許可されることを後続の429と合わせて確認。
  const responses = await Promise.all(
    Array.from({ length: 120 }, (_, i) =>
      request('GET', '/shared-posts/', undefined, {
        alias: i % 2 === 0,
        ...options,
      }),
    ),
  );
  expect(responses.every((response) => response.status === 200)).toBe(true);
}

test.each(routes.slice(0, 10))(
  '%s %s の正常処理とサービス呼び出しを維持する',
  async (method, path, body, operation) => {
    const response = await request(method, path, body);
    expect(response.status).toBe(200);
    expect(service[operation]).toHaveBeenCalledTimes(1);
    expect(response.headers.get('ratelimit')).toContain('r=119');
  },
);

test.each(routes)(
  '%s %s は両URLで上限後にDB処理を呼ばず、ログイン中は転送ヘッダーに関係なく利用者ごとに数える',
  async (method, path, body) => {
    await exhaust();
    vi.clearAllMocks();
    for (const alias of [false, true]) {
      const response = await request(method, path, body, {
        alias,
        headers: { 'x-forwarded-for': '192.0.2.2' },
      });
      expect(response.status).toBe(429);
      expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
      expect((await response.json()).messages[0].message).toContain('再試行');
    }
    for (const operation of Object.values(service)) {
      expect(operation).not.toHaveBeenCalled();
    }
    expect(
      (await request('POST', '/users/', validUser, { uid: `${user}-other` }))
        .status,
    ).toBe(200);
  },
);

test('未認証・偽造トークンは401で、偽のUIDヘッダーから認証枠を消費できない', async () => {
  for (const authorization of ['', 'null', 'undefined', 'forged']) {
    const response = await request('POST', '/users/', validUser, {
      headers: { authorization, 'x-test-verified-user': user },
    });
    expect(response.status).toBe(401);
  }
  expect(service.save).not.toHaveBeenCalled();
  const valid = await request('POST', '/users/', validUser);
  expect(valid.status).toBe(200);
  expect(valid.headers.get('ratelimit')).toContain('r=119');
});

test('転送ヘッダーのない匿名の公開GETは接続元のIP枠を使い、Forwardedヘッダーや無効トークンで回避できない', async () => {
  await exhaust({ uid: null });
  const response = await request('GET', '/shared-posts/', undefined, {
    uid: null,
    alias: true,
    headers: {
      authorization: 'forged',
      forwarded: `for=${clientA}`,
    },
  });
  expect(response.status).toBe(429);
  expect((await request('GET', '/shared-posts/')).status).toBe(200);
});

test('ループバックから届いた転送ヘッダーは、右端のアドレスごとに匿名の枠を数える', async () => {
  const responses = await Promise.all(
    Array.from({ length: 120 }, () => readAnonymously(clientA)),
  );
  expect(responses.every((response) => response.status === 200)).toBe(true);
  expect((await readAnonymously(clientA)).status).toBe(429);
  for (const other of [clientB, undefined]) {
    const response = await readAnonymously(other);
    expect(response.status).toBe(200);
    expect(remaining(response)).toBe(119);
  }
});

test('利用者が転送ヘッダーの先頭に偽のアドレスを足しても、右端の接続元の枠で数える', async () => {
  const forged = [clientB, '127.0.0.1', '192.0.2.9', `${clientB}, 127.0.0.1`];
  const responses = await Promise.all(
    Array.from({ length: 120 }, (_, i) =>
      readAnonymously(`${forged[i % forged.length]}, ${clientA}`),
    ),
  );
  expect(responses.every((response) => response.status === 200)).toBe(true);
  for (const forwardedFor of [clientA, `${clientB}, ${clientA}`]) {
    expect((await readAnonymously(forwardedFor)).status).toBe(429);
  }
  // 偽って名乗られたアドレスの枠は減っていない
  expect(remaining(await readAnonymously(clientB))).toBe(119);
});

test.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])(
  'SSRが足したループバックのアドレス %s は飛ばし、ページを要求した接続元の枠で数える',
  async (loopback) => {
    expect(remaining(await readAnonymously(clientA))).toBe(119);
    expect(remaining(await readAnonymously(`${clientA}, ${loopback}`))).toBe(
      118,
    );
    expect(
      remaining(await readAnonymously(`${clientB}, ${clientA}, ${loopback}`)),
    ).toBe(117);
    expect(remaining(await readAnonymously(clientB))).toBe(119);
  },
);

test('リバースプロキシが転送ヘッダーを付けない間は、SSRからの要求も直接の要求と同じ枠で数える', async () => {
  expect(remaining(await readAnonymously())).toBe(119);
  expect(remaining(await readAnonymously('127.0.0.1'))).toBe(118);
  expect(remaining(await readAnonymously('::ffff:127.0.0.1'))).toBe(117);
});

test('ループバック以外から直接届いた要求の転送ヘッダーは信頼せず、接続元の枠で数える', async () => {
  const forged = [clientA, '127.0.0.1', `${clientA}, 127.0.0.1`, undefined];
  const responses = await Promise.all(
    Array.from({ length: 120 }, (_, i) =>
      readAnonymously(forged[i % forged.length], { direct: true }),
    ),
  );
  expect(responses.every((response) => response.status === 200)).toBe(true);
  for (const forwardedFor of [clientA, clientB, '127.0.0.1', undefined]) {
    expect((await readAnonymously(forwardedFor, { direct: true })).status).toBe(
      429,
    );
  }
  // ヘッダーで名乗られたアドレスとループバックの枠は減っていない
  expect(remaining(await readAnonymously(clientA))).toBe(119);
  expect(remaining(await readAnonymously())).toBe(119);
});

test('未ログインの会社検索も匿名のIP枠で数え、上限後は外部の会社検索を呼ばない', async () => {
  const search = (options) =>
    request('GET', '/companies/?companyName=a', undefined, options);
  const responses = await Promise.all(
    Array.from({ length: 120 }, () => search({ uid: null })),
  );
  expect(responses.every((response) => response.status === 200)).toBe(true);
  vi.clearAllMocks();
  expect((await search({ uid: null })).status).toBe(429);
  expect(
    (await request('GET', '/shared-posts/', undefined, { uid: null })).status,
  ).toBe(429);
  expect(service.getCompanies).not.toHaveBeenCalled();
  expect((await search()).status).toBe(200);
});

test('入力不正とサービス失敗は従来の400/500で返り、枠にも数える', async () => {
  const invalid = await request('POST', '/users/', { displayedName: '利用者' });
  expect(invalid.status).toBe(400);
  expect(service.save).not.toHaveBeenCalled();
  service.save.mockRejectedValueOnce(new Error('private database error'));
  const failed = await request('POST', '/users/', validUser);
  expect(failed.status).toBe(500);
  expect(JSON.stringify(await failed.json())).not.toContain(
    'private database error',
  );
  const valid = await request('POST', '/users/', validUser);
  expect(valid.status).toBe(200);
  expect(valid.headers.get('ratelimit')).toContain('r=117');
});

test('同時に150件到着しても120件だけを許可する', async () => {
  const responses = await Promise.all(
    Array.from({ length: 150 }, () => request('POST', '/users/', validUser)),
  );
  expect(responses.filter((response) => response.status === 200)).toHaveLength(
    120,
  );
  expect(responses.filter((response) => response.status === 429)).toHaveLength(
    30,
  );
  expect(service.save).toHaveBeenCalledTimes(120);
});

test('60秒の窓が過ぎると同じ利用者が再試行できる', async () => {
  // HTTPイベントと実タイマーは維持し、MemoryStoreが参照する時計だけ進める。
  vi.useFakeTimers({
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'performance',
      'hrtime',
      'queueMicrotask',
    ],
  });
  try {
    await exhaust();
    expect((await request('POST', '/users/', validUser)).status).toBe(429);
    vi.setSystemTime(Date.now() + 60001);
    const retried = await request('POST', '/users/', validUser);
    expect(retried.status).toBe(200);
    expect(retried.headers.get('ratelimit')).toContain('r=119');
  } finally {
    vi.useRealTimers();
  }
});

test.each([
  ['DELETE', 'deleteBookmarks'],
  ['POST', 'postNewBookmarks'],
])(
  '本文のない %s /bookmarked-posts/ は対象なしとして処理する',
  async (method, operation) => {
    const response = await request(method, '/bookmarked-posts/');
    expect(response.status).toBe(200);
    expect(service[operation]).toHaveBeenCalledWith({
      posts: [],
      userId: user,
    });
  },
);

test.each([
  [['https://example.com/'], 'pageUris=https%3A%2F%2Fexample.com%2F'],
  [
    ['https://example.com/a', 'https://example.com/b'],
    'pageUris=https%3A%2F%2Fexample.com%2Fa&pageUris=https%3A%2F%2Fexample.com%2Fb',
  ],
])('OGP取得は %j を配列として受け取る', async (pageUris, query) => {
  const response = await request('GET', `/open-graph/?${query}`);
  expect(response.status).toBe(200);
  expect(service.getOpenGraph).toHaveBeenCalledWith({ pageUris });
});

test.each([
  'pageUris=javascript%3Aalert(1)',
  'pageUris=https%3A%2F%2Fexample.com%2F&pageUris=not-a-url',
  Array.from(
    { length: 4 },
    (_, i) => `pageUris=https%3A%2F%2Fexample.com%2F${i}`,
  ).join('&'),
  '',
])('OGP取得は不正なURL・件数 %s を400で拒否する', async (query) => {
  const response = await request('GET', `/open-graph/?${query}`);
  expect(response.status).toBe(400);
  expect(service.getOpenGraph).not.toHaveBeenCalled();
});
