# こもれびの庭

Ver.79 を基にした PWA 公開準備版 1.0.0。ブラウザの中で自律的に暮らす猫を見守り、世話や模様替えをしながら思い出を残せます。

## 遊び始める

ゲームの公開 URL を開きます。初回はオンラインで起動し、右上の「設定」で「オフラインで遊べます。」と表示されるまで待ちます。

- **iPhone**　Safari の共有メニューから「ホーム画面に追加」を選びます。「Webアプリとして開く」が表示された場合はオンにし、「追加」をタップします。[Apple の手順](https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/ios)
- **Android**　Chrome のメニューから「インストール」または「ホーム画面に追加」を選び、画面の案内に従います。[Google の手順](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=ja)
- **Windows**　Chrome や Edge のブラウザ上で遊べます。アプリとして追加する場合はブラウザのインストールメニューを使います。

左上の暮らしポイントは家具に使えます。猫の様子は行動や仕草から分かります。なかまひろば経由で開いたときは、右上の「設定」から戻れます。

## セーブと引っ越し

「設定」→「保存・バックアップ」から JSON を保存・復元できます。Ver.79 のローカル HTML から公開版へ移る場合や、別の端末・ブラウザに移る場合は、先に元の画面で JSON を保存してください。ブラウザや OS がサイトの保存領域を消去すると育成データを失うことがあります。[引っ越しの詳細](docs/save-migration.md)

更新の案内が出たら「更新前に端末へ保存」を押し、ゲームを開いているタブとホーム画面から起動したゲームをすべて閉じて、開き直してください。

## 開発と公開

- [Ver.79 の調査と既存機能の維持状況](docs/current-architecture.md)
- [GitHub Pages の公開手順](docs/deployment.md)
- [なかまひろばの JSON 生成・管理画面登録手順](docs/nakama-integration.md)
- [テスト結果と残っている確認項目](docs/test-report.md)
- [素材の出典とライセンス](docs/asset-licenses.md)
- [変更履歴](CHANGELOG.md)
