import { body, query } from 'express-validator';
import { Message } from '@s/common/constant/message';
import { StringUtil } from '@c/util/stringUtil';

// 最大は、取得件数上限を省略したときに取得する件数と同じ
const postListLimitRange = { min: 1, max: 100 };

export const bookmarkGetSimpleValidators = [
  query('limit')
    .if((value?: string | null) => StringUtil.isNotEmpty(value))
    .isInt(postListLimitRange)
    .withMessage(
      `取得件数上限:${Message.intRange(postListLimitRange.min, postListLimitRange.max)}`,
    ),
  query('baseDateTime')
    .if((value?: string | null) => StringUtil.isNotEmpty(value))
    .isISO8601()
    .withMessage(`取得基準日時:${Message.isDateTimeFormatString}`),
];

const bookmarkBaseSimpleValidators = [
  body('posts.*.id')
    .notEmpty()
    .withMessage(`投稿ID:${Message.notEmpty}`)
    .isString()
    .withMessage(`投稿ID:${Message.isString}`),
];

export const bookmarkPostSimpleValidators = [...bookmarkBaseSimpleValidators];

export const bookmarkDeleteSimpleValidators = [...bookmarkBaseSimpleValidators];
