// 原本画像ビューア：各項目の「原本」で、国立国会図書館デジタルコレクションの IIIF 画像を画面の右（狭い画面では下）に開く
//   SCAPIN-DB・明治法典編纂議事録（arthis）のビューアと同じ作り。トップページの検索結果と docs/ の辞書のページで使う。
//   「原本」のリンク（a.source、href は https://dl.ndl.go.jp/pid/<資料>/1/<コマ>）を押すと、そのコマを開く。
//   別の項目の「原本」を押すと、そのコマに切り替える（辞書が違えば資料も切り替える）。
//   Ctrl・Shift などを押しながらのクリックは、ふだんのリンクとして国立国会図書館のページを開く。開いた状態は記憶しない
(() => {
  const OSD_URL = 'https://cdnjs.cloudflare.com/ajax/libs/openseadragon/5.0.1/openseadragon.min.js';
  const NDL = /^https:\/\/dl\.ndl\.go\.jp\/pid\/(\d+)\/1\/(\d+)/;

  // ── 画面部品 ──
  const panel = document.createElement('aside');
  panel.id = 'viewer';
  panel.hidden = true;
  panel.setAttribute('aria-label', '原本画像');
  panel.innerHTML = `
    <div class="viewer-bar">
      <button type="button" data-act="prev" title="前のコマ">‹</button>
      <span class="label"></span>
      <button type="button" data-act="next" title="次のコマ">›</button>
      <span class="spacer"></span>
      <button type="button" data-act="home" title="全体を表示">全体</button>
      <button type="button" data-act="in" title="拡大">＋</button>
      <button type="button" data-act="out" title="縮小">－</button>
      <a class="ndl" target="_blank" rel="noopener">国立国会図書館 →</a>
      <button type="button" data-act="close" title="閉じる">×</button>
    </div>
    <div id="viewer-canvas"><div class="viewer-msg"></div></div>`;
  document.body.appendChild(panel);
  const label = panel.querySelector('.label');
  const ndlLink = panel.querySelector('.ndl');
  const msg = panel.querySelector('.viewer-msg');

  let osd = null;
  let osdLoading = null;
  const manifests = new Map();   // 資料 → コマごとの IIIF 画像の info.json の一覧（Promise）
  let pid = null;
  let frame = 1;
  let current = null;            // いま原本を開いている項目のカード

  function loadScript() {
    if (window.OpenSeadragon) return Promise.resolve();
    osdLoading ??= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = OSD_URL;
      s.onload = resolve;
      s.onerror = () => { osdLoading = null; reject(new Error('画像ビューアを読み込めませんでした')); };
      document.head.appendChild(s);
    });
    return osdLoading;
  }

  function loadImages(p) {
    if (!manifests.has(p)) {
      manifests.set(p, fetch(`https://dl.ndl.go.jp/api/iiif/${p}/manifest.json`)
        .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
        .then((m) => m.sequences[0].canvases.map((c) => {
          const svc = c.images[0].resource.service;
          return `${(Array.isArray(svc) ? svc[0] : svc)['@id']}/info.json`;
        }))
        .catch(() => { manifests.delete(p); throw new Error('画像の一覧を読み込めませんでした'); }));
    }
    return manifests.get(p);
  }

  async function show(p, n) {
    pid = p;
    msg.textContent = '読み込み中…';
    let images;
    try {
      [, images] = await Promise.all([loadScript(), loadImages(p)]);
    } catch (e) {
      msg.textContent = e.message;
      return;
    }
    if (p !== pid) return; // 読み込みの間に別の資料に切り替えた
    frame = Math.min(Math.max(1, n), images.length);
    label.textContent = `コマ ${frame} / ${images.length}`;
    ndlLink.href = `https://dl.ndl.go.jp/pid/${p}/1/${frame}`;
    if (!osd) {
      osd = OpenSeadragon({
        element: document.getElementById('viewer-canvas'),
        showNavigationControl: false,
        gestureSettingsMouse: { clickToZoom: false },
        visibilityRatio: 0.5,
        minZoomImageRatio: 0.5,
        animationTime: 0.4,
      });
      osd.addHandler('open', () => { msg.textContent = ''; });
      osd.addHandler('open-failed', () => { msg.textContent = '画像を読み込めませんでした'; });
    }
    osd.open(images[frame - 1]);
  }

  function mark(card) {
    current?.classList.remove('viewing');
    current = card;
    current?.classList.add('viewing');
  }

  function close() {
    panel.hidden = true;
    document.body.classList.remove('viewer-open');
    mark(null);
  }

  // ── 操作 ──
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a.source');
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const m = NDL.exec(a.href);
    if (!m) return;
    e.preventDefault();
    panel.hidden = false;
    document.body.classList.add('viewer-open');
    mark(a.closest('.entry'));
    show(m[1], Number(m[2]));
  });

  panel.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    const vp = osd?.viewport;
    switch (act) {
      case 'prev': show(pid, frame - 1); break;
      case 'next': show(pid, frame + 1); break;
      case 'close': close(); break;
      case 'home': vp?.goHome(); break;
      case 'in': vp?.zoomBy(1.5); break;
      case 'out': vp?.zoomBy(1 / 1.5); break;
    }
  });
})();
