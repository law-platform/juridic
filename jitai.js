// 「新字体で表示」の切り替え（caseda の「新字体で表示」と同じ働き。法律新聞・明治法律辞書検索・司法省日誌で同じファイルを使う。
//   正本は shinbun/program/assets/jitai.js で、juridic/github/jitai.js はその写し。司法省日誌は build.py が変換のときにこのファイルを写す）
//   ボタン: <button class="tool" data-action="normalize" data-root="本文のセレクタ" data-table="kanji.json の URL" aria-pressed="false">
//   kanji.json は変換プログラムが法律情報基盤の共通の対応表 kanji_normalize.tsv（旧字<TAB>新字）から書き出す { 旧字: 新字 }。
//   押すと本文の文字を新字に置き換え、もう一度押すと元の文字に戻す（元の文字は覚えておく）。
//   検索結果のように後から書き足される所でも使えるよう、新字体で表示している間は、root に足された文字も置き換える。
//   オン・オフはタブの中だけ覚え（sessionStorage）、検索結果から開いたページや前後のページでも同じ表示にする。タブを閉じると忘れる。
//   ページに window.jitaiWait（Promise）があれば、それが済んでから置き換える（法律新聞の各号のページの検索語の強調。
//   強調は文字のノードを作り直すので、先に置き換えると元の文字が分からなくなる）
(() => {
  const btn = document.querySelector('.toolbar [data-action="normalize"]');
  if (!btn) return;
  const KEY = 'lp-jitai';
  let table = null;
  let t = null;
  const originals = new WeakMap();

  function textNodes(root) {
    if (root.nodeType === Node.TEXT_NODE) return [root];
    const out = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }

  function toNew(node) {
    if (!originals.has(node)) originals.set(node, node.nodeValue);
    let out = '';
    for (const ch of originals.get(node)) out += t.get(ch) ?? ch;
    if (out !== node.nodeValue) node.nodeValue = out;
  }

  // 新字体で表示している間も、元の文字で要素の文字列を取り出せるようにする（textContent の代わり。
  // 司法省日誌の校正フォーム（proof.js）と同名の人物の照合が使う）
  window.jitaiText = (el) => {
    let s = '';
    for (const node of textNodes(el)) s += originals.get(node) ?? node.nodeValue;
    return s;
  };

  // 新字体で表示している間に root に足されたもの（検索し直した結果・「さらに表示」など）も置き換える
  const observer = new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) for (const node of textNodes(n)) toNew(node);
  });

  async function apply(on) {
    btn.setAttribute('aria-pressed', String(on));
    table ??= fetch(btn.dataset.table).then((r) => r.json()).then((m) => new Map(Object.entries(m)));
    t = await table;
    await window.jitaiWait;
    if ((btn.getAttribute('aria-pressed') === 'true') !== on) return; // 待っている間にまた押された
    observer.disconnect();
    for (const root of document.querySelectorAll(btn.dataset.root)) {
      for (const node of textNodes(root)) {
        if (on) toNew(node);
        else if (originals.has(node)) node.nodeValue = originals.get(node);
      }
      if (on) observer.observe(root, { childList: true, subtree: true });
    }
  }

  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch {}
    apply(on);
  });

  // 前のページで新字体で表示にしていたら、このページも新字体で表示する
  // （DOMContentLoaded の後にするのは、ページのスクリプトが window.jitaiWait を置くのを待つため）
  const stored = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };
  if (stored()) {
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => apply(true));
    else apply(true);
  }
  // 「戻る」でキャッシュから出したページ（検索結果など）は、開いた先で切り替えた表示に合わせる
  addEventListener('pageshow', (e) => {
    if (e.persisted && stored() !== (btn.getAttribute('aria-pressed') === 'true')) apply(stored());
  });
})();
