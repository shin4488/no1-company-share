// @vitest-environment node

import axios from 'axios';
import { ExternalCompanyLogicImpl } from '../../server/commonBL/externalCompany/logic';

vi.mock('axios');

const logic = new ExternalCompanyLogicImpl();
const search = () =>
  logic.getExternalCompany({ companyName: 'ふくい', limit: 40 });

describe('外部の会社検索API', () => {
  beforeEach(() => {
    axios.get.mockReset();
  });

  test('応答の法人を、法人番号と会社名の一覧にする', async () => {
    axios.get.mockResolvedValue({
      data: {
        'hojin-infos': [
          { corporate_number: '1000000000001', name: '株式会社Ａ' },
          {
            corporate_number: '1000000000002',
            name: '株式会社Ｂ',
            name_en: 'B Inc.',
          },
        ],
      },
    });
    expect(await search()).toEqual({
      companies: [
        {
          companyNumber: '1000000000001',
          japaneseName: '株式会社Ａ',
          englishName: '株式会社Ａ',
        },
        {
          companyNumber: '1000000000002',
          japaneseName: '株式会社Ｂ',
          englishName: 'B Inc.',
        },
      ],
    });
  });

  test('待ち時間に上限を付けて要求し、応答がなければ候補なしにする', async () => {
    axios.get.mockRejectedValue(
      Object.assign(new Error('timeout of 10000ms exceeded'), {
        code: 'ECONNABORTED',
      }),
    );
    expect(await search()).toEqual({ companies: [] });
    expect(axios.get.mock.calls[0][1]).toEqual(
      expect.objectContaining({ timeout: 10000 }),
    );
  });
});
