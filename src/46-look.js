/* ---------- 見た目：旅の表紙（ヒーロー）と、参加する人の丸い印 ----------
   旅の画面のいちばん上に、行き先の写真を敷いた表紙を出す。写真は、表紙に自分で入れた写真があればそれ、
   なければ行き先の市町村の Wikipedia の記事の代表写真（Wikimedia Commons。作者とライセンスが分かり、自由に使えるものだけ。作者を右下に出す）。
   写真がなければ、ブランドの紺に模様を敷いた表紙にする。 */
var destImg = {};
function destImgCache(){ try { return JSON.parse(localStorage.getItem('tabi-shiori-destimg') || '{}'); } catch(e){ return {}; } }
function getDestImg(dest){ dest = (dest || '').trim(); if (!destImg[dest]) { var c = destImgCache()[dest]; if (c && Date.now() - c.at < 30 * 864e5) destImg[dest] = c; } return destImg[dest]; }
function loadDestImg(t){
  var dest = (t.destination || '').trim(); if (!dest || destImg[dest]) return;
  var c = destImgCache()[dest];
  if (c && Date.now() - c.at < 30 * 864e5) { destImg[dest] = c; return; }
  destImg[dest] = {status:'busy'};
  var title = cityOf(dest) || dest;
  fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=1280&titles=' + encodeURIComponent(title), {headers:{'Api-User-Agent':WIKI_UA}})
    .then(function(r){ return r.json(); })
    .then(function(j){
      var p = ((j.query && j.query.pages) || [])[0];
      if (!p || !p.thumbnail || !p.pageimage || /\.(svg|gif)$/i.test(p.pageimage)) throw new Error('none');
      return fetch('https://ja.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=extmetadata|url&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl|NonFree|Attribution&titles=' + encodeURIComponent('File:' + p.pageimage), {headers:{'Api-User-Agent':WIKI_UA}})
        .then(function(r){ return r.json(); })
        .then(function(k){
          var pg = ((k.query && k.query.pages) || [])[0], ii = pg && (pg.imageinfo || [])[0]; if (!ii) throw new Error('none');
          var m = ii.extmetadata || {}, val = function(x){ return m[x] ? stripHtml(m[x].value) : ''; };
          if (val('NonFree') === 'true' || !val('LicenseShortName')) throw new Error('nonfree');
          return {status:'ok', src:safeUrl(p.thumbnail.source), credit:{artist:val('Attribution') || val('Artist') || '作者不明', license:val('LicenseShortName'), page:safeUrl(ii.descriptionurl || '')}, at:Date.now()};
        });
    })
    .catch(function(){ return {status:'none', at:Date.now()}; })
    .then(function(v){
      destImg[dest] = v;
      try { var all = destImgCache(); all[dest] = v; localStorage.setItem('tabi-shiori-destimg', JSON.stringify(all)); } catch(e){}
      var h = document.getElementById('hero'); if (h && trip() === t) h.outerHTML = tripHero(t);
      if (ui.view === 'booklet' && trip() === t && v.status === 'ok' && t.booklet.photos && !t.coverPhoto) render();
    });
}
/* 人の頭文字の丸：KM1 の色のうち、白い字で 4.5:1 を満たすもの（brand-700・cat-cranberry・cat-grape・cat-blue・cat-brown・gray-38） */
var AVATAR_C = ['var(--brand-700)', 'var(--cat-cranberry)', 'var(--cat-grape)', 'var(--cat-blue)', 'var(--cat-brown)', 'var(--gray-38)'];
function avatar(name, i, cls){ return '<span class="avatar ' + (cls || '') + '" style="--av:' + AVATAR_C[i % AVATAR_C.length] + '" aria-hidden="true">' + esc(String(name || '?').slice(0, 1)) + '</span>'; }
function tripHero(t){
  var dest = (t.destination || '').trim(), di = destImg[dest], cd = countdown(t);
  var src = t.coverPhoto && /^data:image\//.test(t.coverPhoto) ? t.coverPhoto : di && di.status === 'ok' ? di.src : '';
  var ms = t.members.filter(function(m){ return m.name; });
  /* 主役の帯（KM1）：開いた人がまず知りたい「出発まであと何日か」を大きな数字に。写真があれば帯の上に置く */
  var count = !cd ? '' : cd.kind === 'future' && cd.n > 1
    ? '<p class="hero__count"><span class="hero__count-label">出発まで</span><span class="hero__count-num">' + cd.n + '<span class="hero__count-unit">' + NB + '日</span></span></p>'
    : '<p class="hero__count"><span class="hero__count-text">' + esc(cd.text) + '</span></p>';
  return '<header class="hero' + (src ? ' hero--photo' : '') + '" id="hero">' +
    (src ? '<figure class="hero__ph"><img class="hero__img" src="' + esc(src) + '" alt="" decoding="async"></figure>' : '') +
    '<div class="hero__band">' +
      '<div class="hero__main">' +
        '<p class="hero__dates">' + esc(tripRange(t, true)) + NB + NB + esc(nightsLabel(t.days)) + '</p>' +
        '<h1 class="hero__title">' + esc(t.title || '名前のない旅') + '</h1>' +
        '<p class="hero__sub">' + (dest ? icon('location') + '<span>' + esc(dest) + '</span>' : '<span>行き先と参加する人は「基本情報」で入れられます</span>') + '</p>' +
        (ms.length ? '<div class="hero__row"><span class="avatars" title="' + esc(memberNames(t).join('、')) + '">' + ms.slice(0, 6).map(function(m, i){ return avatar(m.name, i); }).join('') + (ms.length > 6 ? '<span class="avatar avatar--more" aria-hidden="true">+' + (ms.length - 6) + '</span>' : '') + '<span class="hero__who">' + esc(ms.length + NB + '人（' + memberNames(t).join('、') + '）') + '</span></span></div>' : '') +
      '</div>' + count +
      '<div class="hero__actions"><a class="km1-btn hero__btn hero__btn--main" href="#shiori-' + esc(t.id) + '">' + icon('book') + 'しおりを表示</a><button type="button" class="km1-btn hero__btn" data-act="share-open" id="share-open">' + icon('share') + '共有リンク</button></div>' +
    '</div>' +
    (src && !t.coverPhoto && di && di.credit ? '<p class="hero__credit">表紙の写真：<a class="km1-link" href="' + esc(di.credit.page) + '" target="_blank" rel="noopener">' + esc(String(di.credit.artist).slice(0, 30)) + '</a>（' + esc(di.credit.license) + '、Wikimedia Commons）</p>' : '') +
  '</header>';
}
var TAB_ICON = {schedule:'calendar', wish:'heart', recommend:'sparkle', packing:'task-list', budget:'wallet', stay:'building', notes:'note', record:'camera', info:'status-info'};

/* 旅の一覧の小さな写真（覚えている行き先の写真だけ。なければ旅の名前の頭文字） */
function tripThumb(t){
  var dest = (t.destination || '').trim(), di = getDestImg(dest);
  if (di && di.status === 'ok' && di.src) return '<span class="trip-thumb" aria-hidden="true"><img src="' + esc(di.src.replace(/\/(\d{3,4})px-/, '/120px-')) + '" alt="" loading="lazy"></span>';
  return '<span class="trip-thumb trip-thumb--none" aria-hidden="true">' + esc(String(t.title || '旅').slice(0, 1)) + '</span>';
}
