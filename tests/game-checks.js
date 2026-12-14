// Runs only inside a generated, disposable local test document.
(() => {
  const panel = document.createElement('section');
  panel.style.cssText = 'position:fixed;z-index:9999;top:8px;left:8px;right:8px;max-height:55vh;overflow:auto;background:white;border:1px solid #333;padding:10px';
  const run = document.createElement('button');
  run.id = 'qa-run';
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
      check(window.__breedBoot63.ready && !window.__breedBoot63.failed, $('breedBoot63').textContent);
      check(!$('careWelcome').hidden && !progressStorage().getItem(SAVE_KEY), '初回画面は猫を迎える前だけ表示');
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

      check(collectionPoints===30,'新規開始前は30pt');
      const oldMainId = catMainId();
      $('careWelcomeStart').click();
      const dialog = $('habitatDialog');
      check(dialog.querySelector('img').src.startsWith('data:image/jpeg'), '初期外見のモデルプレビュー');
      dialog.close();
      check(!progressStorage().getItem(SAVE_KEY) && !$('careWelcome').hidden,'初回作成キャンセルで未保存');
      $('careWelcomeStart').click();
      dialog.querySelector('input').value = 'こはる';
      const options=dialog.querySelectorAll('select');
      options[2].selectedIndex=3;
      options[3].selectedIndex=3;
      options[3].dispatchEvent(new Event('change'));
      check(options[4].options.length===3,'初回の猫候補は3匹');
      options[4].selectedIndex=2;
      options[4].dispatchEvent(new Event('change'));
      dialog.querySelector('form').requestSubmit();
      check(catMainId()===oldMainId && lifetime.name==='こはる' && lifetime.traits.body>1 && lifetime.traits.appearance.fur===2 && lifetime.traits.appearance.rare===0, '外見の初期設定');
      check($('careWelcome').hidden && progressStorage().getItem(SAVE_KEY),'迎え入れ後に初回画面を終了して保存');
      if(trialRoom){
        check(!localStorage.getItem(SAVE_KEY)&&sessionStorage.getItem(SAVE_KEY),'試験はセッション領域のみに書き込む');
        saveLoad();
        check($('careWelcome').hidden&&lifetime.name==='こはる','試験データを再読込しても初回画面を表示しない');
        const beforeKitten=saveSnapshot();
        check(trialRoomKitten()&&companions.some(a=>a.ageMonths===0&&a.name==='試験用の子猫'),'待たずに親猫と子猫を表示する');
        saveApply(beforeKitten);
        log('試験保存の分離・初回の再読み込み・子猫を迎える');
      }
      const firstDay=saveSnapshot(), firstBalance=collectionPoints;
      progressionSync(true);
      check(collectionPoints===firstBalance&&progression.earned.includes('visit'),'同日に起動扱いを繰り返しても加算しない');
      check(!collectionBuy('tunnel')&&collectionPoints===firstBalance,'解禁前の購入を拒否');
      const legacyProgress=structuredClone(firstDay);delete legacyProgress.progression;legacyProgress.schema=6;
      check(validateSave(legacyProgress).collection.points===30,'旧残高は初期額に切り替える');
      const profile = saveSnapshot();
      check(renameResident(oldMainId,'小春') && catMainId()===oldMainId &&
        equals(lifetime.genome,profile.lifetime.genome), '改名後のIDと遺伝情報');

      const setup = layoutRead();
      habitatInteriorDialog();
      const theme = dialog.querySelector('select');
      theme.selectedIndex=2;
      theme.dispatchEvent(new Event('change'));
      dialog.querySelector('button').click();
      check(dialog.querySelector('img').src.startsWith('data:image/jpeg'), '内装プレビュー');
      dialog.close();
      check(habitatState.interior.floor===0, '内装プレビューの取り消し');
      habitatInteriorDialog();
      const savedTheme = dialog.querySelector('select');
      savedTheme.selectedIndex=2;
      savedTheme.dispatchEvent(new Event('change'));
      dialog.querySelector('form').requestSubmit();
      check(habitatState.interior.floor===3 && equals(layoutRead(),setup), '内装セット適用と家具の位置');
      const playSetup=saveSnapshot();
      beginLife('watch','家具の収納を試験');
      progression.startedAt=Date.now()-3*Progression.DAY;
      collectionPoints=1000;
      check(collectionBuy('box')&&collectionEquip('box'),'3日で隠れ家を交換し設置');
      const hideout=shelterType;
      if(hideout!=='none'){
        check(collectionStore('shelter')&&!shelterObstacle().length&&collectionOwned.has(hideout),'隠れ家の収納、衝突の解除、所有の維持');
        const stored=saveSnapshot();saveApply(stored);
        check(shelterType==='none'&&collectionEquip(hideout),'再読込後に隠れ家を再設置');
      }
      const playPointerEvent=(type,x,y)=>{const rect=canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:87,
          clientX:rect.left+x*rect.width/canvas.clientWidth,clientY:rect.top+y*rect.height/canvas.clientHeight}));
      };
      $('k68play').click();
      $('playFeather').click();
      check(playTool==='feather'&&toyType==='feather'&&$('touchMode').value==='feather','猫じゃらしの直接操作');
      const [lureX,lureY]=projectWorld([stations.toy[0],.10,stations.toy[1]]);
      playPointerEvent('pointerdown',lureX,lureY);
      playPointerEvent('pointermove',lureX+22,lureY-18);
      check(toyDrag&&$('playLine').getAttribute('d').startsWith('M'),'操作に猫じゃらしのひもが追従');
      playPointerEvent('pointercancel',lureX+22,lureY-18);
      check(!toyDrag&&playPointer===null&&!$('playLine').getAttribute('d'),'猫じゃらしの操作キャンセル');
      $('playToolEnd').click();
      check(!playTool&&$('touchMode').value==='touch','ふれあい操作に戻る');
      $('k68play').click();
      $('playBall').click();
      check(playTool==='ball'&&toyType==='ball','ボールを転がす操作を選ぶ');
      const [ballX,ballY]=projectWorld([stations.toy[0],toyCenterHeight(),stations.toy[1]]);
      playPointerEvent('pointerdown',ballX,ballY);
      playPointerEvent('pointermove',ballX+37,ballY+12);
      playPointerEvent('pointerup',ballX+37,ballY+12);
      check(Math.hypot(toyVX,toyVZ)>.1,'ボールをなぞると転がる');
      playToolStop();
      progression.startedAt=Date.now()-180*Progression.DAY;
      collectionPoints=1000;
      for(const id of ['kickDoll','bedPlatform','tunnel'])check(collectionBuy(id),'新しい持ち物 '+id);
      check(collectionEquip('kickDoll')&&toyKind()==='yarn','けりぐるみと既存の抱え込み');
      check(collectionEquip('bedPlatform')&&Math.abs(bedSurface(...stations.rest)-.332)<.001,'低い台の接地高さ');
      check(collectionEquip('tunnel'),'トンネルを設置して両端の通路を検証');
      check(shelterType!=='none'&&roomOptions.tunnel,'隠れ家とトンネルを同時設置');
      const both=saveSnapshot();
      const legacyTunnel=structuredClone(both);
      legacyTunnel.room.shelterType='tunnel';
      legacyTunnel.room.layout.shelter=legacyTunnel.room.layout.tunnel;
      delete legacyTunnel.room.layout.tunnel;
      delete legacyTunnel.room.options.tunnel;
      const migrated=validateSave(legacyTunnel);
      check(migrated.room.options.tunnel&&migrated.room.shelterType==='none'&&
        equals(migrated.room.layout.tunnel,both.room.layout.tunnel),'旧トンネルを独立した家具に移行');
      check(collectionStore('shelter')&&roomOptions.tunnel&&collectionEquip(both.room.shelterType),'トンネルを残して隠れ家を収納・再設置');
      check(collectionStore('tunnel')&&shelterType!=='none'&&collectionEquip('tunnel'),'隠れ家を残してトンネルを収納・再設置');
      saveApply(both);
      check(roomOptions.tunnel&&shelterType!=='none','再読み込みで両方を復元');
      const normalTraits=activeTraits,normalScale=catScale;
      activeTraits={...normalTraits,size:1.06,body:1.14,face:1.10,ear:1.18};
      catScale=1.06;deform();
      let largestSection=0;
      for(let i=0;i<P.length;i+=3){
        const width=P[i]/tunnelInnerRadius,height=Math.max(0,P[i+1]-tunnelShoulder)/tunnelInnerRise;
        largestSection=Math.max(largestSection,Math.hypot(width,height));
      }
      activeTraits=normalTraits;catScale=normalScale;
      check(largestSection<1,'大型個体の頭・耳・胴体が開口形状に収まる '+largestSection.toFixed(3));
      $('multiName').value='トンネルの試験猫';
      const beforeAdopt=collectionPoints;
      check(multiAdopt()&&collectionPoints===beforeAdopt-200,'同時利用を調べる猫を200ptで迎える');
      const visitor=companions.at(-1);
      [visitor.x,visitor.z]=tunnelPoint(tunnelReach());
      [posX,posZ]=shelterWorld(shelter.inside);
      shelterInside=true;shelterSet('shelterRest','同時利用の試験',25);
      companionTunnelEnter(visitor);
      check(visitor.action==='tunnelVisit','主猫が隠れ家にいる間に別の猫がトンネルへ進入');
      check(!collectionStore('tunnel')&&!collectionStore('shelter'),'利用中は各家具を収納しない');
      let visitorHidden=false;
      for(let i=0;i<420&&visitor.action==='tunnelVisit';i++){
        simStep79(.05);visitorHidden||=!!visitor.tunnelVisit?.hidden;
      }
      check(visitorHidden&&shelterInside&&visitor.action!=='tunnelVisit','隠れ家の猫を維持したまま同居猫が退出');
      saveApply(both);
      const oldRandomPlay=Math.random;
      try{
        Math.random=()=>.5;
        for(const side of [1,-1]){
          tunnel.main=true;tunnel.side=side;
          [posX,posZ]=tunnelPoint(side*tunnelReach());
          yaw=targetYaw=tunnelHeading(side);
          beginLife('shelterInspect','トンネルの試験');
          let hidden=false;
          for(let i=0;i<480&&shelterBusy();i++){simStep79(.05);hidden||=tunnel.hidden;}
          check(hidden&&!shelterBusy()&&distance([posX,posZ],tunnelPoint(-side*tunnelReach()))<.1,'トンネルの反対側へ退出 '+side);
          check(pointClear([posX,posZ]),'トンネル退出後の位置');
        }
      }finally{Math.random=oldRandomPlay;}
      check(collectionStore('tunnel'),'タワー検証前にトンネルを収納');
      shelterType='none';
      $('shelterType').value='none';
      Object.assign(needs,{energy:90,water:88,sat:85});
      health=100;
      check(collectionBuy('catTower')&&collectionEquip('catTower'),'持ち物からタワーを設置 '+$('collectionNotice').textContent);
      roomKey='';
      draw(true);
      [posX,posZ]=towerLabPoint(0);
      yaw=targetYaw=towerLabHeading(true);
      towerLab.ascending=true;
      towerNapWanted=true;
      beginLife('towerPrep','タワーの動作試験');
      let middle=false,top=false;
      for(let i=0;i<220&&towerBusy()&&!top;i++){
        simStep79(.05);middle||=towerLab.level===1;
        top=towerLab.level===2&&lifeAction==='towerWatch';
      }
      check(middle&&top&&Math.abs(towerY-1.66)<1e-7,'床から中段・最上段へ移動し接地');
      check(!collectionStore('tower'),'猫が乗っている間はタワーを収納できない');
      check(towerLabWalk(),'台上の短距離歩行');
      for(let i=0;i<40;i++)simStep79(.05);
      for(let i=0;i<150;i++)simStep79(.05);
      check(towerLab.level===2&&lifeAction==='towerNap'&&lifeDuration>=18,'最上段で長めに伏せて休む');
      const ageBeforeTowerCheck=ageMonths;
      ageMonths=180;
      check(!towerEligible() && towerLab.level===2,'15歳になっても台から強制移動しない');
      towerLabDescend();
      for(let i=0;i<220&&towerBusy();i++)simStep79(.05);
      check(!towerBusy()&&towerLab.level===0&&pointClear([posX,posZ]),
        '最上段から中段を経由して床に戻る '+JSON.stringify({lifeAction,level:towerLab.level,posX,posZ,clear:pointClear([posX,posZ]),towerY}));
      check(collectionStore('tower')&&collectionOwned.has('catTower'),'降りてからタワーを収納');
      saveApply(playSetup);
      [posX,posZ]=[0,4];
      beginLife('relaxSide','横寝の試験');
      for(let i=0;i<75;i++)simStep79(.05);
      const sidePose=window.__test.relaxCheck();
      check(sidePose.finite&&Math.abs(sidePose.roll)>1.2&&sidePose.curl<.1&&sidePose.floor>=-.04,'横寝は丸寝と独立し床面に接地');
      saveApply(playSetup);
      check(!towerLabRequestPrimary(), '15歳以上の新規登頂を拒否');
      ageMonths=ageBeforeTowerCheck;
      log('直接遊び・けりぐるみ・低い台・トンネルの両端・タワーの段階跳躍と15歳での降下');
      const oldSave = saveSnapshot();
      oldSave.habitat = {...oldSave.habitat,version:1,mat:'warm',furniture:{kotatsu:{installed:true,on:true}}};
      oldSave.cat.position = oldSave.room.layout.shelter.slice();
      saveApply(oldSave);
      check(habitatState.version===3 && !Object.hasOwn(habitatState.furniture,'kotatsu') &&
        equals(layoutRead().shelter,oldSave.room.layout.shelter) && pointClear([posX,posZ]), 'こたつから隠れ家への安全な移行');
      check(equals(habitatState.furniture.warm,oldSave.room.layout.rug), '旧暖かいマットの位置');
      const install = key => {
        $('layoutSeasonal').value=key;
        $('layoutSeasonal').dispatchEvent(new Event('change'));
        $('layoutInstall').click();
      };
      layoutOpen();
      check(!Array.from($('layoutSeasonal').options).some(o=>o.text.includes('こたつ')), 'こたつを選択肢から廃止');
      install('heater');
      const startingAction=lifeAction;
      const startingPosition=[posX,posZ];
      $('layoutApply').click();
      check(!layoutEditing && habitatState.furniture.heater && habitatBlockers().length>0, '模様替えでストーブを設置');
      check(equals(startingPosition,[posX,posZ]) && startingAction===lifeAction, '季節家具の設置で猫を動かさない');
      const placement=layoutRead();
      placement.heater=[-5.4,13];
      check(layoutCommit(placement)==='' && equals(habitatState.furniture.heater,placement.heater), 'ストーブの移動');
      layoutOpen();
      install('fan');
      $('layoutRemove').click();
      $('layoutApply').click();
      check(!layoutEditing && !habitatState.furniture.fan, '季節家具の設置を取り消す');
      const legacyV2=saveSnapshot();
      legacyV2.habitat.version=2;
      delete legacyV2.habitat.furniture.cooler;
      saveApply(legacyV2);
      check(habitatState.version===3 && !habitatState.furniture.cooler &&
        equals(habitatState.furniture.heater,placement.heater), 'Ver.1.1.0の配置を維持');
      layoutOpen();
      install('cooler');
      $('layoutApply').click();
      const cooler=habitatState.furniture.cooler?.slice();
      check(!layoutEditing && cooler, 'スポットクーラーを模様替えから設置');
      habitatOverride={season:1,time:12,weather:0,room:32};
      habitatTick();
      const nearby=[cooler[0],cooler[1]-1.7];
      const cooled=habitatFeel(...nearby,ageMonths);
      check(cooled.local<-4 && cooled.activity>Habitat.activityAt(32), '冷房器具の周囲で活動量が回復');
      const hotVisit=habitatRest('hot-visit',0,9,ageMonths,false);
      check(hotVisit && !hotVisit.cold && distance(hotVisit.point,cooler)<2,'暑いと冷房器具の周辺を選ぶ');
      const stored={...layoutRead(),cooler:null};
      check(layoutCommit(stored)==='' && !habitatState.furniture.cooler && habitatFeel(...nearby,ageMonths).local===0,'収納で局所効果を停止');
      saveApply(saveSnapshot());
      check(!habitatState.furniture.cooler,'収納を再起動後に維持');
      layoutOpen();
      install('cooler');
      $('layoutApply').click();
      check(!layoutEditing && habitatFeel(...nearby,ageMonths).local<-4,'再設置で局所効果が復元');
      habitatDebugDialog();
      check(dialog.querySelector('pre').textContent.includes('活動量'), '生活環境のデバッグ表示');
      const seasonField=dialog.querySelectorAll('select')[1];
      const roomField=dialog.querySelector('input');
      roomField.value='';
      seasonField.value='4';
      seasonField.dispatchEvent(new Event('change'));
      check(habitatNow.room<=15 && habitatNow.room===habitatNow.roomTarget, '開発メニューで冬季の室温を即時反映');
      dialog.close();
      habitatOverride = {season:3,time:23,room:12};
      habitatTick();
      const migratedMat=habitatState.furniture.warm;
      habitatState.furniture.warm=null;
      const warming = habitatRest('cold-visit',0,8,12,false);
      check(warming?.cold && warming.point[0]<0 && warming.point[1]>8, '寒いと安全なストーブ付近に向かう');
      check(habitatRest('cold-visit',0,8,12,false)===null, '温度行動の連続切り替えを抑止');
      habitatState.furniture.warm=migratedMat;
      const heatingPosition=habitatState.furniture.heater;
      habitatLayoutWrite({...habitatState.furniture,heater:null});
      const matVisit=habitatRest('mat-visit',0,2,12,false);
      check(matVisit && equals(matVisit.point,migratedMat),'寒いと暖かいマットを選ぶ');
      habitatLayoutWrite({...habitatState.furniture,heater:heatingPosition});
      check(habitatNow.lamp && habitatActionWeight('rest',.35)>1 && habitatActionWeight('toy',.35)>0, '夜の照明と行動補正');
      needs.energy=90;
      beginLife('rest','寒い場所での姿勢');
      check(lifeAction==='relaxCurl','寒い場合は既存モーションで丸まる');
      habitatOverride={season:1,time:12,room:34};
      habitatTick();
      beginLife('rest','暑い場所での姿勢');
      check(lifeAction==='relaxSide','暑い場合は既存モーションで横になる');
      const initialRandom=Math.random;
      const picks=activity=>{
        let seed=2026;
        Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
        return Array.from({length:240},()=>weightedChoice(activity));
      };
      try{
        const moving=list=>list.filter(action=>['walk','sniff','toy','dash'].includes(action)).length;
        check(moving(picks(1))>moving(picks(.35)), '固定乱数で快適時の歩行・遊びが増える');
      }finally{Math.random=initialRandom;}
      habitatOverride={season:3,time:23,room:12};
      habitatTick();
      beginLife('doze','夜間行動の試験');
      check(lifeAction==='doze' && gesture==='drowsy', '既存のうとうと動作');
      needs.water=30;
      chooseLife();
      check(lifeNext==='drink'||lifeAction==='drink','夜でも水飲みを優先する');
      needs.water=78;
      beginLife('idle','試験終了');
      habitatOverride = {};
      habitatTick();
      log('初期外見・内装と旧配置の移行・暖房とスポット冷房・収納・季節の室温・活動量と休息姿勢');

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
      progression.startedAt=Date.now()-Progression.months(1)*Progression.DAY;
      const item = Object.values(collectionById).find(item => !item.season&&!item.arrival&&!collectionOwned.has(item.id)&&!shopLock(item));
      check(item, '購入対象の家具');
      collectionPoints = Math.max(collectionPoints, item.cost);
      check(collectionBuy(item.id) && collectionOwned.has(item.id), '家具の購入');
      log('給餌・トイレ掃除・模様替えキャンセル・じゅうたん移動・家具購入');

      $('multiName').value = '試験の同居猫';
      collectionPoints+=350;
      check(multiAdopt(), '2頭目を迎える');
      $('k68cats').querySelector('[data-id="'+catMainId()+'"]').click();
      Array.from($('k68catcontent').querySelectorAll('button')).find(b=>b.textContent==='繁殖相手を探す').click();
      check(!$('breedPanel').hasAttribute('data-khidden')&&!document.body.classList.contains('k68-dev'), 'プロフィールから通常の繁殖画面を開く');
      const oldAge=ageMonths,oldHealth=health;
      ageMonths=8;breedRefresh();
      check($('breedMeet').disabled && $('breedStatus').textContent.includes('年齢'), '年齢が足りない理由の表示');
      ageMonths=oldAge;health=55;breedRefresh();
      check($('breedMeet').disabled && $('breedStatus').textContent.includes('体調'), '体調が足りない理由の表示');
      health=oldHealth;breedRefresh();
      $('breedMeet').click();
      check($('breedChoice').options.length===3,'繁殖相手の候補3匹');
      $('breedChoice').value='2';$('breedChoice').dispatchEvent(new Event('change'));
      $('breedPreview').click();
      check($('habitatDialog').querySelector('img')?.src.startsWith('data:image/jpeg'),'繁殖相手のモデルプレビュー');
      $('habitatDialog').close();
      $('breedName').value = '試験の子猫';
      const beforeBreed=collectionPoints;
      $('breedStart').click();
      check(collectionPoints===beforeBreed-150,'繁殖成立時のみ150ptを引く');
      check(breeding.pending?.mate.name==='あずき','選んだ相手との繁殖開始');
      $('k68close').click();
      const pendingId = breeding.pending.childId;
      $('k68photo').click();
      const backup = saveSnapshot();
      check(backup.companions.length === 1 && backup.album78.length === 1, '2頭の写真');
      check(photoCapture()?.src.startsWith('data:image/jpeg'), 'JPEG撮影');
      log('2頭目の迎え入れ・繁殖開始・アルバムとJPEG生成');

      const older=absenceModel(backup,24*3600000).data;
      check(older.relations[0].bond>backup.relations[0].bond && older.relations[0].livedTogether>=86400,
        '不在期間を猫同士の親密度に反映');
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
      const restored = JSON.parse(progressStorage().getItem(SAVE_KEY));
      check(breeding.pending?.childId === pendingId && restored.breeding.pending.childId === pendingId &&
        equals(restored.companions[0].genome, backup.companions[0].genome) &&
        restored.habitat.epoch === backup.habitat.epoch &&
        equals(restored.habitat.interior, backup.habitat.interior) &&
        equals(restored.habitat.furniture.heater,backup.habitat.furniture.heater) &&
        equals(restored.album78, backup.album78) && equals(restored.collection, backup.collection), 'JSON復元の永続内容');
      log('保存・JSON復元（個体、遺伝、繁殖途中、写真、家具）');

      breeding.pending.remaining = 0;
      breedTick(0);
      check(companions.length === 2 && companions.some(cat => cat.id === pendingId), '子猫が誕生し3頭');
      const beforeCare=saveSnapshot();
      const kitten=companions.find(cat=>cat.id===pendingId);
      const adult=companions.find(cat=>cat.id!==pendingId);
      [posX,posZ]=[0,2];
      Object.assign(kitten,{x:2,z:8,yaw:0});
      Object.assign(adult,{x:-2,z:8,yaw:0});
      multiSet(kitten,'watch',10);
      multiSet(adult,'watch',10);
      beginLife('watch','接触試験の準備');
      setRoomZoom(1);
      draw(true);
      const pointFor=(cat,part)=>{
        const mesh=careFrame.meshes.get(cat.id);
        if(!mesh)return null;
        const verts=careProject(mesh.vertices,mesh.x,mesh.z,mesh.yaw);
        for(let i=0;i<verts.length;i+=9){
          if((V[i+2]<-1.08)!==(part==='tail'))continue;
          const x=verts[i],y=verts[i+1],hit=careHit(x,y);
          if(hit?.id===cat.id&&hit.part===part)return [x,y];
        }
        return null;
      };
      const babyPoint=pointFor(kitten,'body'),adultPoint=pointFor(adult,'body'),mainPoint=pointFor({id:catMainId()},'body');
      check(babyPoint&&adultPoint&&mainPoint,'個体の実描画から主猫・同居猫・子猫を判定');
      const adultTrust=adult.needs.trust, mainTrust=needs.trust;
      Object.assign(kitten.needs,{trust:80,fun:85,energy:85});
      careSelectTool('brush');
      careStart(21,careHit(...babyPoint),...babyPoint);
      check(!$('careBrush').hidden&&careStroke.cat===kitten.id,'ブラシが子猫の接触位置に表示され対象を固定');
      careStroke.last=performance.now()-500;
      careMove({pointerId:21},...adultPoint);
      check(!careStroke&&$('careBrush').hidden,'指が別の猫に移るとブラシを終了');
      careSelectTool('');
      careReact(kitten.id,'brush',1,1,.2);
      check(kitten.needs.trust>80&&adult.needs.trust===adultTrust&&needs.trust===mainTrust,'ブラシの効果は触れた子猫だけ');
      const tail=pointFor(kitten,'tail')??pointFor(adult,'tail');
      check(tail&&careHit(...tail).part==='tail','描画された尻尾の判定');
      for(let i=0;i<10;i++)careReact(kitten.id,'tail');
      check(careLast.stage>=4&&contactState73(kitten.id).load>=6,'繰り返しの尻尾接触で怒り・拒絶');
      const tense=careStateSnapshot();
      tense[kitten.id].at=Date.now()-600000;
      careRestore(tense);
      check(contactState73(kitten.id).load===0,'不在時間後に不快感が回復');
      const snackPoint=projectWorld([2,0,11]);
      check(careDrop(...snackPoint)&&!careDrop(...snackPoint),'床のおやつと連続設置防止');
      const snackRandom=Math.random;
      try{
        Math.random=()=>.04;
        check(careSnackOffer(kitten.id)&&kitten.action==='move'&&careSnack.claim===kitten.id,'子猫はおやつのそばへ歩く');
      }finally{Math.random=snackRandom;}
      for(let i=0;i<480&&careSnack;i++)simStep79(.05);
      check(!careSnack&&kitten.action==='groom','おやつを食べた個体が毛づくろいに移る');
      saveApply(beforeCare);
      check($('careWelcome').hidden,'既存データを戻すと初回画面が出ない');
      log('3頭の個体別接触と尻尾・子猫のブラッシング・おやつへの歩行と摂食・怒りと不在回復');
      draw(true);
      const before = saveSnapshot();
      const absent = absenceModel(before, 2 * 3600000);
      check(absent.hours >= 1.9 && absent.data.companions.length === 2, '非起動処理');
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Test quota', 'QuotaExceededError'); };
      const previous = progressStorage().getItem(SAVE_KEY);
      try {
        check(!saveWrite() && progressStorage().getItem(SAVE_KEY) === previous, '容量不足時の保存保護');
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
      const startState=saveSnapshot();
      const oldLayout=layoutRead(false), oldSize=baseProgressionBounds[1].xmax-baseProgressionBounds[1].xmin;
      for(let stage=1;stage<=6;stage++){
        progression.startedAt=Date.now()-180*stage*Progression.DAY;
        progressionSync();
        const snap=saveSnapshot();
        check(progression.area===stage&&validateSave(snap).progression.area===stage,'拡張と保存 '+stage);
      }
      check(progression.area===6&&Math.abs((ROOM_FLOOR.xmax-ROOM_FLOOR.xmin)/oldSize-Math.sqrt(2.2))<1e-6,'36か月まで拡張');
      check(equals(layoutRead(false),oldLayout),'拡張後も家具の位置を維持');
      collectionPoints=700;
      const springOverride=habitatOverride;
      habitatOverride={...habitatOverride,season:0};habitatTick();
      const boughtSpring=collectionBuy('springBed');
      check(boughtSpring&&collectionOwned.has('springBed'),'春の限定家具を交換 '+JSON.stringify([boughtSpring,collectionOwned.has('springBed'),$('collectionNotice').textContent,habitatNow.season]));
      habitatOverride={...habitatOverride,season:1};habitatTick();
      check(collectionOwned.has('springBed')&&!!shopLock(collectionById.springBed),'季節外も所持を維持');
      habitatOverride=springOverride;habitatTick();
      collectionPoints=700;
      check(buySpecial('feast')&&progression.pantry.feast===1&&collectionPoints===690,'特別食の購入と在庫');
      const extended=saveSnapshot();
      saveApply(extended);
      check(progression.area===6&&progression.pantry.feast===1&&serveSpecial('feast','main'),'拡張と在庫の復元・消費');
      check(progression.pantry.feast===0&&!serveSpecial('feast','main'),'在庫の二重消費を防止');
      check(collectionBuy('towerGrand')&&collectionBuy('tunnelElbow'),'36か月時点の家具を交換');
      check(!collectionBuy('towerGrand'),'同じ家具を二重購入しない');
      saveApply({ ...saveSnapshot(), companions:[] });
      Object.assign(needs,{energy:90,water:88,sat:85});
      ageMonths=24; catScale=calcScale(); health=100; litter.urge=litter.bowel=0; beginLife('watch','大型タワーを試験');
      check(collectionEquip('towerGrand'),'大型3段タワーを設置 '+$('collectionNotice').textContent);
      [posX,posZ]=towerLabPoint(0);
      yaw=targetYaw=towerLabHeading(true);towerLab.ascending=true;
      beginLife('towerPrep','3段タワーを試験');
      for(let i=0;i<260&&towerBusy()&&towerLab.level<3;i++)simStep79(.05);
      check(towerLab.level===3&&Math.abs(towerY-2.45)<1e-7,'3段目に跳び乗って接地 '+JSON.stringify({level:towerLab.level,towerY,lifeAction,health,catScale,ageMonths}));
      towerLabDescend();
      for(let i=0;i<240&&towerBusy();i++)simStep79(.05);
      check(!towerBusy()&&pointClear([posX,posZ])&&collectionStore('tower'),'3段から床へ降り、収納');

      check(collectionEquip('tunnelElbow'),'L字トンネルの設置 '+$('collectionNotice').textContent);
      check(tunnelPath().segments.length===2&&tunnelReach()>3.5,'L字の内部経路');
      const savedRandom=Math.random;
      try{
        for(const random of [.5,.1]){
          Math.random=()=>random;
          tunnel.main=true;tunnel.side=-1;[posX,posZ]=tunnelPoint(-tunnelReach());yaw=targetYaw=tunnelHeading(-1);
          beginLife('shelterInspect','L字トンネルを試験');
          for(let i=0;i<800&&shelterBusy();i++)simStep79(.05);
          check(!shelterBusy()&&distance([posX,posZ],tunnelPoint((random<.25?-1:1)*tunnelReach()))<.1,'L字トンネルを通過または方向転換して退出');
        }
      } finally { Math.random=savedRandom; }
      saveApply(startState);
      log('3年時点の拡張・家具購入・特別食保存と使用・3段タワーとL字の経路');

      log('PASS');
    } catch (error) {
      log('FAIL ' + error.message);
    }
  });
  if(location.hash==='#qa-run')run.click();
})();
