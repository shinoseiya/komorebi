// Runs only inside a generated, disposable local test document.
(() => {
  const panel = document.createElement('section');
  panel.style.cssText = 'position:fixed;z-index:9999;top:8px;left:8px;right:8px;max-height:55vh;overflow:auto;background:white;border:1px solid #333;padding:10px';
  const run = document.createElement('button');
  run.textContent = 'ゲーム本体を試験';
  const output = document.createElement('pre');
  output.style.whiteSpace = 'pre-wrap';
  panel.append(run, output);
  document.body.append(panel);
  const log = line => { output.textContent += line + '\n'; };
  const check = (condition, name) => { if (!condition) throw Error(name); };
  const equals = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const aside = () => new Promise(resolve => setTimeout(resolve, 300));

  run.addEventListener('click', async () => {
    run.disabled = true;
    try {
      const audio = toggleCatAudio();
      check(window.__breedBoot63.ready && !window.__breedBoot63.failed, '初期化');
      check(localStorage.getItem(SAVE_KEY), '初回保存');
      check($('k68cats').querySelectorAll('[data-id]').length === 1, '初期1頭');
      draw(true);
      check(canvas.width > 0 && canvas.height > 0, '描画サイズ');
      log('起動・初期1頭・' + (gl ? 'WebGL' : '2D代替描画'));
      await audio;
      const count = Object.values(window.__recordTest.bank()).flat().length;
      check(catAudio.enabled && catAudio.ctx.state === 'running' && count === 81, 'Web Audioと内蔵音声');
      check(recordEvents.some(event => event.name === 'meow' && event.source.endsWith('.wav')), 'オン時の鳴き声');
      audioMute();
      log('内蔵音源81件・Web Audioの開始・オン時の鳴き声');
      window.__pauseTest = true;

      const room = document.querySelector('.scene');
      const height = room.clientHeight;
      check(zoom === 1.5 && $('roomZoom').textContent === '全体表示', '初期の観察表示');
      const detailScale = screenScale();
      $('roomZoom').click();
      check(Math.abs(detailScale/screenScale()-1.5)<1e-8, '観察と全体で共通の拡大率');
      $('roomZoom').click();
      const maxButton = $('roomMaximize');
      maxButton.click();
      check(maxButton.getAttribute('aria-pressed') === 'true' && room.clientHeight > height, '箱庭の最大化');
      maxButton.click();
      check(maxButton.getAttribute('aria-pressed') === 'false' && room.clientHeight === height, '通常表示に復帰');
      const front = [-2, 12];
      check(pointClear(front) && planRoom([posX,posZ],front).length > 0, '新しい床への経路');
      goLife(front,'watch','拡張した床の試験');
      for(let i=0;i<600&&distance([posX,posZ],front)>.25;i++)simStep79(.05);
      check(distance([posX,posZ],front)<.25, '拡張した床まで歩けること');
      draw(true);
      const focus = projectWorld([posX,.65*catScale,posZ]);
      check(focus[0]>0 && focus[0]<canvas.clientWidth && focus[1]>0 && focus[1]<canvas.clientHeight, '拡張した床の猫が画面内');
      check(pickCat(...focus), '拡張範囲で猫の接触判定');
      const expanded = saveSnapshot();
      check(saveWrite() && validateSave(expanded).cat.position[1] > 10, '拡張範囲の位置を保存');
      startLife();
      log('最大化・新しい床への移動・タッチ座標・位置保存');

      $('litterClean').click();
      $('feedLife').click();
      check(litter.clean >= 90 && foodStock > 0, '世話');
      const prior = layoutRead();
      layoutOpen();
      check(layoutEditing, '模様替え開始');
      layoutClose();
      check(equals(layoutRead(), prior), '模様替えキャンセル');
      check(layoutValidate(prior, prior) === '', '既存配置の妥当性');
      const rug = { ...prior, rug: [0, 12] };
      check(layoutCommit(rug) === '' && equals(layoutRead().rug, rug.rug), '拡張した床へじゅうたんを移動');
      const item = Object.values(collectionById).find(item => !collectionOwned.has(item.id));
      check(item, '購入対象の家具');
      collectionPoints = Math.max(collectionPoints, item.cost);
      check(collectionBuy(item.id) && collectionOwned.has(item.id), '家具の購入');
      log('給餌・トイレ掃除・模様替えキャンセル・じゅうたん移動・家具購入');

      $('multiName').value = '試験の同居猫';
      check(multiAdopt(), '2頭目を迎える');
      breedRefresh();
      $('breedParent').value = catMainId();
      check(breedMeet(), '繁殖相手を選択');
      $('breedName').value = '試験の子猫';
      check(breedStart(), '繁殖開始');
      const pendingId = breeding.pending.childId;
      $('k68photo').click();
      const backup = saveSnapshot();
      check(backup.companions.length === 1 && backup.album78.length === 1, '2頭の写真');
      check(photoCapture()?.src.startsWith('data:image/jpeg'), 'JPEG撮影');
      log('2頭目の迎え入れ・繁殖開始・アルバムとJPEG生成');

      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify(backup)], 'test-ver79.json', { type: 'application/json' }));
      saveApply({ ...backup, companions: [], album78: [], breeding: { ...backup.breeding, pending: null } });
      check(!companions.length && !album78.length && !breeding.pending, '試験状態の切替');
      const confirmOriginal = window.confirm;
      window.confirm = () => true;
      try {
        $('saveImport').files = transfer.files;
        $('saveImport').dispatchEvent(new Event('change'));
        await aside();
      } finally { window.confirm = confirmOriginal; }
      const restored = JSON.parse(localStorage.getItem(SAVE_KEY));
      check(breeding.pending?.childId === pendingId && restored.breeding.pending.childId === pendingId &&
        equals(restored.companions[0].genome, backup.companions[0].genome) &&
        equals(restored.album78, backup.album78) && equals(restored.collection, backup.collection), 'JSON復元の永続内容');
      log('保存・JSON復元（個体、遺伝、繁殖途中、写真、家具）');

      breeding.pending.remaining = 0;
      breedTick(0);
      check(companions.length === 2 && companions.some(cat => cat.id === pendingId), '子猫が誕生し3頭');
      draw(true);
      const before = saveSnapshot();
      const absent = absenceModel(before, 2 * 3600000);
      check(absent.hours >= 1.9 && absent.data.companions.length === 2, '非起動処理');
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Test quota', 'QuotaExceededError'); };
      const previous = localStorage.getItem(SAVE_KEY);
      try {
        check(!saveWrite() && localStorage.getItem(SAVE_KEY) === previous, '容量不足時の保存保護');
      } finally { Storage.prototype.setItem = original; }
      log('子猫誕生・3頭描画・お留守番モデル・容量不足時の保存保護');

      const photos = album78.length;
      const memorials = lifetime.memorials.length;
      const successor = companions[0].id;
      ageMonths = lifetime.limit;
      check(lifetimeFarewell(), '寿命に達した猫の世代交代');
      check(lifetime.memorials.length === memorials + 1 && album78.length === photos, '生涯記録と写真');
      check(catMainId() === successor && memorialImage(lifetime.memorials.at(-1), 0).startsWith('data:image/'),
        '残った猫と記念カード');
      check(saveWrite(), '世代交代後の保存');
      log('世代交代時の生涯記録・アルバム維持');
      log('PASS');
    } catch (error) {
      log('FAIL ' + error.message);
    }
  });
})();
