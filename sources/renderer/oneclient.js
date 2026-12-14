// Full-art Home, centred tabs and Stats page
let ART = [];
const artFor = i => {
  const v = String(i?.version || ''), short = v.split('.').slice(0, 2).join('.');
  return ART.find(a => a.version === v) || ART.find(a => a.version === short) || ART.find(a => String(a.version).startsWith(short + '.'));
};
const artUrl = i => artFor(i)?.image || 'bg/1920x1080.jpg';
const setArt = url => { $('#bgart').style.backgroundImage = url ? `url("${url.replace(/["\\]/g, '')}")` : ''; };
api.art().then(r => { ART = r?.items || []; if (cur.p === 'home' && S.instances.length) render(); }).catch(() => {});

const _render = render;
render = function () {
  document.body.classList.toggle('onhome', cur.p === 'home');
  if (cur.p !== 'home') setArt('');
  _render();
};
const _drawSide = drawSide;
drawSide = function () {
  _drawSide();
  patchHTML($('#tn'), [['home', 'Home'], ['library', 'Versions'], ['browse', 'Browse'], ['stats', 'Stats']].map(([p, t]) => `<button class="tn" data-p="${p}">${t}</button>`).join(''));
  if (!$('#bell')) $('#tbr').insertAdjacentHTML('afterbegin', '<button class="ib" id="bell" title="Minecraft news" aria-label="Minecraft news"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4"/></svg></button>');
  $('#bell').onclick = showNews;
  $$('#tb [data-p]').forEach(b => b.onclick = () => { stack = []; go(b.dataset.p, b.dataset.p === 'browse' ? { fresh: false } : undefined); });
  mark();
};

pages.home = function () {
  const tok = cur, list = sideList(), sel = selected();
  const label = i => `${i.version} ${LD[i.loader || 'vanilla']}`;
  let top = list.slice(0, 3);
  if (sel && !top.some(i => i.name === sel.name)) top = [...top.slice(0, 2), sel];
  setArt(sel ? artUrl(sel) : '');
  const hero = sel
    ? `<h1>${esc(label(sel))}</h1><p>${esc(sel.name)}</p><div class="row"><button class="btn lg" data-play="${esc(sel.name)}" data-lbl="Launch"></button><button class="ib" id="hm" title="Installation options" aria-label="Installation options">${ico('settings', 20)}</button></div>`
    : `<h1>Welcome</h1><p>Create an installation to start playing.</p><button class="btn lg" id="hnew">New installation</button>`;
  view.innerHTML = `<div class="hm2"><section class="hero1">${hero}</section><section class="cards">${top.map(i => `<button class="vc ${i.name === sel.name ? 'on' : ''}" data-sel="${esc(i.name)}" title="${esc(i.name)}" style="background-image:url('${esc(artUrl(i))}')"><b>${esc(label(i))}</b><small>${esc(i.name)}</small></button>`).join('')}<button class="vc all" id="hall" title="All versions" aria-label="All versions" style="grid-column:4">${GRIDIC}</button></section></div>`;
  bindInst($('.hm2'));
  $$('.cards [data-sel]').forEach(b => {
    b.onclick = async () => { if (S.selected !== b.dataset.sel) { await save({ selected: b.dataset.sel }); if (cur === tok) render(); } };
    b.ondblclick = () => go('instance', b.dataset.sel);
    b.oncontextmenu = e => { e.preventDefault(); instMenu(b.dataset.sel, { x: e.clientX, y: e.clientY }); };
  });
  if ($('#hm')) $('#hm').onclick = e => instMenu(sel.name, e.currentTarget);
  if ($('#hnew')) $('#hnew').onclick = () => installDialog();
  $('#hall').onclick = () => { stack = []; go('library'); };
};

pages.stats = function () {
  const l = [...S.instances].sort((a, b) => (b.playtime || 0) - (a.playtime || 0));
  const total = l.reduce((s, i) => s + (i.playtime || 0), 0), max = l[0]?.playtime || 1;
  view.innerHTML = `<div class="stats"><h1>${total ? fmtTime(total) : '0m'} played</h1><p class="sub">Across ${l.length} installation${l.length === 1 ? '' : 's'}</p>${l.map(i => `<div class="st1"><b>${esc(i.name)}</b><div><i style="width:${(i.playtime || 0) / max * 100}%"></i></div><span>${i.playtime ? fmtTime(i.playtime) : 'Not yet'}</span></div>`).join('')}</div>`;
};

// switch to the black theme once; it can still be changed in Settings
const _applyTheme = applyTheme;
applyTheme = function () {
  if (!S.newLook) { S.newLook = true; S.theme = 'lostsky'; S.accent = null; api.setSettings({ newLook: true, theme: 'lostsky', accent: null }); }
  _applyTheme();
  api.titlebar({ color: '#00000000', bg: THEMES[S.theme]?.bg || '#000000', symbol: '#ffffff' });
};
