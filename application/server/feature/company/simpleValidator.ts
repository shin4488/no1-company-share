import { query } from 'express-validator';

// 会社名の保存時の上限と同じ
const companyNameLength = 100;

export const companySimpleValidators = [
  query('companyName')
    .isString()
    .withMessage('会社名は文字を入力してください。')
    .bail()
    .isLength({ max: companyNameLength })
    .withMessage(`会社名は${companyNameLength}文字以下で入力してください。`),
];
