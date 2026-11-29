// @vitest-environment node

import axios from 'axios';
import SharedPost from '../../server/common/sequelize/models/sharedPost';
import { OpenGraphLogicImpl } from '../../server/commonBL/openGraph/logic';
import { SharedPostSaveLogicImpl } from '../../server/feature/sharedPost/saveLogic';
import { SharedPostServiceImpl } from '../../server/feature/sharedPost/service';

vi.mock('axios');

const companyNumber = '1000000000001';
// 会社ホームページは、ページのURLに og.png を付けたOG画像を返す
const imageOf = (homepageUrl) => `${homepageUrl}og.png`;

// 会社マスタの代わり。実際のDAOと同じく、未登録の会社だけを登録し、登録済みの会社はそのまま返す
function companyMasterOf(registered) {
  const row = (company) => ({
    ...company,
    update(values) {
      Object.assign(this, values);
      return Promise.resolve(this);
    },
    createSharedPost: () => Promise.resolve(savedPost()),
  });
  const rows = new Map(registered.map((x) => [x.companyNumber, row(x)]));
  return {
    findCompany: (number) => Promise.resolve(rows.get(number) ?? null),
    createCompanyIfAbsent(company) {
      if (!rows.has(company.companyNumber)) {
        rows.set(company.companyNumber, row(company));
      }
      return Promise.resolve(rows.get(company.companyNumber));
    },
    stored() {
      const { companyJapaneseName, homepageUrl, imageUrl } =
        rows.get(companyNumber);
      return { companyJapaneseName, homepageUrl, imageUrl };
    },
  };
}
const savedPost = () => ({
  id: 'post-1',
  updatedAt: new Date('2026-10-01T00:00:00.000Z'),
  getSharedPostDetails: () => Promise.resolve([]),
  createSharedPostDetail: () => Promise.resolve(),
});

// 検査とDBの操作だけを差し替え、会社マスタに登録する内容を決める処理とOG画像の取得は本物を使う
function serviceWith(companyMaster) {
  const saveLogic = new SharedPostSaveLogicImpl(
    companyMaster,
    { getCurrentDate: () => new Date('2026-10-01T00:00:00.000Z') },
    new OpenGraphLogicImpl(),
  );
  return new SharedPostServiceImpl(
    {
      transact: (task) => task({}),
      sequelize: { query: () => Promise.resolve() },
    },
    {
      validateForInsert: () => Promise.resolve(),
      validateSameCompanyPostsInTransaction: () => Promise.resolve(),
      validateForUpdate: () => Promise.resolve(),
    },
    saveLogic,
    {},
    {},
  );
}
const post = (companyName, companyHomepageUrl) => ({
  companyNumber,
  companyName,
  companyHomepageUrl,
  remarks: '',
  postDetails: [{ no1Content: '県内1位', no1Division: '1' }],
});

beforeEach(() => {
  axios.get.mockReset();
  axios.get.mockImplementation((url) =>
    Promise.resolve({
      status: 200,
      headers: {},
      data: `<html><head><meta property="og:image" content="${imageOf(url)}"></head></html>`,
    }),
  );
  vi.spyOn(SharedPost, 'update').mockResolvedValue([1]);
  vi.spyOn(SharedPost, 'findByPk').mockResolvedValue(savedPost());
});
afterEach(() => {
  vi.restoreAllMocks();
});

const firstUrl = 'https://first.example.com/';
const laterUrl = 'https://later.example.com/';
const registeredWith = (homepageUrl, imageUrl) => ({
  companyNumber,
  companyJapaneseName: '最初の会社名',
  homepageUrl,
  imageUrl,
});
// 応答が返す会社の情報を、会社マスタの項目名で表す
const companyIn = (response) => {
  const { companyName, companyHomepageUrl, companyImageUrl } =
    response.posts[0];
  return {
    companyJapaneseName: companyName,
    homepageUrl: companyHomepageUrl,
    imageUrl: companyImageUrl,
  };
};

describe.each([
  [
    '投稿の作成',
    (service, item) =>
      service.insertSharedPosts({ userId: 'user-b', posts: [item] }),
  ],
  [
    '投稿の更新',
    (service, item) =>
      service.updateSharedPosts({
        userId: 'user-b',
        posts: [{ id: 'post-1', ...item }],
      }),
  ],
])('%sで会社マスタに登録する内容', (_, save) => {
  test.each([
    ['別のURL', laterUrl],
    ['空のURL', ''],
  ])(
    'ホームページURLが登録済みの会社は、後から%sを入力しても、会社名・URL・画像を変えず、外部サイトへ要求しない。応答では登録済みの内容を返す',
    async (_, inputUrl) => {
      const companyMaster = companyMasterOf([
        registeredWith(firstUrl, imageOf(firstUrl)),
      ]);
      const response = await save(
        serviceWith(companyMaster),
        post('後からの会社名', inputUrl),
      );
      const registered = {
        companyJapaneseName: '最初の会社名',
        homepageUrl: firstUrl,
        imageUrl: imageOf(firstUrl),
      };
      expect(companyMaster.stored()).toEqual(registered);
      expect(companyIn(response)).toEqual(registered);
      expect(axios.get).not.toHaveBeenCalled();
    },
  );

  test('ホームページURLが登録されていない会社は、会社名を変えず、入力されたURLとその画像だけを登録し、応答でその内容を返す', async () => {
    const companyMaster = companyMasterOf([registeredWith('', '')]);
    const response = await save(
      serviceWith(companyMaster),
      post('後からの会社名', laterUrl),
    );
    const filled = {
      companyJapaneseName: '最初の会社名',
      homepageUrl: laterUrl,
      imageUrl: imageOf(laterUrl),
    };
    expect(companyMaster.stored()).toEqual(filled);
    expect(companyIn(response)).toEqual(filled);
  });

  test('ホームページURLが登録されていない会社に、URLを入力せずに保存しても、登録内容を変えず、応答で登録済みの内容を返す', async () => {
    const companyMaster = companyMasterOf([registeredWith('', '')]);
    const response = await save(
      serviceWith(companyMaster),
      post('後からの会社名', ''),
    );
    const registered = {
      companyJapaneseName: '最初の会社名',
      homepageUrl: '',
      imageUrl: '',
    };
    expect(companyMaster.stored()).toEqual(registered);
    expect(companyIn(response)).toEqual(registered);
    expect(axios.get).not.toHaveBeenCalled();
  });
});

test('未登録の会社への投稿は、入力された会社名・URLとその画像で会社を登録し、応答でその内容を返す', async () => {
  const companyMaster = companyMasterOf([]);
  const response = await serviceWith(companyMaster).insertSharedPosts({
    userId: 'user-a',
    posts: [post('最初の会社名', firstUrl)],
  });
  const created = {
    companyJapaneseName: '最初の会社名',
    homepageUrl: firstUrl,
    imageUrl: imageOf(firstUrl),
  };
  expect(companyMaster.stored()).toEqual(created);
  expect(companyIn(response)).toEqual(created);
});
