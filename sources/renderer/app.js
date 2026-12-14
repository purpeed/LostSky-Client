const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Minecraft formatting codes (§5 colour, §l bold, §o italic, §n underline, §m strikethrough, §r reset) in pack / mod names -> styled text. Dark colours are lifted a little so they stay readable.
const MC = { 0: '#8a8aa0', 1: '#5b5bff', 2: '#00aa00', 3: '#00aaaa', 4: '#aa0000', 5: '#b030b0', 6: '#ffaa00', 7: '#aaaaaa', 8: '#8f8f9f', 9: '#5555ff', a: '#55ff55', b: '#55ffff', c: '#ff5555', d: '#ff55ff', e: '#ffff55', f: '#ffffff' };
const mcPlain = t => String(t ?? '').replace(/§[0-9a-fk-or]/gi, '');
function mcText(t) {
  const parts = String(t ?? '').split(/§([0-9a-fk-or])/i); if (parts.length === 1) return esc(t);
  let col = '', st = '', out = esc(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    const c = parts[i].toLowerCase(), txt = parts[i + 1];
    if (c in MC) col = MC[c];   // (real Minecraft would drop bold here; we keep it, pack authors write §l§5 to get bold purple) else if (c === 'r') { col = ''; st = ''; }
    else if (c === 'l') st += 'font-weight:700;'; else if (c === 'o') st += 'font-style:italic;'; else if (c === 'n') st += 'text-decoration:underline;'; else if (c === 'm') st += 'text-decoration:line-through;';
    if (txt) out += col || st ? `<span style="${col ? 'color:' + col + ';' : ''}${st}">${esc(txt)}</span>` : esc(txt);
  }
  return out;
}
const I = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  browse: '<circle cx="12" cy="12" r="10"/><path d="M16 8l-2 6-6 2 2-6z"/>',
  library: '<rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="9" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', play: '<path d="M6 4l14 8-14 8z" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>', dl: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  check: '<path d="M5 13l4 4L19 7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  dots: '<circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>', folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5v.01"/>', chev: '<path d="M9 6l6 6-6 6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'
};
const ico = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : n;
const LD = { vanilla: 'Vanilla', forge: 'Forge', fabric: 'Fabric', quilt: 'Quilt', neoforge: 'NeoForge' };
// Brand logos (Simple Icons, CC0) for the content sources
const BRAND = {
  modrinth: { name: 'Modrinth', color: '#1bd96a', d: 'M12.252.004a11.78 11.768 0 0 0-8.92 3.73 11 10.999 0 0 0-2.17 3.11 11.37 11.359 0 0 0-1.16 5.169c0 1.42.17 2.5.6 3.77.24.759.77 1.899 1.17 2.529a12.3 12.298 0 0 0 8.85 5.639c.44.05 2.54.07 2.76.02.2-.04.22.1-.26-1.7l-.36-1.37-1.01-.06a8.5 8.489 0 0 1-5.18-1.8 5.34 5.34 0 0 1-1.3-1.26c0-.05.34-.28.74-.5a37.572 37.545 0 0 1 2.88-1.629c.03 0 .5.45 1.06.98l1 .97 2.07-.43 2.06-.43 1.47-1.47c.8-.8 1.48-1.5 1.48-1.52 0-.09-.42-1.63-.46-1.7-.04-.06-.2-.03-1.02.18-.53.13-1.2.3-1.45.4l-.48.15-.53.53-.53.53-.93.1-.93.07-.52-.5a2.7 2.7 0 0 1-.96-1.7l-.13-.6.43-.57c.68-.9.68-.9 1.46-1.1.4-.1.65-.2.83-.33.13-.099.65-.579 1.14-1.069l.9-.9-.7-.7-.7-.7-1.95.54c-1.07.3-1.96.53-1.97.53-.03 0-2.23 2.48-2.63 2.97l-.29.35.28 1.03c.16.56.3 1.16.31 1.34l.03.3-.34.23c-.37.23-2.22 1.3-2.84 1.63-.36.2-.37.2-.44.1-.08-.1-.23-.6-.32-1.03-.18-.86-.17-2.75.02-3.73a8.84 8.839 0 0 1 7.9-6.93c.43-.03.77-.08.78-.1.06-.17.5-2.999.47-3.039-.01-.02-.1-.02-.2-.03Zm3.68.67c-.2 0-.3.1-.37.38-.06.23-.46 2.42-.46 2.52 0 .04.1.11.22.16a8.51 8.499 0 0 1 2.99 2 8.38 8.379 0 0 1 2.16 3.449 6.9 6.9 0 0 1 .4 2.8c0 1.07 0 1.27-.1 1.73a9.37 9.369 0 0 1-1.76 3.769c-.32.4-.98 1.06-1.37 1.38-.38.32-1.54 1.1-1.7 1.14-.1.03-.1.06-.07.26.03.18.64 2.56.7 2.78l.06.06a12.07 12.058 0 0 0 7.27-9.4c.13-.77.13-2.58 0-3.4a11.96 11.948 0 0 0-5.73-8.578c-.7-.42-2.05-1.06-2.25-1.06Z' },
  curseforge: { name: 'CurseForge', color: '#f16436', d: 'M18.326 9.2145S23.2261 8.4418 24 6.1882h-7.5066V4.4H0l2.0318 2.3576V9.173s5.1267-.2665 7.1098 1.2372c2.7146 2.516-3.053 5.917-3.053 5.917L5.0995 19.6c1.5465-1.4726 4.494-3.3775 9.8983-3.2857-2.0565.65-4.1245 1.6651-5.7344 3.2857h10.9248l-1.0288-3.2726s-7.918-4.6688-.8336-7.1127z' }
};
const brand = (k, s = 18) => `<svg class="brand" width="${s}" height="${s}" viewBox="0 0 24 24" fill="${BRAND[k].color}" aria-hidden="true"><path d="${BRAND[k].d}"/></svg>`;
const TYPES = [['mod', 'Mods'], ['modpack', 'Modpacks'], ['resourcepack', 'Resource Packs'], ['shader', 'Shaders']];
let S = { instances: [], accounts: [] }, V = null, GAME = { name: null, status: 'stopped' }, LOGS = {}, stack = [], cur = { p: 'home' }, F = { type: 'mod', q: '', loader: '', mc: '', sort: 'relevance', src: 'modrinth' }, TGT = null, INST = {}, REFRESH = null;   // TGT = installation we are browsing for, INST = what it already has, REFRESH = redraw after install/uninstall

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500); };
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const NOICON = 'icons/placeholder.png';   // shown when a mod / pack / project has no logo (or its logo fails to load)
const thumb = (i, sz = 48) => i.icon ? `<img class="ic" style="width:${sz}px;height:${sz}px" src="${esc(i.icon)}" alt="" onerror="this.onerror=null;this.classList.add('pimg');this.src='${NOICON}'">`
  : i.version === undefined && !i.loader ? `<img class="ic pimg" style="width:${sz}px;height:${sz}px" src="${NOICON}" alt="" draggable="false">`
  : presetFor(i) ? presetTile(presetFor(i), sz)
  : `<div class="ic" style="width:${sz}px;height:${sz}px;font-size:${Math.round(sz * .42)}px;background:linear-gradient(135deg,hsl(${i.hue ?? hue(i.name)} 60% 46%),hsl(${((i.hue ?? hue(i.name)) + 45) % 360} 60% 28%))">${esc(i.glyph || i.name[0].toUpperCase())}</div>`;
