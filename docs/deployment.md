# GitHub Pages 公開手順

公開前に素材の権利を確認します。配布する内容と未確認の試験は [素材の出典](asset-licenses.md) と [テスト報告](test-report.md) に記載しています。

1. Git 履歴を取り込む場合は、同梱のバンドルから `git clone -b main komorebi-history.bundle komorebi` で複製します。ZIP からも現在のソースを取り出せます。
2. 公開先の GitHub リポジトリを用意し、`main` をプッシュします。リポジトリ名は `komorebi` を想定しています。異なるリポジトリ名でも、URL は公開先フォルダーを基準に解決されます。
3. GitHub の **Settings → Pages** で Source に **GitHub Actions** を指定します。**Actions → Deploy Komorebi to GitHub Pages → Run workflow** で `main` を選びます。
4. ワークフローの成功後、`github-pages` 環境に表示される実際の HTTPS URL を開きます。公開するのは `site/` の中身です。Node.js は検査と配布ファイルの生成に使用します。
5. 公開 URL で初回キャッシュ、ブラウザを閉じてからのオフライン再起動、保存、実機からのインストールを確認します。続けて [なかまひろばの登録手順](nakama-integration.md) に進みます。

[GitHub Pages の公開元とカスタムワークフロー](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 更新と差し戻し

配布ファイルに変更を加えたら、Node.js 24 で `node tools/seal-release.mjs` を実行します。生成された `site/sw.js` には、配布ファイルのハッシュとキャッシュの識別値が含まれます。続けて `node tools/seal-release.mjs --check`、`node --test "tests/*.test.mjs"` を実行し、変更と `sw.js` を同じコミットに含めます。登録済みゲームの公開バージョンを変更する場合は、`site/integration/game-info.js`、設定画面の表示、生成する登録 JSON の値を揃え、BBS でも登録時のバージョンを更新します。

Service Worker は全ファイルのハッシュを確認してから更新を待機します。既存の画面をすべて閉じると新しい版が有効になります。取得に失敗した版は有効にならず、既存のキャッシュが利用できます。差し戻す場合は、対象コミットを `git revert` した上で、配布ファイルと `sw.js` の組を検査して再デプロイします。起動済み画面に強制再読み込みはかかりません。

ローカルの開発試験は `node tests/preview.mjs` で始められます。バンドルから複製した Git リポジトリを使い、出力されたループバック URL をブラウザで開いてください。HTTPS の公開 URL を使う場合と、HTTP のループバックを開く場合は、保存領域がそれぞれ分かれます。
