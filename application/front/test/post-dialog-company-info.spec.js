import axios from 'axios';
import { mount, flushPromises } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import SharedPostDialog from '../components/SharedPostDialog.vue';

// jsdomにないブラウザAPIのうち、Vuetifyのメニュー表示が使うもの
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.visualViewport ??= Object.assign(new EventTarget(), {
  width: 1024,
  height: 768,
  offsetLeft: 0,
  offsetTop: 0,
  scale: 1,
});

const registeredUrl = 'https://x.example.jp/';
const registeredImage = 'https://x.example.jp/og.png';
const typedUrl = 'https://other.example.com/';
const typedUrlImage = 'https://other.example.com/og.png';
const hint = '登録済みのURLは変更できません。';

// 会社検索は、ホームページURLが登録済みの会社Xと、登録されていない会社Yを返す
const companyX = {
  number: '1000000000001',
  name: '株式会社Ｘ',
  homepageUrl: registeredUrl,
  imageUrl: registeredImage,
  isPostedByLoginUser: false,
};
const companyY = {
  number: '1000000000002',
  name: '株式会社Ｙ',
  homepageUrl: '',
  imageUrl: '',
  isPostedByLoginUser: false,
};

// 送信直前で要求を記録する。投稿の作成・更新の応答が返す会社の情報は、テストごとに決める。
// OG画像の取得は、テストが待たせることができる
let openGraphReady;
function mountDialog(savedCompany = {}) {
  const requests = [];
  const api = axios.create({
    adapter: async (config) => {
      const request = {
        method: config.method,
        url: config.url,
        body: config.data === undefined ? undefined : JSON.parse(config.data),
      };
      requests.push(request);
      if (request.url === '/open-graph/') {
        await openGraphReady;
      }
      const data =
        request.url === '/companies/'
          ? { companies: [companyX, companyY] }
          : request.url === '/open-graph/'
            ? { openGraphList: [{ imageUri: typedUrlImage }] }
            : {
                posts: [
                  {
                    id: 'post-1',
                    updatedAt: '2026-10-01T00:00:00.000Z',
                    ...savedCompany,
                  },
                ],
              };
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { messages: [], data },
      };
    },
  });
  const wrapper = mount(SharedPostDialog, {
    attachTo: document.body,
    props: { no1Divisions: [{ text: '世界一', value: '1' }] },
    global: {
      plugins: [createVuetify({ components, directives })],
      stubs: { ConfirmDialog: true, Spinner: true },
      mocks: {
        $axios: api,
        $accessor: {
          spinnerOverlay: { open: (task) => task() },
          snackBarInfo: { open: vi.fn() },
        },
      },
    },
  });
  return { wrapper, requests };
}

const dialogParameter = (post) => ({
  postId: '',
  companyNumber: '',
  companyName: '',
  companyHomepageUrl: '',
  companyImageUrl: '',
  remarks: '',
  updatedAt: '',
  postDetails: [{ postDetailId: 0, no1Content: '県内1位', no1Division: '1' }],
  ...post,
});

// 新しい投稿として開く。企業以外の必須項目は入力済みにする
async function openNewPost(savedCompany) {
  const { wrapper, requests } = mountDialog(savedCompany);
  const result = wrapper.vm.open(dialogParameter());
  await flushPromises();
  return { wrapper, requests, result };
}

// 会社Xまたは会社Yの、既存の投稿の編集として開く
async function openExistingPost(post, savedCompany) {
  const { wrapper, requests } = mountDialog(savedCompany);
  const result = wrapper.vm.open(
    dialogParameter({
      postId: 'post-1',
      updatedAt: '2026-09-01T00:00:00.000Z',
      ...post,
    }),
  );
  await flushPromises();
  return { wrapper, requests, result };
}

async function selectCompany(company) {
  const input = document.querySelector('.v-autocomplete input');
  input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  input.focus();
  await flushPromises();
  const index = [companyX, companyY].indexOf(company);
  document.querySelectorAll('[role="option"]')[index].click();
  await flushPromises();
}
const clearCompany = async () => {
  document.querySelector('.v-autocomplete .v-field__clearable i').click();
  await flushPromises();
};