const acct = () => S.accounts.find(a => a.uuid === S.active);
const HEADS = {};   // uuid -> head image (data URL) built from the account's skin
let DEFHEAD = null;
const defHead = () => DEFHEAD || (DEFHEAD = headFrom(SK3.defaultSkin()));   // default Minecraft-style head, drawn locally (no network, never a real player's skin)
const avatarHTML = (a, sz = 40) => {
  const u = HEADS[a.uuid] || defHead();   // 3D bust drawn by the launcher from the account's skin (default skin until it has loaded)
  return u ? `<img class="ph bust" data-av style="width:${sz}px;height:${sz}px" src="${esc(u)}" alt="">` : `<div class="ph" style="width:${sz}px;height:${sz}px">${esc(a.name[0].toUpperCase())}</div>`;
};
const bindAvatars = (root = document) => $$('img[data-av]', root).forEach(im => im.onerror = () => { const d = document.createElement('div'); d.className = 'ph'; d.style.cssText = im.style.cssText; d.textContent = (im.closest('[data-nm]')?.dataset.nm || '?')[0].toUpperCase(); im.replaceWith(d); });
const save = async p => { S = await api.setSettings(p); drawSide(); return S; };
const lockRank = i => i.locked ? (i.auto === 'release' ? 0 : i.auto === 'snapshot' ? 1 : 2) : 9;   // default installations always first: Latest Release, then Latest Snapshot
const sorted = () => [...S.instances].sort((a, b) => (lockRank(a) - lockRank(b)) || (!!b.fav - !!a.fav) || (b.played || 0) - (a.played || 0));
const md = t => esc(t).replace(/^### (.*)$/gm, '<h4>$1</h4>').replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/^# (.*)$/gm, '<h2>$1</h2>')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/!\[[^\]]*\]\((https:\/\/[^)\s]+)\)/g, '<img src="$1">')
  .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank">$1</a>').replace(/^[-*] (.*)$/gm, '<li>$1</li>').replace(/\n\n/g, '<br><br>');
const accent = c => document.documentElement.style.setProperty('--accent', c);

// ---------- shell ----------
const verLabel = i => i ? `${i.version}${i.loader && i.loader !== 'vanilla' ? '-' + i.loader + (i.loaderVersion ? '-' + i.loaderVersion : '') : ''}` : '';
function sortInst(list, mode) {   // favourites first, then the chosen order
  const fv = (a, b) => (lockRank(a) - lockRank(b)) || (!!b.fav - !!a.fav);
  if (mode === 'name') return list.sort((a, b) => fv(a, b) || a.name.localeCompare(b.name));
  if (mode === 'time') return list.sort((a, b) => fv(a, b) || (b.playtime || 0) - (a.playtime || 0));
  if (mode === 'version') return list.sort((a, b) => fv(a, b) || b.version.localeCompare(a.version, undefined, { numeric: true }));
  return list.sort((a, b) => fv(a, b) || (b.played || 0) - (a.played || 0));
}
const sideList = () => sortInst([...S.instances], S.sort || 'recent');
const selected = () => S.instances.find(i => i.name === S.selected) || sideList()[0] || null;

// Redraw without destroying what is already on screen: existing nodes (and their images) are reused and only changed attributes / text are
// updated, so the installation icons and the account head no longer reload (= flicker) every time something is saved or selected.
const keyOf = n => n.nodeType === 1 ? (n.dataset.sel || n.id || null) : null;
const sameKind = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName);
function syncAttrs(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}
function morph(a, b) {
  const old = [...a.childNodes], byKey = new Map(old.filter(keyOf).map(n => [keyOf(n), n])), pool = old.filter(n => !keyOf(n)), out = []; let pi = 0;
  for (const nb of [...b.childNodes]) {
    const k = keyOf(nb); let na = null;
    if (k) { na = byKey.get(k) || null; byKey.delete(k); }
    else { while (pi < pool.length && !sameKind(pool[pi], nb)) pi++; if (pi < pool.length) na = pool[pi++]; }
    if (!na || !sameKind(na, nb)) { out.push(nb); continue; }
    if (na.nodeType !== 1) { if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue; }
    else if (na.tagName === 'IMG' && na.__src === nb.getAttribute('src')) { if (na.getAttribute('style') !== nb.getAttribute('style')) na.setAttribute('style', nb.getAttribute('style') || ''); }   // same picture (or its fallback): leave it alone
    else { syncAttrs(na, nb); if (na.tagName === 'IMG') na.__src = nb.getAttribute('src'); else morph(na, nb); }
    out.push(na);
  }
  out.forEach((n, i) => { if (a.childNodes[i] !== n) a.insertBefore(n, a.childNodes[i] || null); });
  while (a.childNodes.length > out.length) a.lastChild.remove();
}
function patchHTML(el, html) {
  const t = document.createElement('template'); t.innerHTML = html; morph(el, t.content);
  el.querySelectorAll('img').forEach(im => { if (im.__src === undefined) im.__src = im.getAttribute('src'); });
}
function drawSide() {   // top bar: nav tabs on the left, settings + account on the right
  const a = acct(), nav = [['home', 'Home'], ['library', 'Library'], ['browse', 'Browse'], ['account', 'Wardrobe']];
  patchHTML($('#tn'), nav.map(([p, t]) => `<button class="tn" data-p="${p}">${t}</button>`).join(''));
  patchHTML($('#tbr'), `<button class="ib" data-p="settings" title="Settings">${ico('settings', 18)}</button><button class="tav" data-p="account" data-nm="${esc(a ? a.name : '')}" title="${a ? esc(a.name) + ' - accounts, skin &amp; cape' : 'Add an account'}">${a ? avatarHTML(a, 26) : '<span>?</span>'}</button>`);
  $$('#tb [data-p]').forEach(b => b.onclick = () => { stack = []; go(b.dataset.p, b.dataset.p === 'browse' ? { fresh: false } : undefined); });
  bindAvatars($('#tb')); mark(); syncPlayBtns();
}
const mark = () => { const n = { home: 'home', browse: 'browse', project: 'browse', library: 'library', instance: 'library', account: 'account', accountskin: 'account', settings: 'settings', stats: 'stats' }[cur.p]; $$('#tb [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === n)); };
const FULLPAGE = ['library', 'browse', 'instance', 'project', 'settings'];   // hide the sidebar, close with X
const PANEL = ['library', 'settings', 'browse'];   // full-page panels with their own tab row + close button
function go(p, arg) { if (cur.p !== p || cur.arg !== arg) stack.push(cur); cur = { p, arg }; render(); }
function render() {
  mark();
  const pk = cur.p + '|' + (cur.arg ?? ''); if (pk !== render.pk) { render.pk = pk; view.classList.remove('pgin'); void view.offsetWidth; view.classList.add('pgin'); clearTimeout(render.t); render.t = setTimeout(() => view.classList.remove('pgin'), 520); }   // fade/slide only on a real page change, not on every redraw
  DROP = null; REFRESH = null; view.innerHTML = ''; view.scrollTop = 0; view.classList.toggle('flush', PANEL.includes(cur.p) || cur.p === 'home'); document.body.classList.toggle('full', FULLPAGE.includes(cur.p)); pages[cur.p](cur.arg);
}
const closePage = () => { if (stack.length) { cur = stack.pop(); render(); } else go('home'); };   // X on full-screen pages

function modal(html) {
  const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class="md">${html}</div>`;
  o.close = () => { if (o.isConnected) { o.remove(); o.onclose && o.onclose(); } };
  let down = null; o.onmousedown = e => { down = e.target; };
  o.onclick = e => { if (e.target === o && down === o) o.close(); }; document.body.appendChild(o); return o;
}
const instCard = i => `<div class="card inst" data-i="${esc(i.name)}">${thumb(i)}<div class="grow"><b>${esc(i.name)}</b><small>${LD[i.loader || 'vanilla']} ${esc(i.version)}${i.playtime ? ' · ' + fmtTime(i.playtime) : i.played ? ' · ' + ago(i.played) : ''}</small></div>
  <button class="ib star ${i.fav ? 'on' : ''}" data-fav="${esc(i.name)}" title="${i.fav ? 'Unfavorite' : 'Favorite'}">${i.fav ? '★' : '☆'}</button><button class="btn round" data-play="${esc(i.name)}" title="Play">${ico('play', 14)}</button></div>`;
function bindInst(root = view) {
  $$('[data-i]', root).forEach(c => c.onclick = () => go('instance', c.dataset.i));
  $$('[data-fav]', root).forEach(b => b.onclick = async e => { e.stopPropagation(); const n = b.dataset.fav; await save({ instances: S.instances.map(i => i.name === n ? { ...i, fav: !i.fav } : i) }); render(); });
  $$('[data-play]', root).forEach(b => b.onclick = e => { e.stopPropagation(); const n = b.dataset.play; if (GAME.status !== 'stopped' && GAME.name === n) api.stop(); else play(S.instances.find(i => i.name === n)); });
  syncPlayBtns();
}
// every Play button turns into a red Stop button while that instance is starting/running
function syncPlayBtns() {
  const on = n => GAME.status !== 'stopped' && GAME.name === n, other = n => GAME.status !== 'stopped' && GAME.name !== n;
  $$('[data-play]').forEach(b => { const me = on(b.dataset.play); b.innerHTML = ico(me ? 'stop' : 'play', 14) + (b.dataset.lbl ? ' ' + (me ? 'Stop' : b.dataset.lbl === '1' ? 'Play' : b.dataset.lbl) : ''); b.title = me ? (GAME.status === 'starting' ? 'Cancel launch' : 'Stop game') : 'Play'; b.classList.toggle('red', me); b.disabled = other(b.dataset.play); });
  const sp = $('#sp'); if (sp) { const n = sp.dataset.name, me = n && on(n);
    if (!n) { sp.innerHTML = '<b>PLAY</b><small>Create an installation first</small>'; sp.classList.remove('red'); sp.disabled = false; }
    else { sp.innerHTML = me ? `<b>${GAME.status === 'starting' ? 'CANCEL' : 'STOP'}</b><small>${GAME.status === 'starting' ? 'Starting...' : 'Game is running'}</small>` : `<b>PLAY</b><small>${esc(verLabel(S.instances.find(i => i.name === n)))}</small>`; sp.classList.toggle('red', !!me); sp.disabled = other(n); } }
}

function ask(msg, okLabel = 'Delete') {   // in-app replacement for confirm(); the native one steals keyboard focus in Electron
  return new Promise(res => {
    const m = modal(`<h3 style="margin-top:0">${esc(msg)}</h3><div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn g" id="an">Cancel</button><button class="btn red" id="ay">${esc(okLabel)}</button></div>`);
    m.onclose = () => res(false); $('#an', m).onclick = () => m.close(); $('#ay', m).onclick = () => { m.onclose = null; m.remove(); res(true); }; $('#ay', m).focus();
  });
}

