const note = document.getElementById('komorebiPwaNote');
const prepare = document.getElementById('komorebiPrepareUpdate');

function showUpdate() {
  note.textContent = '更新できます。保存後、このゲームの画面をすべて閉じてから開き直してください。';
  prepare.hidden = false;
}

prepare.addEventListener('click', () => {
  note.textContent = saveWrite()
    ? '端末に保存しました。このゲームの画面をすべて閉じてから開き直してください。'
    : '端末に保存できませんでした。「保存・バックアップ」からJSONを保存してください。';
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
    const observe = worker => {
      if (!worker) return;
      const report = () => {
        if (registration.waiting && registration.active) showUpdate();
        else if (worker.state === 'redundant' && !registration.active)
          note.textContent = 'オフラインの準備に失敗しました。オンラインで開き直してください。';
      };
      worker.addEventListener('statechange', report);
      report();
    };
    if (registration.waiting) showUpdate();
    observe(registration.installing);
    registration.addEventListener('updatefound', () => observe(registration.installing));
    navigator.serviceWorker.ready.then(() => {
      if (!registration.waiting)
        note.textContent = 'オフラインで遊べます。';
    });
  }).catch(() => {
    note.textContent = 'オフラインの準備に失敗しました。オンラインで開き直してください。';
  });
}