const urlField = () =>
  [...document.querySelectorAll('.v-text-field')].find((field) =>
    field.textContent.includes('会社ホームページURL'),
  );
const urlInput = () => urlField().querySelector('input');
// 画面に見えている入力欄の状態
const shownUrlField = () => ({
  value: urlInput().value,
  readOnly: urlInput().readOnly,
  hint: urlField().querySelector('.v-messages').textContent.trim(),
  clearable: urlField().querySelector('.v-field__clearable') !== null,
});
const editable = (value) => ({
  value,
  readOnly: false,
  hint: '',
  clearable: true,
});
const locked = (value) => ({ value, readOnly: true, hint, clearable: false });
const typeUrl = async (text) => {
  urlInput().value = text;
  urlInput().dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
};
const leaveUrlInput = async () => {
  urlInput().dispatchEvent(new FocusEvent('blur'));
  await flushPromises();
};
const shownImages = () =>
  [...document.querySelectorAll('.v-dialog .v-img img')].map((img) =>
    img.getAttribute('src'),
  );
const confirm = async () => {
  [...document.querySelectorAll('button')]
    .find((button) => button.textContent.trim() === '確定')
    .click();
  await flushPromises();
};
const savedBy = (requests) =>
  requests
    .filter((request) => ['post', 'put'].includes(request.method))
    .map((request) => ({
      method: request.method,
      url: request.url,
      companyHomepageUrl: request.body.posts[0].companyHomepageUrl,
    }));
const openGraphRequests = (requests) =>
  requests.filter((request) => request.url === '/open-graph/');
const companyIn = ({ companyName, companyHomepageUrl, companyImageUrl }) => ({
  companyName,
  companyHomepageUrl,
  companyImageUrl,
});

