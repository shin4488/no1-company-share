// 企業検索

// URI:/api/v1/companies
// method:GET

// prettier-ignore
const requestQueryParameter = {
  // 入力欄が空のときも空文字で指定する。100文字まで
  "companyName": "テス"
};

// prettier-ignore
const responseBody = {
  "messages": [],
  "data": {
    "companies": [
      {
        // 法人番号
        "number": "C000000000001",
        "name": "テスト1株式会社",
        // 登録済みの会社のホームページURLと画像のURL。会社が未登録のとき、登録されていないときは空文字
        // 「homepageUrl」が空文字でない会社は、投稿でホームページURLを変えられない
        "homepageUrl": "http://1.example.com",
        "imageUrl": "http://11.example.com",
        // base.js記載の「Authorization」のログインユーザが、この会社の投稿（通報・削除されていないもの）をすでに持っているか。未ログイン時はfalse
        "isPostedByLoginUser": true
      },
      {
        "number": "C000000000002",
        "name": "テスト2株式会社",
        "homepageUrl": "",
        "imageUrl": "",
        "isPostedByLoginUser": false
      }
    ]
  }
};

// prettier-ignore
const errorResponseBody = {
  "messages": [
    // 「companyName」がないとき、または複数あるとき
    {
      "message": "会社名は文字を入力してください。"
    },
    // 「companyName」が100文字を超えるとき
    {
      "message": "会社名は100文字以下で入力してください。"
    }
  ],
  "data": null
};