// ---------- game ----------
async function play(inst) {
  if (!inst) return toast('Create an installation first');
  if (GAME.status !== 'stopped') return toast('A game is already running');
  LOGS[inst.name] = [];
  await save({ instances: S.instances.map(i => i.name === inst.name ? { ...i, played: Date.now() } : i) });
  const r = await api.play(inst); if (!r.ok) toast(r.message);
}
function drawPlayBtn() {
  const b = $('#pbtn'); if (!b) return; const me = GAME.name === cur.arg;
  b.innerHTML = GAME.status === 'stopped' ? `${ico('play', 14)} Play` : me ? `${ico('stop', 14)} ${GAME.status === 'starting' ? 'Starting... (stop)' : 'Stop'}` : 'Another game running';
  b.className = 'btn' + (me && GAME.status !== 'stopped' ? ' red' : ''); b.disabled = GAME.status !== 'stopped' && !me;
}
api.on('game', g => {
  GAME = g; drawPlayBtn(); syncPlayBtns(); document.body.classList.toggle('busy', g.status !== 'stopped');   // busy = pause decorative animation
  $('#status').classList.toggle('on', g.status !== 'stopped');
  if (g.status === 'stopped') $('#status').textContent = '';
});
let logTimer = null, logName = null;
function flushLog() {
  logTimer = null; const L = LOGS[logName] || [];
  if (GAME.status !== 'stopped') $('#status').textContent = `${logName}: ${(L[L.length - 1] || '').slice(0, 140)}`;
  const p = $('#log'); if (p && cur.p === 'instance' && cur.arg === logName) { p.textContent = L.join('\n'); p.scrollTop = p.scrollHeight; }
}
api.on('log', ({ name, line }) => {
  const L = (LOGS[name] ??= []); for (const x of String(line).split('\n')) L.push(x);
  if (L.length > 400) L.splice(0, L.length - 400);
  logName = name; if (!logTimer) logTimer = setTimeout(flushLog, 150);   // redraw at most ~7x/second, not once per line
});
api.on('toast', toast);
api.on('accounts', async () => { S = await api.getSettings(); drawSide(); if ($('#accts')) { drawAccts(); if (cur.p === 'account') loadSkin(cur); } });

