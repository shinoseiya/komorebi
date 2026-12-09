import { writeFile } from 'node:fs/promises';
import { NakamaGame } from '../site/integration/nakama-sdk.js';
import { gameCode, gameVersion } from '../site/integration/game-info.js';

const [launch, output = 'game.json'] = process.argv.slice(2);
try {
  const url = new URL(launch);
  if (url.protocol !== 'https:' || url.username || url.password || url.href.includes('#') ||
      url.href.length > 512 || url.origin.length > 255 || /^(localhost|127\.|\[|example\.(com|org|net)$)|\.test$|\.invalid$/i.test(url.hostname)) {
    throw Error('実際の HTTPS 公開 URL を指定してください。');
  }
  const definition = {
    schema_version: 1,
    code: gameCode,
    name: 'こもれびの庭',
    description: '猫と一緒に暮らし、遊び、家具を集めながら思い出を育てる猫育成ゲーム',
    icon: '🐱',
    subject: '娯楽',
    grade: '全年齢',
    difficulty: 'なし',
    launch_url: url.href,
    game_version: gameVersion,
    sdk_version: NakamaGame.version,
    recognized: false,
    criteria: {
      min_questions: 0,
      min_seconds: 1,
      min_correct: 0,
      min_completed_units: 0,
      require_full_course: false,
      allowed_modes: [],
    },
    sort_order: 100,
  };
  await writeFile(output, JSON.stringify(definition, null, 2) + '\n', { flag: 'wx' });
  console.log('作成しました ' + output);
} catch (error) {
  console.error(error.code === 'EEXIST' ? '出力ファイルは既にあります。別名を指定してください。' : error.message);
  console.error('使い方  node tools/generate-game-json.mjs <公開HTTPS-URL> [game.json]');
  process.exitCode = 1;
}
