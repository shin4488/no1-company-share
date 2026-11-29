export class Message {
  static notEmpty = '必須項目です。';
  static isString = '文字列を入力してください。';
  static isBoolean = '真理値を入力してください。';
  static invalidUrl = '有効なURLを入力してください。';
  static invalidHttpUrl =
    'http://またはhttps://で始まる有効なURLを入力してください。';

  static isNumericString = '数字を入力してください。';
  static isDateTimeFormatString = '日時形式で入力してください。';
  static maxLength(length: number): string {
    return `${length}文字以下で入力してください。`;
  }

  static equalLength(length: number): string {
    return `${length}文字で入力してください。`;
  }

  static intRange(min: number, max: number): string {
    return `${min}以上${max}以下の整数を入力してください。`;
  }
}