// ---------- install flows ----------
async function doInstall(name, projectId, versionId, btn) {
  if (btn) btn.disabled = true; toast('Installing...');
  const r = await api.install({ source: F.src, name, projectId, versionId });
  toast(r.ok ? `Installed ${r.installed.join(', ')}` : r.message); if (btn) btn.disabled = false;
  if (r.ok && REFRESH) REFRESH();   // flips Install -> Uninstall on the page behind
}
function confirmUninstall(name, projectId, title) {
  const m = modal(`<h3 style="margin-top:0">Uninstall ${esc(title)}?</h3><p class="sub">It will be removed from <b>${esc(name)}</b>. Libraries that were installed together with it are kept.</p>
    <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn g" id="nx">Cancel</button><button class="btn red" id="ny">${ico('trash', 14)} Uninstall</button></div>`);
  $('#nx', m).onclick = () => m.remove();
  $('#ny', m).onclick = async () => {
    $('#ny', m).disabled = true; const r = await api.uninstall({ source: F.src, name, projectId }); m.remove();
    toast(r.ok ? `Uninstalled ${r.title}` : r.message); if (r.ok && REFRESH) REFRESH();
  };
}
// "Which version?" - the newest compatible release for the installation is put on top as Recommended; other Minecraft versions are one click away.
// Without an installation (modpacks) the newest release is shown as the latest version.
function versionDialog(h, name, onPick) {
  const i = name ? S.instances.find(x => x.name === name) : null;
  const m = modal(`<h3 style="margin:0">Install ${esc(h.title)}</h3><div class="sub" style="margin:2px 0 12px">${i ? `to <b>${esc(i.name)}</b> · ${LD[i.loader || 'vanilla']} ${esc(i.version)}` : 'Pick a version'}</div><div id="vl"><p class="sub">Loading versions...</p></div>`);
  m.firstChild.classList.add('wide');
  (async () => {
    const r = await api.versionList({ source: F.src, projectId: h.project_id, type: h.project_type, name });
    if (!m.isConnected) return; const box = $('#vl', m);
    if (!Array.isArray(r)) return box.innerHTML = `<p class="sub">${esc(r?.message || 'Could not load the versions.')}</p>`;
    let all = false;
    const row = v => `<div class="vrow ${v.recommended ? 'rec' : ''} ${i && !v.compatible ? 'dim' : ''}"><div class="grow"><b>${esc(v.name)}</b>${v.recommended ? `<span class="pill ok">${i ? 'Recommended' : 'Latest'}</span>` : ''}
        <small>${esc(v.version_number)} · ${esc(v.game_versions.slice(-3).join(', ') || '?')}${v.loaders.length ? ' · ' + esc(v.loaders.join(', ')) : ''}${v.date ? ' · ' + new Date(v.date).toLocaleDateString() : ''}</small></div>
      <span class="pill ${esc(v.version_type)}">${esc(v.version_type)}</span><button class="btn sm ${v.recommended ? '' : 'g'}" data-vi="${esc(v.id)}">${ico('dl', 14)} Install</button></div>`;
    const draw = () => {
      const rec = r.find(v => v.recommended), others = r.filter(v => !v.recommended && (!i || all || v.compatible)), hidden = i ? r.filter(v => !v.recommended && !v.compatible).length : 0;
      box.innerHTML = '<div class="vlist">'
        + (rec ? `<h4 class="vh">${i ? 'Recommended for Minecraft ' + esc(i.version) : 'Latest version'}</h4>${row(rec)}`
          : i ? `<p class="sub">There is no version of ${esc(h.title)} for Minecraft ${esc(i.version)}${h.project_type === 'mod' ? ' (' + LD[i.loader || 'vanilla'] + ')' : ''}.</p>` : '<p class="sub">No versions.</p>')
        + (others.length ? `<h4 class="vh">${i && !all ? 'Other compatible versions' : 'Other versions'}</h4>${others.map(row).join('')}` : '') + '</div>'
        + (hidden || all ? `<div class="row" style="margin-top:10px"><button class="btn g sm" id="vall">${all ? 'Only show versions for ' + esc(i.version) : `Show ${hidden} versions for other Minecraft versions`}</button></div>` : '');
      $$('[data-vi]', box).forEach(b => b.onclick = () => { m.remove(); onPick(b.dataset.vi); });
      if ($('#vall', box)) $('#vall', box).onclick = () => { all = !all; draw(); };
    };
    draw();
  })();
}
// the "Modrinth / CurseForge" switch next to the search box
function srcMenu(at) {
  $('.menu')?.remove(); const m = document.createElement('div'); m.className = 'menu srcmenu';
  m.innerHTML = '<div class="mh">Browse content from</div>' + Object.entries(BRAND).map(([k, b]) => `<button data-k="${k}">${brand(k, 20)}<span class="grow">${b.name}</span>${k === F.src ? ico('check', 16) : ''}</button>`).join('');
  document.body.appendChild(m);
  const r = at.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = r.bottom + 4 + 'px';
  return new Promise(res => { const off = e => { if (m.contains(e.target) && !e.target.closest('button')) return; removeEventListener('pointerdown', off, true); const k = e.target.closest?.('.menu [data-k]')?.dataset.k; m.remove(); res(k || null); }; setTimeout(() => addEventListener('pointerdown', off, true), 0); });
}
async function doPack(projectId, versionId, title) {
  toast('Downloading modpack - this can take a few minutes...');
  const r = await api.installPack({ projectId, versionId, title });
  if (!r.ok) return toast(r.message);
  S = await api.getSettings(); toast(`${r.name} added to your library`); go('library');
}

