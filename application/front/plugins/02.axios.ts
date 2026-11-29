import { create, type AxiosResponse } from 'axios';
import { markRaw } from 'vue';
import { defineNuxtPlugin, useRequestEvent } from '#app';
import type {
  AppResponse,
  AppMessageResponse,
} from '@f/definition/plugins/ajaxResponse';
import { ArrayUtil } from '@c/util/arrayUtil';

export default defineNuxtPlugin((nuxtApp) => {
  const { $accessor } = nuxtApp;
  const pageRequest = useRequestEvent()?.node.req;
  const localPort = pageRequest?.socket.localPort;
  // 受け取った転送ヘッダーの後ろに、ページの要求を実際に送ってきた接続元を足す（リバースプロキシと同じ形）。利用者が付けた値は右端にならない
  const forwardedFor = [
    pageRequest?.headers['x-forwarded-for'],
    pageRequest?.socket.remoteAddress,
  ]
    .flat()
    .filter(Boolean)
    .join(', ');
  const api = create({
    // SSRでは、要求を受けたサーバー自身のAPIへループバックで接続する
    baseURL:
      typeof window === 'undefined'
        ? `http://127.0.0.1:${localPort || process.env.PORT || 3000}/api/v1`
        : '/api/v1',
    // SSRでは、APIがページを要求した利用者ごとに回数を数えられるよう、接続元を伝える
    headers: forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {},
    // APIのExpressは配列のクエリを「key=a&key=b」の形で受け取る
    paramsSerializer: { indexes: null },
  });
  const notify = (body: AppResponse) => {
    if (!ArrayUtil.isEmpty(body?.messages)) {
      $accessor.snackBarError.open(
        body.messages
          .map((item: AppMessageResponse) => item.message)
          .join('\n'),
      );
    }
  };
  api.interceptors.request.use((config) => {
    const token = $accessor.firebaseAuthorization.idTokenComputed;
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`);
    }
    return config;
  });
  api.interceptors.response.use(
    (response: AxiosResponse<AppResponse>) => {
      notify(response.data);
      return response;
    },
    (error) => {
      if (error.response) {
        notify(error.response.data);
        if (ArrayUtil.isEmpty(error.response.data?.messages)) {
          $accessor.snackBarError.open(
            `${error.response.status} : 通信に失敗しました。再試行してください。`,
          );
        }
      } else {
        $accessor.snackBarError.open(
          '通信に失敗しました。接続を確認して再試行してください。',
        );
      }
      return Promise.reject(error);
    },
  );
  $accessor.firebaseAuthorization.$axios = markRaw(api);
  return { provide: { axios: api } };
});
