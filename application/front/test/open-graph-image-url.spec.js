// @vitest-environment node

import axios from 'axios';
import { OpenGraphLogicImpl } from '../../server/commonBL/openGraph/logic';
import { OpenGraphType } from '../../server/commonBL/openGraph/definition/openGraphType';

vi.mock('axios');

const logic = new OpenGraphLogicImpl();
const page = (ogImage) => ({
  status: 200,
  headers: {},
  data: `<html><head><meta property="og:image" content="${ogImage}"></head></html>`,
});
const imageOf = async (pageUri) =>
  (await logic.getOpenGraph(pageUri, [OpenGraphType.IMAGE])).image;

describe('OG画像のURL', () => {
  beforeEach(() => {
    axios.get.mockReset();
  });

  // ページ https://example.co.jp/company/ の og:image の指定と、画像として返すURL
  test.each([
    ['https://cdn.example.com/og.png', 'https://cdn.example.com/og.png'],
    ['http://cdn.example.com/og.png', 'http://cdn.example.com/og.png'],
    ['/img/og.png', 'https://example.co.jp/img/og.png'],
    ['//cdn.example.com/og.png', 'https://cdn.example.com/og.png'],
    ['img/og.png', 'https://example.co.jp/company/img/og.png'],
    ['../img/og.png', 'https://example.co.jp/img/og.png'],
  ])('og:image「%s」を絶対URL %s にする', async (ogImage, expected) => {
    axios.get.mockResolvedValue(page(ogImage));
    expect(await imageOf('https://example.co.jp/company/')).toBe(expected);
  });

  test.each([
    ['空', ''],
    ['空白だけ', ' '],
    ['data:のURL', 'data:image/png;base64,AAAA'],
    ['javascript:のURL', 'javascript:alert(1)'],
    ['ftp:のURL', 'ftp://example.com/og.png'],
    ['URLとして解釈できない値', 'https://'],
  ])('og:imageが%sなら画像なしにする', async (_, ogImage) => {
    axios.get.mockResolvedValue(page(ogImage));
    expect(await imageOf('https://example.co.jp/company/')).toBe('');
  });

  test('リダイレクトしたときは、移動先のページのURLを基準にする', async () => {
    axios.get
      .mockResolvedValueOnce({
        status: 301,
        headers: { location: 'https://www.example.co.jp/about/' },
        data: '',
      })
      .mockResolvedValueOnce(page('og.png'));
    expect(await imageOf('https://example.co.jp/')).toBe(
      'https://www.example.co.jp/about/og.png',
    );
  });
});