function pick(h, versionId, instName) {   // h = the project, versionId = a version the person already chose, instName = installation already known
  const type = h.project_type, id = h.project_id || h.id, title = h.title; h = { ...h, project_id: id };
  const run = n => versionId ? doInstall(n, id, versionId) : versionDialog(h, n, vid => doInstall(n, id, vid));
  if (type === 'modpack') return versionId ? doPack(id, versionId, title) : versionDialog(h, null, vid => doPack(id, vid, title));
  if (instName) return run(instName);
  const m = modal(`<h3 style="margin-top:0">Install ${esc(title)} to...</h3>${S.instances.length ? `<div class="grid">${S.instances.map(i => { const no = i.locked && type !== 'resourcepack'; return `<div class="card inst" ${no ? 'style="opacity:.45;cursor:not-allowed" title="Latest and Snapshot installations only take resource packs"' : `data-n="${esc(i.name)}"`}>${thumb(i, 40)}<div class="grow"><b>${esc(i.name)}</b><small>${LD[i.loader || 'vanilla']} ${esc(i.version)}${no ? ' · resource packs only' : ''}</small></div>${no ? '' : ico('dl', 16)}</div>`; }).join('')}</div>` : '<p class="sub">You have no installations yet.</p>'}
    <div class="row" style="margin-top:14px"><button class="btn g" id="mk">${ico('plus', 14)} New installation</button></div>`);
  $$('[data-n]', m).forEach(c => {
    c.onclick = () => { m.remove(); run(c.dataset.n); };
    api.installedMap({ source: F.src, name: c.dataset.n }).then(r => {   // installations that already have it say so and offer Uninstall
      if (!r || r.ok === false || !r[id] || !c.isConnected) return;
      $('small', c).insertAdjacentHTML('beforeend', ' · <span class="okt">Installed</span>');
      c.insertAdjacentHTML('beforeend', `<button class="btn red sm" data-un>${ico('trash', 14)} Uninstall</button>`);
      $('[data-un]', c).onclick = e => { e.stopPropagation(); m.remove(); confirmUninstall(c.dataset.n, id, title); };
    }).catch(() => {});
  });
  $('#mk', m).onclick = () => { m.remove(); installDialog(); };
}

