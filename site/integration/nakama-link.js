import { NakamaGame } from './nakama-sdk.js';
import { gameCode, gameVersion, bbsOrigin } from './game-info.js';

const status = document.getElementById('komorebiBbsNote');
const reopen = document.getElementById('komorebiBbsReopen');
const button = document.getElementById('komorebiBbsReturn');
let returnUrl;

try {
  const nakama = NakamaGame.init({ gameCode, gameVersion, allowedBbsOrigins: [bbsOrigin] });
  if (nakama.isLinked) returnUrl = nakama.getReturnUrl();
} catch {
  status.hidden = false;
  status.textContent = 'なかまひろばの起動情報を読み取れませんでした。このまま遊べます。';
  reopen.href = bbsOrigin + '/';
  reopen.hidden = false;
}

if (returnUrl) {
  button.hidden = false;
  button.addEventListener('click', () => {
    status.hidden = false;
    if (!saveWrite()) {
      status.textContent = '端末に保存できませんでした。「保存・バックアップ」から先にJSONを保存してください。';
      return;
    }
    if (!navigator.onLine) {
      status.textContent = '端末に保存しました。接続が戻ってから、なかまひろばへ戻ってください。';
      return;
    }
    status.textContent = '端末に保存しました。';
    location.assign(returnUrl);
  });
}