beforeEach(() => {
  openGraphReady = Promise.resolve();
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('会社ホームページURLの入力欄', () => {
  test('会社を選ぶ前は入力できる', async () => {
    const { wrapper } = await openNewPost();
    expect(shownUrlField()).toEqual(editable(''));
    wrapper.unmount();
  });

  test('ホームページURLが登録済みの会社を選ぶと、登録済みのURLと画像を表示し、変更できない理由を添えて読み取り専用にする', async () => {
    const { wrapper, requests } = await openNewPost();
    await typeUrl(typedUrl);
    await selectCompany(companyX);
    expect(shownUrlField()).toEqual(locked(registeredUrl));
    expect(shownImages()).toEqual([registeredImage]);
    await leaveUrlInput();
    expect(shownImages()).toEqual([registeredImage]);
    expect(openGraphRequests(requests)).toEqual([]);
    wrapper.unmount();
  });

  test('入力したURLの画像の取得を待つ間に登録済みの会社を選んでも、取得後に登録済みの画像を表示したままにする', async () => {
    let finishOpenGraph;
    openGraphReady = new Promise((resolve) => {
      finishOpenGraph = resolve;
    });
    const { wrapper } = await openNewPost();
    await typeUrl(typedUrl);
    await leaveUrlInput();
    await selectCompany(companyX);
    finishOpenGraph();
    await flushPromises();
    expect(shownUrlField()).toEqual(locked(registeredUrl));
    expect(shownImages()).toEqual([registeredImage]);
    wrapper.unmount();
  });

  test('ホームページURLが登録されていない会社を選ぶと、入力したURLを残して入力できる', async () => {
    const { wrapper, requests } = await openNewPost();
    await typeUrl(typedUrl);
    await selectCompany(companyY);
    expect(shownUrlField()).toEqual(editable(typedUrl));
    await leaveUrlInput();
    expect(openGraphRequests(requests)).toHaveLength(1);
    expect(shownImages()).toEqual([typedUrlImage]);
    wrapper.unmount();
  });

  test.each([
    ['選択を消す', () => clearCompany()],
    [
      'ホームページURLが登録されていない会社に選び直す',
      async () => {
        await clearCompany();
        await selectCompany(companyY);
      },
    ],
  ])(
    '登録済みの会社を選んだ後に%sと、その会社のURLと画像を消して入力できるようにする',
    async (_, change) => {
      const { wrapper } = await openNewPost();
      await selectCompany(companyX);
      await change();
      expect(shownUrlField()).toEqual(editable(''));
      expect(shownImages()).toEqual([]);
      expect(document.body.textContent).toContain(
        '会社ホームページURL入力後、画像が表示されます。',
      );
      wrapper.unmount();
    },
  );

  test('ホームページURLが登録済みの会社の投稿を編集で開くと、読み取り専用にする', async () => {
    const { wrapper, requests } = await openExistingPost({
      companyNumber: companyX.number,
      companyName: '株式会社X',
      companyHomepageUrl: registeredUrl,
      companyImageUrl: registeredImage,
    });
    expect(shownUrlField()).toEqual(locked(registeredUrl));
    await leaveUrlInput();
    expect(shownImages()).toEqual([registeredImage]);
    expect(openGraphRequests(requests)).toEqual([]);
    wrapper.unmount();
  });

  test('ホームページURLが登録されていない会社の投稿を編集で開くと、入力できる', async () => {
    const { wrapper } = await openExistingPost({
      companyNumber: companyY.number,
      companyName: '株式会社Y',
    });
    expect(shownUrlField()).toEqual(editable(''));
    wrapper.unmount();
  });

  test('閉じてから新しい投稿として開き直すと、入力できる状態に戻る', async () => {
    const { wrapper } = await openNewPost();
    await selectCompany(companyX);
    wrapper.vm.close();
    await flushPromises();
    wrapper.vm.open(dialogParameter());
    await flushPromises();
    expect(shownUrlField()).toEqual(editable(''));
    wrapper.unmount();
  });
});

describe('確定した投稿の会社の情報', () => {
  // 保存後の会社の情報は、入力と違うことがある
  const saved = {
    companyName: '登録した会社名',
    companyHomepageUrl: registeredUrl,
    companyImageUrl: registeredImage,
  };

  test('新しい投稿では、入力した会社名・URL・画像ではなく、応答が返した保存後の値を返す', async () => {
    const { wrapper, requests, result } = await openNewPost(saved);
    await selectCompany(companyY);
    await typeUrl(typedUrl);
    await leaveUrlInput();
    await confirm();
    expect(savedBy(requests)).toEqual([
      { method: 'post', url: '/shared-posts/', companyHomepageUrl: typedUrl },
    ]);
    expect(companyIn(await result)).toEqual(saved);
    wrapper.unmount();
  });

  test('投稿の更新でも、応答が返した保存後の値を返す', async () => {
    const { wrapper, requests, result } = await openExistingPost(
      { companyNumber: companyY.number, companyName: '株式会社Y' },
      saved,
    );
    await typeUrl(typedUrl);
    await leaveUrlInput();
    await confirm();
    expect(savedBy(requests)).toEqual([
      {
        method: 'put',
        url: '/shared-posts/post-1',
        companyHomepageUrl: typedUrl,
      },
    ]);
    expect(companyIn(await result)).toEqual(saved);
    wrapper.unmount();
  });

  test('登録されていないURLを入力せずに確定すると、URLと画像は空のままになる', async () => {
    const unfilled = {
      companyName: '登録した会社名',
      companyHomepageUrl: '',
      companyImageUrl: '',
    };
    const { wrapper, result } = await openNewPost(unfilled);
    await selectCompany(companyY);
    await confirm();
    expect(companyIn(await result)).toEqual(unfilled);
    wrapper.unmount();
  });

  // 登録済みのURLは保存で使われない。保存時の入力検査を通らないURLが登録されていても、投稿を保存できる
  test.each([
    ['新しい投稿', () => openNewPost(saved), () => selectCompany(companyX)],
    [
      '投稿の更新',
      () =>
        openExistingPost(
          {
            companyNumber: companyX.number,
            companyName: '株式会社X',
            companyHomepageUrl: 'x.example.jp',
          },
          saved,
        ),
      () => Promise.resolve(),
    ],
  ])(
    '%sで読み取り専用のURLは送らず、応答が返した保存後の値を返す',
    async (_, open, prepare) => {
      const { wrapper, requests, result } = await open();
      await prepare();
      await confirm();
      expect(savedBy(requests).map((x) => x.companyHomepageUrl)).toEqual(['']);
      expect(companyIn(await result)).toEqual(saved);
      wrapper.unmount();
    },
  );
});