// ---------- pages ----------
const pages = {
  async browse(arg) {
    const tok = cur, target = arg?.target ? S.instances.find(i => i.name === arg.target) : null;
    if (arg?.fresh) { F = { type: arg.type || 'mod', q: '', loader: target && target.loader !== 'vanilla' ? target.loader : '', mc: target ? target.version : '', sort: 'relevance', src: F.src || 'modrinth' }; arg.fresh = false; }
    if (F.src === 'curseforge' && F.type === 'modpack') F.type = 'mod';   // CurseForge modpacks are not supported (yet)
    TGT = target ? target.name : null;
    try { await loadV(); } catch { V = { versions: [] }; } if (cur !== tok) return;
    const rel = V.versions.filter(v => v.type === 'release'), order = F.src === 'curseforge' ? ['mod', 'resourcepack', 'shader'] : ['modpack', 'mod', 'resourcepack', 'shader'], tn = Object.fromEntries(TYPES);
    view.innerHTML = `<div class="panel"><div class="phead"><div class="ptabs"><button class="pt" data-go="inst">Installations</button>${order.map(t => `<button class="pt ${F.type === t ? 'on' : ''}" data-t="${t}">${tn[t]}</button>`).join('')}</div><button class="px" id="px" title="Close">${ico('close', 20)}</button></div>
      <div class="sbar"><label class="sbox">${ico('search', 20)}<input id="q" type="text" placeholder="Search ${BRAND[F.src].name}" value="${esc(F.q)}" autocomplete="off" spellcheck="false"></label>
        <button class="src" id="src" title="Choose where to browse from">${brand(F.src, 22)}<span>${BRAND[F.src].name}</span>${ico('chev', 14)}</button></div>
      <div class="fbar">${target ? `<span class="chip" style="margin:0">Installing to <b>${esc(target.name)}</b></span>` : ''}
        ${F.type === 'mod' ? `<select id="ld">${[['', 'Any loader'], ['fabric', 'Fabric'], ['quilt', 'Quilt']].map(([v, n]) => `<option value="${v}" ${F.loader === v ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
        <select id="mc"><option value="">Any version</option>${rel.slice(0, 60).map(v => `<option ${v.id === F.mc ? 'selected' : ''}>${esc(v.id)}</option>`).join('')}</select>
        <select id="sort">${[['relevance', 'Relevance'], ['downloads', 'Downloads'], ['follows', 'Follows'], ['updated', 'Updated']].map(([v, n]) => `<option value="${v}" ${F.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div id="res"></div></div>`;
    $('#px').onclick = () => { stack = []; go('home'); };
    $$('[data-go]').forEach(b => b.onclick = () => { stack = []; go('library'); });
    $$('[data-t]').forEach(b => b.onclick = () => { F.type = b.dataset.t; if (F.type !== 'mod') F.loader = ''; pages.browse(arg); });
    $('#src').onclick = async e => { const k = await srcMenu(e.currentTarget); if (!k || k === F.src) return; F.src = k; pages.browse(arg); };
    if ($('#ld')) $('#ld').onchange = e => { F.loader = e.target.value; run(); };
    $('#mc').onchange = e => { F.mc = e.target.value; run(); }; $('#sort').onchange = e => { F.sort = e.target.value; run(); };
    let t; $('#q').oninput = e => { F.q = e.target.value; clearTimeout(t); t = setTimeout(run, 350); };

    // what the installation we are browsing for already has: those rows show Uninstall instead of Install
    const loadInst = async () => { const r = target ? await api.installedMap({ source: F.src, name: target.name }).catch(() => ({})) : {}; INST = r && r.ok !== false ? r : {}; };
    const act = (id, ty, ti) => INST[id] ? `<button class="btn red" data-un="${esc(id)}" data-ti="${esc(ti)}">${ico('trash', 14)} Uninstall</button>` : `<button class="btn" data-ins="${esc(id)}" data-ty="${esc(ty)}" data-ti="${esc(ti)}">${ico('dl', 14)} Install</button>`;
    const box = $('#res');
    box.onclick = e => {   // one handler for every row, so rows can be redrawn without re-binding
      const ins = e.target.closest('[data-ins]'), un = e.target.closest('[data-un]'), row = e.target.closest('.rrow');
      if (ins) pick({ project_id: ins.dataset.ins, project_type: ins.dataset.ty, title: ins.dataset.ti }, null, target?.name);
      else if (un) confirmUninstall(target.name, un.dataset.un, un.dataset.ti);
      else if (row) go('project', row.dataset.pr);
    };
    REFRESH = async () => {
      if (cur !== tok || !$('#res')) return; await loadInst();
      $$('.rrow', box).forEach(r => { r.classList.toggle('has', !!INST[r.dataset.pr]); $('.macts', r).innerHTML = act(r.dataset.pr, r.dataset.ty, r.dataset.ti); });
    };
    const problem = msg => {   // CurseForge without (or with a wrong) API key: ask for it right here
      if (!/API key/i.test(msg)) return `<p class="sub" style="padding:10px 20px">${esc(msg)}</p>`;
      return `<div class="keybox">${brand('curseforge', 28)}<div class="grow"><b>${esc(msg)}</b><p>CurseForge needs a free API key. Create one at <a href="https://console.curseforge.com/" target="_blank">console.curseforge.com</a> and paste it here. It stays on this computer.</p>
        <div class="row"><input id="cfk" type="password" placeholder="CurseForge API key" value="" autocomplete="off" spellcheck="false" style="flex:1;min-width:0"><button class="btn" id="cfs">Save key</button></div></div></div>`;
    };
    async function run(more) {
      if (!$('#res')) return; if (!more) box.innerHTML = '<p class="sub" style="padding:10px 20px">Searching...</p>';
      try {
        const [r] = await Promise.all([api.search({ query: F.q, type: F.type, loader: F.loader, mc: F.mc, sort: F.sort, source: F.src, offset: more ? $$('.rrow', box).length : 0 }), more ? null : loadInst()]); if (cur !== tok || !$('#res')) return;
        if (r.ok === false) {
          box.innerHTML = problem(r.message || 'Search failed');
          if ($('#cfs')) $('#cfs').onclick = async () => { const v = $('#cfk').value.trim(); if (!v) return; await save({ cfKey: v }); run(); };
          return;
        }
        const html = r.hits.map(h => `<div class="rrow ${INST[h.project_id] ? 'has' : ''}" data-pr="${esc(h.project_id)}" data-ty="${esc(h.project_type)}" data-ti="${esc(h.title)}">${thumb({ icon: h.icon_url, name: h.title }, 56)}
          <div class="grow"><b>${esc(h.title)}</b><div class="rd">${esc(h.description)}</div><div>${(h.versions || []).length ? `<span class="chip">${esc(h.versions[h.versions.length - 1])}</span>` : ''}${(h.display_categories || h.categories || []).slice(0, 3).map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div></div>
          <div class="macts">${act(h.project_id, h.project_type, h.title)}</div></div>`).join('') || '<p class="sub" style="padding:10px 20px">No results.</p>';
        if (more) { $('#more')?.remove(); box.insertAdjacentHTML('beforeend', html); } else box.innerHTML = html;
        if (r.hits.length === 24) box.insertAdjacentHTML('beforeend', '<div style="padding:8px 20px 20px"><button class="btn g" id="more">Load more</button></div>');
        if ($('#more')) $('#more').onclick = () => run(true);
      } catch { if ($('#res')) box.innerHTML = `<p class="sub" style="padding:10px 20px">Could not reach ${BRAND[F.src].name}.</p>`; }
    }
    run();
  },

  async project(id) {
    const tok = cur; view.innerHTML = '<p class="sub">Loading...</p>';
    const r = await api.project({ id, source: F.src }); if (cur !== tok) return;
    if (r.ok === false) return view.innerHTML = `<p class="sub">${esc(r.message)}</p>`;
    const { p, versions, author } = r; let tab = 'desc', ins = {}, vinfo = {};
    const tgt = TGT && S.instances.find(x => x.name === TGT) ? TGT : null, isPack = p.project_type === 'modpack', h = { project_id: id, project_type: p.project_type, title: p.title };
    const load = async () => {   // when we came from "Browse" of one installation: is it installed there, and which versions fit it?
      if (!tgt || isPack) return;
      const [a, b] = await Promise.all([api.installedMap({ source: F.src, name: tgt }).catch(() => ({})), api.versionList({ source: F.src, projectId: id, type: p.project_type, name: tgt }).catch(() => null)]);
      ins = a && a.ok !== false ? a : {}; vinfo = Array.isArray(b) ? Object.fromEntries(b.map(v => [v.id, v])) : {};
    };
    await load(); if (cur !== tok) return;
    const draw = () => {
      view.innerHTML = `<div class="hero">${thumb({ icon: p.icon_url, name: p.title }, 88)}<div class="grow"><h1>${esc(p.title)}</h1><div class="sub" style="margin:2px 0 0">${esc(p.description)}</div>
        <div style="margin-top:6px">${author ? `by <b>${esc(author)}</b> &nbsp;` : ''}${fmt(p.downloads)} downloads &nbsp; ${fmt(p.followers)} followers &nbsp; <span class="srcb">${brand(F.src, 14)}${BRAND[F.src].name}</span></div></div>
        ${ins[id] ? `<button class="btn red" id="un">${ico('trash', 16)} Uninstall</button>` : `<button class="btn" id="ins">${ico('dl', 16)} Install</button>`}<button class="px pg" id="px" title="Close">${ico('close', 20)}</button></div>
        <div class="tabs"><button class="tab ${tab === 'desc' ? 'on' : ''}" data-tb="desc">Description</button><button class="tab ${tab === 'ver' ? 'on' : ''}" data-tb="ver">Versions</button></div>
        ${tab === 'desc' ? `<div class="split"><div class="card body grow">${md(p.body || '')}</div><div class="card" style="width:230px;flex:none">
          <h4>Compatibility</h4>${(p.loaders || []).map(l => `<span class="chip">${esc(l)}</span>`).join('')}<div style="margin-top:6px">${esc((p.game_versions || []).slice(-6).reverse().join(', '))}</div>
          <h4 style="margin-top:14px">License</h4>${esc(p.license?.name || p.license?.id || 'Unknown')}
          ${p.source_url ? `<h4 style="margin-top:14px">Links</h4><a href="${esc(p.source_url)}" target="_blank">Source</a>` : ''}</div></div>`
          : `<div>${versions.map(v => { const vi = vinfo[v.id], cur_ = ins[id] && [v.version_number, v.name].includes(ins[id].version); return `<div class="card row ${vi && !vi.compatible ? 'dim' : ''}" style="margin-bottom:8px"><div class="grow"><b>${esc(v.name || v.version_number)}</b>${vi?.recommended ? '<span class="pill ok">Recommended</span>' : ''}${cur_ ? '<span class="pill ok">Installed</span>' : ''}<small>${esc(v.version_number)} - ${esc(v.game_versions.slice(-4).join(', '))} - ${esc(v.loaders.join(', '))}</small></div>
          <span class="pill">${esc(v.version_type)}</span><span class="stat">${fmt(v.downloads)} ↓</span><button class="btn sm g" data-v="${esc(v.id)}">${ico('dl', 14)} Install</button></div>`; }).join('') || '<p class="sub">No versions.</p>'}</div>`}`;
      $('#px').onclick = closePage;
      if ($('#ins')) $('#ins').onclick = () => pick(h, null, tgt);
      if ($('#un')) $('#un').onclick = () => confirmUninstall(tgt, id, p.title);
      $$('[data-tb]').forEach(b => b.onclick = () => { tab = b.dataset.tb; draw(); });
      $$('[data-v]').forEach(b => b.onclick = () => pick(h, b.dataset.v, tgt));
    };
    REFRESH = async () => { if (cur !== tok) return; await load(); draw(); };
    draw();
  },

  async instance(name) {
    const tok = cur; let i = S.instances.find(x => x.name === name);
    if (!i) return view.innerHTML = '<p class="sub">Instance not found.</p>';
    let tab = 'content';
    const draw = async () => {
      i = S.instances.find(x => x.name === name) || i; const keep = view.scrollTop;
      view.innerHTML = `<div class="hero">${thumb(i, 80)}<div class="grow"><h1>${esc(i.name)}</h1><div class="sub" style="margin:0">${LD[i.loader || 'vanilla']} ${esc(i.version)}${i.loaderVersion ? ' (' + esc(i.loaderVersion) + ')' : ''}${i.playtime ? ' · ' + fmtTime(i.playtime) + ' played' : ''}</div></div>
        <button class="btn g" id="edb">${ico('edit', 15)} Edit</button><button class="btn" id="pbtn"></button><button class="px pg" id="px" title="Close">${ico('close', 20)}</button></div>
        <div class="tabs">${[['content', 'Content'], ['worlds', 'Worlds'], ['shots', 'Screenshots'], ['logs', 'Logs'], ['opts', 'Options']].map(([t, n]) => `<button class="tab ${tab === t ? 'on' : ''}" data-tb="${t}">${n}</button>`).join('')}</div><div id="tabv"></div>`;
      $('#px').onclick = closePage; if (i.locked) $('#edb').style.display = 'none'; $('#edb').onclick = () => installDialog(i); drawPlayBtn(); $('#pbtn').onclick = () => GAME.status !== 'stopped' && GAME.name === name ? api.stop() : play(i);
      $$('[data-tb]').forEach(b => b.onclick = () => { tab = b.dataset.tb; draw(); });
      const tv = $('#tabv'), alive = () => cur === tok && !!$('#tabv'); DROP = null;
      if (tab === 'logs') { tv.innerHTML = `<pre id="log">${esc((LOGS[name] || ['No log yet - press Play.']).join('\n'))}</pre>`; }
      else if (tab === 'opts') await optionsTab(tv, i, name, draw);
      else if (tab === 'shots') await shotsTab(tv, name, alive);
      else if (tab === 'worlds') await worldsTab(tv, name, alive);
      else await contentTab(tv, i, name, alive);
      if (alive()) view.scrollTop = keep;
    };
    draw();
  },

};

function drawAccts() {
  if (!$('#acc-list')) return;
  const row = a => `<div class="arow ${a.uuid === S.active ? 'cur' : ''}" data-nm="${esc(a.name)}">${avatarHTML(a, 44)}
    <div class="grow"><b>${esc(a.name)}</b><small>${a.type === 'microsoft' ? 'Microsoft' : 'Offline'}</small></div>
    ${a.uuid === S.active ? '<small class="inuse">In use</small>' : `<button class="btn g sm" data-use="${a.uuid}">Use</button>`}<button class="ib" data-more="${a.uuid}" title="More options" aria-label="More options">${ico('dots', 18)}</button></div>`;
  const ms = S.accounts.filter(a => a.type === 'microsoft');
  $('#acc-list').innerHTML = S.accounts.map(row).join('') || '<p class="sub">No accounts yet. Add one below.</p>';
  if (ms.length > (ACC.msCount || 0) && $('#msinfo')) { $('#msinfo').textContent = ''; toast('Signed in as ' + (ms.find(a => a.uuid === S.active) || ms[0]).name); }
  ACC.msCount = ms.length;
  bindAvatars($('#accts'));
  $$('[data-use]').forEach(b => b.onclick = async () => { S = await api.useAccount(b.dataset.use); drawSide(); drawAccts(); loadSkin(cur); });
  $$('[data-more]').forEach(b => b.onclick = async () => {
    const a = S.accounts.find(x => x.uuid === b.dataset.more); if (!a) return;
    const ms = a.type === 'microsoft';
    const k = await popMenu(b, [['edit', 'Edit skin &amp; cape'], ...(a.uuid === S.active ? [] : [['open', 'Use this account']]), ['del', ms ? 'Sign out' : 'Remove account']], a.name);
    if (k === 'edit') go('accountskin', a.uuid);
    else if (k === 'open') { S = await api.useAccount(a.uuid); drawSide(); drawAccts(); }
    else if (k === 'del') {
      if (!await ask(ms ? `Sign out of ${a.name}?` : `Remove the offline account "${a.name}"? Its local skin and cape stay on disk.`, ms ? 'Sign out' : 'Remove')) return;
      S = await api.removeAccount(a.uuid); drawSide(); drawAccts();
    }
  });
}

// boot() lives at the end of ext.js so every script is loaded before startup
