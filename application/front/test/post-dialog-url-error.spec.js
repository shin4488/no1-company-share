import { mount, flushPromises } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import plugin from '../plugins/02.axios';
import SharedPostDialog from '../components/SharedPostDialog.vue';

// jsdomにないブラウザAPIのうち、Vuetifyのダイアログ表示が使うもの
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

// APIは、http・httpsで始まらない会社ホームページURLを400で拒否する
const invalidUrlMessage =
  'http://またはhttps://で始まる有効なURLを入力してください。';
const rejectedBy = (config) =>
  config.url === '/open-graph/'
    ? invalidUrlMessage
    : `会社ホームページURL:${invalidUrlMessage}`;

// 画面と同じAPI通信の設定（エラーメッセージの表示を含む）を使い、送信直前で要求を記録して400を返す。
// 会社を検索しないよう、ホームページURLが登録されていない会社の、既存の投稿の編集として開き、URLを入力する
async function openDialogWithSchemelessUrl() {
  const showError = vi.fn();
  const showInfo = vi.fn();
  const accessor = {
    firebaseAuthorization: { idTokenComputed: 'test-id-token' },
    snackBarError: { open: showError },
    snackBarInfo: { open: showInfo },
    spinnerOverlay: { open: (task) => task() },
  };
  const api = plugin({ $accessor: accessor }).provide.axios;
  const requests = [];
  api.defaults.adapter = (config) => {
    requests.push({
      request: `${config.method} ${config.url}`,
      body: config.data === undefined ? undefined : JSON.parse(config.data),
    });
    const response = {
      status: 400,
      data: { messages: [{ message: rejectedBy(config) }], data: null },
      headers: {},
      config,
    };
    return Promise.reject(Object.assign(new Error('400'), { response }));
  };
  const wrapper = mount(SharedPostDialog, {
    attachTo: document.body,
    props: { no1Divisions: [{ text: '世界一', value: '1' }] },
    global: {
      plugins: [createVuetify({ components, directives })],
      stubs: { ConfirmDialog: true, Spinner: true },
      mocks: { $axios: api, $accessor: accessor },
    },
  });
  const closed = vi.fn();
  wrapper.vm
    .open({
      postId: 'post-1',
      companyNumber: '1000000000001',
      companyName: '株式会社ABC',
      companyHomepageUrl: '',
      companyImageUrl: '',
      remarks: '',
      updatedAt: '2026-10-01T00:00:00.000Z',
      postDetails: [
        { postDetailId: 0, no1Content: '県内1位', no1Division: '1' },
      ],
    })
    .then(closed);
  await flushPromises();
  urlInput().value = 'example.com';
  urlInput().dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
  return { wrapper, requests, showError, showInfo, closed };
}

const urlInput = () =>
  [...document.querySelectorAll('.v-text-field')]
    .find((field) => field.textContent.includes('会社ホームページURL'))
    .querySelector('input');

afterEach(() => {
  document.body.innerHTML = '';
});

describe('スキームのない会社ホームページURL', () => {
  test('入力欄を離れると、URLの条件を伝え、画像を取得できないことを表示する', async () => {
    const { wrapper, requests, showError } =
      await openDialogWithSchemelessUrl();
    urlInput().dispatchEvent(new FocusEvent('blur'));
    await flushPromises();
    expect(requests.map((x) => x.request)).toEqual(['get /open-graph/']);
    expect(showError).toHaveBeenCalledWith(invalidUrlMessage);
    expect(document.body.textContent).toContain('画像を取得できません。');
    wrapper.unmount();
  });

  test('確定すると、どの項目をどう直すかを伝え、入力を残したままダイアログを開いておく', async () => {
    const { wrapper, requests, showError, showInfo, closed } =
      await openDialogWithSchemelessUrl();
    [...document.querySelectorAll('button')]
      .find((button) => button.textContent.trim() === '確定')
      .click();
    await flushPromises();
    expect(requests.map((x) => x.request)).toEqual([
      'put /shared-posts/post-1',
    ]);
    expect(requests[0].body.posts[0].companyHomepageUrl).toBe('example.com');
    expect(showError).toHaveBeenCalledWith(
      `会社ホームページURL:${invalidUrlMessage}`,
    );
    expect(showInfo).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(urlInput().value).toBe('example.com');
    wrapper.unmount();
  });
});
