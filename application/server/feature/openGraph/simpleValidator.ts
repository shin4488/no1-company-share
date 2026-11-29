import { query } from 'express-validator';
import { Message } from '@s/common/constant/message';
import { httpUrlOptions } from '@s/common/constant/url';

export const openGraphSimpleValidators = [
  // Expressのクエリ解析では、値が1つだけのときは配列にならない
  query('pageUris')
    .toArray()
    .isArray({ min: 1, max: 3 })
    .bail()
    // 配列の各要素を検査する
    .isURL(httpUrlOptions)
    .withMessage(Message.invalidHttpUrl)
    .isLength({ max: 2048 }),
];
