// LostSky theme system, icon editor, redesigned Home / Library / Settings
const THEMES = {
  lostsky: { n: 'LostSky Black', bg: '#000000', surface: '#0a0a0a', raised: '#161616', line: '#262626', text: '#a3a3a3', hi: '#fafafa', accent: '#3f3f46' },
  graphite: { n: 'Graphite', bg: '#1a1b1e', surface: '#212225', raised: '#2b2d31', line: '#363840', text: '#a8abb2', hi: '#f2f3f5', accent: '#2f7df6' },
  midnight: { n: 'Midnight', bg: '#0f1320', surface: '#151a2b', raised: '#1f2539', line: '#2b3350', text: '#a9b2cc', hi: '#eef1fa', accent: '#5b8cff' },
  rose: { n: 'Rose Quartz', bg: '#1a1216', surface: '#21171c', raised: '#2e2027', line: '#42303a', text: '#c9b0bc', hi: '#fbeff4', accent: '#e8719f' },
  emerald: { n: 'Emerald', bg: '#0f1613', surface: '#141d19', raised: '#1d2923', line: '#2a3a32', text: '#a5bdb0', hi: '#ecf8f1', accent: '#2fbf71' },
  citrine: { n: 'Citrine', bg: '#18150f', surface: '#1f1b14', raised: '#2b251b', line: '#3d3526', text: '#c4b7a0', hi: '#fbf4e6', accent: '#e8a62c' },
  obsidian: { n: 'Obsidian', bg: '#0c0c0e', surface: '#131316', raised: '#1c1c20', line: '#2a2a30', text: '#a1a1aa', hi: '#fafafa', accent: '#b8b8c6' }
};
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
function applyTheme() {
  const t = THEMES[S.theme] || THEMES.lostsky, a = S.accent || t.accent, st = document.documentElement.style;
  for (const k of ['bg', 'surface', 'raised', 'line', 'text', 'hi']) st.setProperty('--' + k, t[k]);
  st.setProperty('--accent', a); st.setProperty('--on', lum(a) > .3 ? '#0b0614' : '#ffffff');
  document.body.classList.toggle('noanim', S.anim === false);
  document.body.classList.toggle('nowall', S.wall === false);   // Settings > Background Picture   // Settings > Smooth Animations
  api.titlebar({ color: t.surface, bg: t.bg, symbol: t.text });
  const tc = { bg: t.bg, surface: t.surface, line: t.line, text: t.text, hi: t.hi, accent: a };   // remembered so the startup box can use the same colours
  if (JSON.stringify(tc) !== JSON.stringify(S.tc)) { S.tc = tc; api.setSettings({ tc }); }
  ACCENT2 = getComputedStyle(document.documentElement).getPropertyValue('--accent2').trim() || ACCENT2;
}
let ACCENT2 = '#ffffff';
let vReq = null;   // one shared request, so startup and the New installation dialog never fetch the list twice
async function loadV() {
  if (V?.versions?.length) return V;
  return vReq || (vReq = api.versions().then(r => (V = r?.versions ? r : { versions: [] })).finally(() => { vReq = null; }));
}
loadV().catch(() => {});   // start loading right away (in parallel with the splash) so the list is ready before anyone opens the dialog
const ago = t => { const m = (Date.now() - t) / 6e4; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; };
addEventListener('keydown', e => { if (e.key === 'Escape') { const o = $$('.ov').pop(); if (o) o.close ? o.close() : o.remove(); } });
// make sure text boxes always take keyboard focus (Electron can lose it after the window was minimized / a game started)
addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('input:not([type=checkbox]):not([type=file]):not([type=color]),textarea'); if (t && document.activeElement !== t) setTimeout(() => t.focus(), 0); }, true);
addEventListener('focus', () => window.api && api.focusWindow && api.focusWindow());

const CRYSTALS = `<svg class="crys" viewBox="0 0 420 320" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><path class="cr c1" d="M230 40Q230 120 310 120Q230 120 230 200Q230 120 150 120Q230 120 230 40z" fill="var(--accent)" opacity="0.22"/><path class="cr c2" d="M345 162Q345 200 383 200Q345 200 345 238Q345 200 307 200Q345 200 345 162z" fill="var(--accent)" opacity="0.18"/><path class="cr c3" d="M120 193Q120 215 142 215Q120 215 120 237Q120 215 98 215Q120 215 120 193z" fill="var(--accent)" opacity="0.16"/></svg>`;
const GRIDIC = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="3" r="1.3"/><circle cx="8" cy="3" r="1.3"/><circle cx="13" cy="3" r="1.3"/><circle cx="3" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="13" cy="8" r="1.3"/><circle cx="3" cy="13" r="1.3"/><circle cx="8" cy="13" r="1.3"/><circle cx="13" cy="13" r="1.3"/></svg>';
const NEWSIC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/></svg>';
const instBlurb = i => i.locked ? (i.auto === 'snapshot' ? 'Always follows the newest Minecraft snapshot.' : 'Always follows the newest Minecraft release.')
  : [i.playtime ? fmtTime(i.playtime) + ' played' : 'Not played yet', i.played ? 'last played ' + ago(i.played) : ''].filter(Boolean).join(' \u00b7 ');
pages.home = function () {
  const tok = cur, list = sideList(), sel = selected(), meta = i => `${LD[i.loader || 'vanilla']} ${i.version}`;
  const hero = sel ? `<div class="hbc"><div class="eyebrow">LOSTSKY \u00b7 ${esc(meta(sel).toUpperCase())}</div><h1>${esc(sel.name)}</h1><p>${esc(instBlurb(sel))}</p>
      <div class="row" style="gap:8px;flex-wrap:nowrap"><button class="btn lg" data-play="${esc(sel.name)}" data-lbl="Launch"></button><button class="btn g mini" id="hm" title="More">${ico('dots', 18)}</button></div></div>`
    : `<div class="hbc"><div class="eyebrow">LOSTSKY</div><h1>Welcome${acct() ? ', ' + esc(acct().name) : ''}</h1><p>Create your first installation to start playing.</p>
      <div class="row"><button class="btn lg" id="hnew">${ico('plus', 16)} New installation</button></div></div>`;
  const card = i => `<button class="ic2 ${sel && sel.name === i.name ? 'on' : ''}" data-sel="${esc(i.name)}" title="${esc(i.name)} - ${esc(verLabel(i))}" style="--h:${i.hue ?? hue(i.name)}"><span class="bdg">${thumb(i, 20)}</span><b>${esc(i.name)}</b><small>${esc(meta(i))}</small></button>`;
  view.innerHTML = `<div class="hm2"><section class="hb">${CRYSTALS}${hero}</section>
    <section class="shelf">${list.map(card).join('')}<button class="ic2 gridb" id="hall" title="Open Library">${GRIDIC}</button></section>
    <div class="crumbs"><span>Home</span>${ico('chev', 11)}<span>Installations</span><span class="grow"></span><button class="ib" id="hn" title="Minecraft news">${NEWSIC}</button></div></div>`;
  bindInst($('.hm2'));
  $$('.shelf [data-sel]').forEach(b => {
    b.onclick = async () => { if (S.selected !== b.dataset.sel) { await save({ selected: b.dataset.sel }); if (cur === tok) render(); } };
    b.ondblclick = () => go('instance', b.dataset.sel);
    b.oncontextmenu = e => { e.preventDefault(); instMenu(b.dataset.sel, { x: e.clientX, y: e.clientY }); };
  });
  $('.shelf .on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  if ($('#hm')) $('#hm').onclick = e => instMenu(sel.name, e.currentTarget);
  if ($('#hnew')) $('#hnew').onclick = () => installDialog();
  $('#hall').onclick = () => { stack = []; go('library'); };
  $('#hn').onclick = showNews;
};
async function showNews() {
  const m = modal('<h3 style="margin-top:0">Minecraft news</h3><div id="nwm"><p class="sub">Loading news...</p></div>'); m.firstChild.classList.add('wide');
  let r; try { r = await api.news(); } catch { r = { ok: false }; } if (!m.isConnected) return;
  const items = r && r.ok !== false && r.items || [], box = $('#nwm', m);
  if (!items.length) return void (box.innerHTML = '<p class="sub">Could not reach Mojang\'s news feed. Your installations still work offline.</p>');
  const when = d => { const t = new Date(d); return isNaN(t) ? '' : ' \u00b7 ' + t.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
  const pic = u => u ? `style="background-image:url('${esc(u)}')"` : '', [f, ...rest] = items;
  box.innerHTML = `<div class="feature"><div class="pic" ${pic(f.image)}></div><span class="tag sub" style="margin:0">${esc(f.type || 'update')}${esc(when(f.date))}</span><h2 class="t">${esc(f.title)}</h2><p>${esc(f.text || '')}</p><a class="btn g sm" href="${esc(f.url)}" target="_blank">Read more</a></div>
    ${rest.length ? `<h2>Earlier updates</h2><div class="news">${rest.map(n => `<a class="nw" href="${esc(n.url)}" target="_blank"><div class="pic" ${pic(n.image)}></div><div class="t"><b>${esc(n.title)}</b><small>${esc(n.type || '')}${esc(when(n.date))}</small></div></a>`).join('')}</div>` : ''}`;
}

const PTABS = [['inst', 'Installations'], ['modpack', 'Modpacks'], ['mod', 'Mods'], ['resourcepack', 'Resource Packs'], ['shader', 'Shaders']];
const MI = {   // filled icons, like SKLauncher's menu
  edit: '<path fill="currentColor" stroke="none" d="M3 17.25V21h3.75L17.8 9.95l-3.75-3.75L3 17.25zM20.7 7.05a1 1 0 0 0 0-1.4l-2.35-2.35a1 1 0 0 0-1.4 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>',
  dup: '<path fill="currentColor" stroke="none" d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/>',
  dir: '<path fill="currentColor" stroke="none" d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/>',
  del: '<path fill="currentColor" stroke="none" d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>',
  fav: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', open: '<path d="M5 12h14M13 6l6 6-6 6"/>'
};
function popMenu(at, items, title) {   // context menu at an element or at {x, y}; resolves with the chosen key (or null)
  $('.menu')?.remove(); const m = document.createElement('div'); m.className = 'menu';
  m.innerHTML = (title ? `<div class="mh">${esc(title)}</div>` : '') + items.map(([k, t, c]) => `<button data-k="${k}" class="${c || ''}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MI[k] || ''}</svg>${t}</button>`).join('');
  document.body.appendChild(m);
  const r = at.getBoundingClientRect ? at.getBoundingClientRect() : null, x = r ? r.right - m.offsetWidth : at.x, y = r ? r.bottom + 4 : at.y;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  return new Promise(res => { const off = e => { if (m.contains(e.target) && !e.target.closest('button')) return; removeEventListener('pointerdown', off, true); const k = e.target.closest?.('.menu [data-k]')?.dataset.k; m.remove(); res(k || null); }; setTimeout(() => addEventListener('pointerdown', off, true), 0); });
}
// the installation menu (⋮ button, and right-click in the manager or the sidebar)
async function instMenu(n, at) {
  const i = S.instances.find(x => x.name === n); if (!i) return;
  const k = await popMenu(at, [['open', 'Mods, logs &amp; content'], ['edit', 'Edit installation'], ['dup', 'Duplicate installation'], ['dir', 'Open installation directory'], ['del', 'Delete installation']].filter(([k]) => !(i.locked && (k === 'edit' || k === 'del'))), verLabel(i));
  const refresh = () => { drawSide(); if (cur.p === 'library' || cur.p === 'home') render(); };
  if (k === 'open') { if (S.selected !== n) await save({ selected: n }); go('instance', n); }
  else if (k === 'edit') installDialog(i);
  else if (k === 'dir') api.openFolder(n);
  else if (k === 'fav') { await save({ instances: S.instances.map(x => x.name === n ? { ...x, fav: !x.fav } : x) }); refresh(); }
  else if (k === 'dup') { toast('Duplicating...'); const r = await api.duplicateInstance(n); if (r.ok === false) return toast(r.message); S = r; toast('Installation duplicated'); refresh(); }
  else if (k === 'del' && await ask(`Delete "${n}" and all its files?`)) {
    S = await api.deleteInstance(n); drawSide();
    if (cur.p === 'instance' && cur.arg === n) { stack = []; go('home'); } else if (cur.p === 'library' || cur.p === 'home') render();
  }
}
pages.library = function () {
  view.innerHTML = `<div class="panel"><div class="phead"><div class="ptabs">${PTABS.map(([k, n]) => `<button class="pt ${k === 'inst' ? 'on' : ''}" data-pt="${k}">${n}</button>`).join('')}</div><button class="px" id="px" title="Close">${ico('close', 20)}</button></div>
    <div class="ptool"><button class="tbtn" id="newi">${ico('plus', 20)} New installation</button><button class="tbtn" id="imp">${ico('dl', 18)} Import modpack</button><span class="grow"></span>
      <select id="ls"><option value="recent">Last played</option><option value="time">Most played</option><option value="name">Name</option><option value="version">Version</option></select><input id="lf" placeholder="Filter..." style="width:170px"></div>
    <div id="lg"></div></div>`;
  $('#ls').value = S.sort || 'recent';
  const draw = () => {
    const q = $('#lf').value.toLowerCase(), sel = selected()?.name, l = sortInst(S.instances.filter(i => i.name.toLowerCase().includes(q)), $('#ls').value);
    $('#lg').innerHTML = l.map(i => `<div class="mrow ${i.name === sel ? 'sel' : ''}" data-r="${esc(i.name)}">${thumb(i, 36)}<div class="grow"><b>${esc(i.name)}${i.fav ? ' <span style="color:#ffcf5a;font-size:12px">★</span>' : ''}</b><small>${esc(verLabel(i))}${i.playtime ? ' · ' + fmtTime(i.playtime) + ' played' : ''}</small></div>
      <div class="macts"><button class="btn" data-play="${esc(i.name)}" data-lbl="1"></button><button class="sq" data-fold="${esc(i.name)}" title="Open folder">${ico('folder', 18)}</button><button class="sq" data-menu="${esc(i.name)}" title="More">⋮</button></div></div>`).join('')
      || '<p class="sub" style="padding:14px 20px">No installations match. Press New installation to create one.</p>';
    bindInst($('#lg'));
  };
  $('#lf').oninput = draw; $('#ls').onchange = async e => { await save({ sort: e.target.value }); draw(); };
  $('#newi').onclick = () => installDialog(); $('#px').onclick = closePage;
  $('#imp').onclick = async e => { const b = e.currentTarget; b.disabled = true; toast('Importing modpack - this can take a few minutes...'); const r = await api.importPack(); b.disabled = false;
    if (r.ok === false) return toast(r.message); if (r.cancelled) return; S = await api.getSettings(); drawSide(); toast(`${r.name} imported`); render(); };
  $$('[data-pt]').forEach(b => b.onclick = () => { if (b.dataset.pt !== 'inst') go('browse', { fresh: true, type: b.dataset.pt }); });
  const lg = $('#lg');
  lg.onclick = async e => {
    const f = e.target.closest('[data-fold]'); if (f) return void api.openFolder(f.dataset.fold);
    const mn = e.target.closest('[data-menu]'); if (mn) return void instMenu(mn.dataset.menu, mn);
    if (e.target.closest('[data-play]')) return;
    const row = e.target.closest('[data-r]'); if (!row) return;
    $$('.mrow', lg).forEach(r => r.classList.toggle('sel', r === row)); if (S.selected !== row.dataset.r) save({ selected: row.dataset.r });
  };
  lg.oncontextmenu = e => { const row = e.target.closest('[data-r]'); if (!row) return; e.preventDefault(); $$('.mrow', lg).forEach(r => r.classList.toggle('sel', r === row)); if (S.selected !== row.dataset.r) save({ selected: row.dataset.r }); instMenu(row.dataset.r, { x: e.clientX, y: e.clientY }); };
  lg.ondblclick = e => { const row = e.target.closest('[data-r]'); if (row && !e.target.closest('button')) go('instance', row.dataset.r); };
  draw();
};

function pickIcon(file, cb) {
  const fr = new FileReader();
  fr.onload = () => {
    const im = new Image(); im.onerror = () => toast('Could not read that image');
    im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const s = Math.min(im.width, im.height);
      c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 128, 128); cb(c.toDataURL('image/png')); };
    im.src = fr.result;
  };
  fr.readAsDataURL(file);
}
async function optionsTab(tv, i, name, redraw) {
  await loadV(); const vs = V.versions.filter(v => v.type === 'release').map(v => v.id); if (!vs.includes(i.version)) vs.unshift(i.version);
  const upd = async p => { await save({ instances: S.instances.map(x => x.name === name ? { ...x, ...p } : x) }); redraw(); };
  tv.innerHTML = `<div class="card"><h3 style="margin-top:0">Appearance</h3><div class="row" style="gap:18px;align-items:flex-start"><div id="ipv">${thumb(i, 88)}</div><div class="grow">
      <div class="row"><input id="rn" value="${esc(name)}" maxlength="40" style="flex:1"><button class="btn g" id="rnb">Rename</button></div>
      <div class="row" style="margin-top:12px;gap:8px">${Object.entries(PRESETS).map(([k, p]) => `<button class="pst ${presetFor(i) === k && !i.icon ? 'on' : ''}" data-ps="${k}" title="${p.n}">${presetTile(k, 38)}</button>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn g sm" id="up">Upload image</button><button class="btn g sm" id="rs">Reset icon</button><input type="file" id="fi" accept="image/*" hidden></div>
      <p class="sub" style="margin:10px 0 0">Pick one of the icons, or upload your own image. Reset goes back to the default icon for this installation.</p></div></div></div>
    <div class="card" style="margin-top:12px"><h3 style="margin-top:0">Game</h3><div class="row">
      <select id="ov">${vs.map(v => `<option ${v === i.version ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      <select id="ol">${['fabric', 'quilt', 'vanilla'].map(l => `<option value="${l}" ${l === (i.loader || 'vanilla') ? 'selected' : ''}>${LD[l]}</option>`).join('')}</select><button class="btn g" id="ap">Apply</button></div>
      <p class="sub" style="margin:8px 0">Changing version or loader may break installed mods.</p>
      <div class="row"><input id="or" type="number" min="1024" step="512" placeholder="Global (${S.ram || 2048})" value="${i.ram || ''}" style="width:170px"><span class="sub" style="margin:0">MB RAM override (empty = global)</span></div>
      <div class="row" style="margin-top:10px"><input id="oj" placeholder="Extra JVM arguments for this instance (optional)" value="${esc(i.jvmArgs || '')}" style="flex:1"></div></div>
    <div class="row" style="margin-top:12px"><button class="btn g" id="of">${ico('folder', 16)} Open folder</button><button class="btn g" id="dup">Duplicate</button><button class="btn red" id="del">${ico('trash', 16)} Delete instance</button></div>`;
  $('#rnb').onclick = async () => {
    const nn = $('#rn').value.trim(); if (!nn || nn === name) return;
    const r = await api.renameInstance({ old: name, name: nn }); if (r.ok === false) return toast(r.message);
    S = r; drawSide(); stack.pop(); cur = { p: 'instance', arg: nn }; render();
  };
  $('#up').onclick = () => $('#fi').click();
  $$('[data-ps]', tv).forEach(b => b.onclick = () => upd({ icon: null, preset: b.dataset.ps }));
  DROP = { label: 'set as instance icon', fn: files => { const f = files.find(f => f.type.startsWith('image/')); f ? pickIcon(f, d => upd({ icon: d, preset: null })) : toast('Drop an image file (png, jpg, gif...)'); } };
  $('#fi').onchange = e => e.target.files[0] && pickIcon(e.target.files[0], d => upd({ icon: d, preset: null }));
  $('#rs').onclick = () => upd({ icon: null, preset: null });
  $('#ap').onclick = () => { const nv = $('#ov').value; upd({ version: nv, loader: $('#ol').value, loaderVersion: null, ...(nv !== i.version ? { auto: null } : {}) }); toast('Version updated'); };
  $('#or').onchange = e => upd({ ram: +e.target.value || null });
  $('#oj').onchange = e => upd({ jvmArgs: e.target.value.trim() });
  $('#of').onclick = () => api.openFolder(name);
  $('#dup').onclick = async () => { toast('Duplicating...'); const r = await api.duplicateInstance(name); if (r.ok === false) return toast(r.message); S = r; toast('Instance duplicated'); go('library'); };
  $('#del').onclick = async () => { if (await ask(`Delete "${name}" and all its files?`)) { S = await api.deleteInstance(name); drawSide(); stack = []; go('library'); } };
  if (i.locked) {   // default installation: name, icon, version, loader and deleting are locked
    $('#rn').closest('.row').remove(); $('[data-ps]', tv).parentElement.remove(); $('#up').closest('.row').remove();
    const note = $('.sub', tv); note.textContent = 'Default installation: it always follows the latest ' + (i.auto === 'snapshot' ? 'snapshot' : 'release') + '. Its name, icon, version and loader are locked.';
    const gr = $('#ov').closest('.row'); gr.nextElementSibling.remove(); gr.remove(); $('#del').remove();
  }
}

pages.settings = function (tab = 'general') {
  const d = {}, g = k => k in d ? d[k] : S[k], th = () => THEMES[g('theme')] || THEMES.lostsky;
  const cbx = (k, on, tx = ['Enabled', 'Disabled']) => `<label class="cbx"><input type="checkbox" data-k="${k}" data-tx="${tx.join('|')}" ${on ? 'checked' : ''}><i></i><span>${on ? tx[0] : tx[1]}</span></label>`;
  const draw = () => {
    view.innerHTML = `<div class="panel setfull"><div class="phead"><div class="ptabs"><button class="pt ${tab === 'general' ? 'on' : ''}" data-tab="general">General</button><button class="pt ${tab === 'about' ? 'on' : ''}" data-tab="about">About</button></div><button class="px" id="px" title="Close">${ico('close', 20)}</button></div>
    <div class="pbody">${tab === 'about' ? `<div class="about"><h3 class="sec">LostSky Client</h3><p>Version ${esc(window.APPVER || '')}</p><div id="aupd"></div><p>A Minecraft launcher for Fabric and Quilt with Modrinth built in: mods, modpacks, resource packs and shaders.</p><p>LostSky is not affiliated with Mojang or Microsoft. Minecraft is a trademark of Mojang AB.</p></div>` : `<div class="cols"><div>
      <h3 class="sec">Appearance</h3>
      <div class="fld"><span class="lb">Theme</span><select data-k="theme">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${(g('theme') || 'lostsky') === k ? 'selected' : ''}>${t.n}</option>`).join('')}</select></div>
      <div class="fld"><span class="lb">Accent Color</span><div class="accin"><input type="color" id="ca" value="${g('accent') || th().accent}"><input type="text" id="cah" value="${g('accent') || th().accent}" maxlength="7" spellcheck="false"><button class="btn g sm" id="car">Reset</button></div></div>
      <h3 class="sec">Interface</h3>
      <div class="fld"><span class="lb">Installations Sorting</span><select data-k="sort">${[['recent', 'Sort installations by last played'], ['time', 'Sort installations by play time'], ['name', 'Sort installations by name'], ['version', 'Sort installations by version']].map(([v, n]) => `<option value="${v}" ${(g('sort') || 'recent') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="fld"><span class="lb">When the game starts</span><select data-k="onLaunch">${[['keep', 'Keep launcher open'], ['minimize', 'Minimize launcher'], ['background', 'Run launcher in the background']].map(([v, n]) => `<option value="${v}" ${(['minimize', 'background'].includes(g('onLaunch')) ? g('onLaunch') : 'keep') === v ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="hp">Background keeps the launcher alive in the system tray: the X button hides it instead of closing, and it also hides once the game has loaded and returns when the game closes. Click the tray icon to open it, right-click it and choose Close LostSky Client to really quit.</div></div>
      <div class="fld"><span class="lb">Background Picture</span>${cbx('wall', g('wall') !== false)}<div class="hp">Shows the Minecraft wallpaper behind the launcher. Applies as soon as you save.</div></div>
      <div class="fld"><span class="lb">Smooth Animations</span>${cbx('anim', g('anim') !== false)}<div class="hp">Fades, slides and hover effects across the launcher. Turn off on slower PCs. Applies as soon as you save.</div></div>
      <div class="fld"><span class="lb">Window Animations</span>${cbx('noWinAnim', !g('noWinAnim'))}<div class="hp">Windows only, needs a restart. Turn off to remove the zoom effect when the window opens, maximizes or minimizes. It may also stop you resizing by dragging the window edges (the maximize button still works).</div></div>
      <h3 class="sec">Accounts</h3>
      <div class="fld"><button class="btn g" id="goacc">Open Account page</button><div class="hp">Add accounts, switch between them and change your skin and cape.</div></div>
    </div><div>
      <h3 class="sec">Performance</h3>
      <div class="fld"><span class="lb">Game Memory (MB)</span><input type="number" min="1024" step="512" data-k="ram" data-t="n" value="${g('ram') || 2048}"><div class="hp">Installations can override this in their own options.</div></div>
      <div class="fld"><span class="lb">Java</span><div class="row" style="flex-wrap:nowrap;max-width:420px"><input type="text" data-k="javaPath" class="wide" placeholder="Automatic (downloads the right version)" value="${esc(g('javaPath') || '')}"><button class="btn g sm" id="jb">Browse</button><button class="btn g sm" id="jd">Auto-detect</button></div><div class="hp" id="jmsg">Leave empty to let LostSky download the right Java for each version.</div></div>
      <div class="fld"><span class="lb">Extra JVM Arguments</span><input type="text" class="wide" data-k="jvmArgs" placeholder="-XX:+UseG1GC" value="${esc(g('jvmArgs') || '')}" style="max-width:420px"><div class="hp">Applied to every installation.</div></div>
      <div class="fld"><span class="lb">Hardware Acceleration</span>${cbx('hwAccel', !!g('hwAccel'))}<div class="hp">Needs a restart. Leave disabled (default) if the window zooms, flickers or looks blurry. Enable it for smoother animations on a good GPU.</div></div>
      <h3 class="sec">Features</h3>
      <div class="fld"><span class="lb">Discord Rich Presence</span>${cbx('discordOn', g('discordOn'))}<div class="hp" id="dcst"></div></div>
      <div class="fld"><span class="lb">Discord Application ID</span><input type="text" data-k="discordId" placeholder="Create one at discord.com/developers/applications" value="${esc(g('discordId') || '')}" autocomplete="off" spellcheck="false"></div>
      <div class="fld"><span class="lb">Discord Big Icon Name</span><input type="text" data-k="discordImage" placeholder="Optional" value="${esc(g('discordImage') || '')}" autocomplete="off" spellcheck="false"><div class="hp">Needs the Discord desktop app open and Share my activity turned on.</div></div>
    </div></div>`}</div>
    <div class="pfoot"><span class="note" id="note"></span>${tab === 'general' ? '<button class="btn" id="sv" disabled>Save</button>' : ''}</div></div>`;
    wire(); dirty();
  };
  const dirty = () => { const sv = $('#sv'); if (sv) sv.disabled = !Object.keys(d).length; const n = $('#note'); if (n) n.textContent = Object.keys(d).length ? 'You have unsaved changes' : ''; };
  const set = (k, v) => { d[k] = v; dirty(); };
  function wire() {
    $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
    $('#px').onclick = closePage;
    if (tab === 'about' && window.aboutUpdate) window.aboutUpdate();
    if (tab !== 'general') return;
    $$('[data-k]').forEach(el => {
      if (el.type === 'checkbox') el.onchange = () => { const [on, off] = el.dataset.tx.split('|'); el.nextElementSibling.nextElementSibling.textContent = el.checked ? on : off; set(el.dataset.k, el.dataset.k === 'noWinAnim' ? !el.checked : el.checked); };
      else if (el.tagName === 'SELECT') el.onchange = () => { set(el.dataset.k, el.value); if (el.dataset.k === 'theme') { d.accent = null; draw(); } };
      else el.oninput = () => set(el.dataset.k, el.dataset.t === 'n' ? Math.max(1024, +el.value || 2048) : el.value.trim());
    });
    $('#ca').oninput = e => { $('#cah').value = e.target.value; set('accent', e.target.value); };
    $('#cah').oninput = e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { $('#ca').value = e.target.value; set('accent', e.target.value); } };
    $('#car').onclick = () => { d.accent = null; dirty(); $('#ca').value = $('#cah').value = th().accent; };
    $('#jb').onclick = async () => { const p = await api.pickJava(); if (p) { set('javaPath', p); draw(); } };
    $('#jd').onclick = async () => {
      const b = $('#jd'), msg = $('#jmsg'); b.disabled = true; b.textContent = 'Detecting...'; if (msg) msg.textContent = 'Looking for Java on this computer...';
      let r; try { r = await api.detectJava(); } catch (e) { r = { ok: false, message: e.message }; }
      b.disabled = false; b.textContent = 'Auto-detect';
      if (!r || r.ok === false) { if (msg) msg.textContent = 'Detection failed' + (r && r.message ? ': ' + r.message : ''); return; }
      if (!r.list.length) { if (msg) msg.textContent = 'No Java found. Leave the field empty and LostSky will download the right one automatically.'; return; }
      if (msg) msg.textContent = `Found ${r.list.length} Java installation${r.list.length > 1 ? 's' : ''}.`;
      const cur = g('javaPath') || '';
      const m = modal(`<h3 style="margin-top:0">Detected Java</h3><div class="grid" style="grid-template-columns:1fr">${r.list.map((j, n) => `<div class="card inst" data-j="${n}" style="${j.path === cur ? 'outline:2px solid var(--accent)' : ''}"><div class="grow"><b>Java ${esc(j.major || j.version)} · ${esc(j.vendor)}</b><small style="word-break:break-all">${esc(j.version)} · ${esc(j.path)}</small></div></div>`).join('')}</div>
        <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn g" id="jauto">Use automatic</button><button class="btn g" id="jcl">Cancel</button></div>`);
      $$('[data-j]', m).forEach(c => c.onclick = () => { set('javaPath', r.list[+c.dataset.j].path); m.remove(); draw(); });
      $('#jauto', m).onclick = () => { set('javaPath', ''); m.remove(); draw(); };
      $('#jcl', m).onclick = () => m.remove();
    };
    $('#goacc').onclick = () => go('account');
    $('#sv').onclick = async () => {
      const restart = ('hwAccel' in d && !!d.hwAccel !== !!S.hwAccel) || ('noWinAnim' in d && !!d.noWinAnim !== !!S.noWinAnim);
      const b = $('#sv'); b.disabled = true;
      await save(d); applyTheme();
      for (const k of Object.keys(d)) delete d[k];   // nothing left unsaved; the page already shows the new values, so it is not redrawn
      dirty(); const n = $('#note'); if (n) n.textContent = 'All changes saved'; toast('Settings saved');
      if (restart && await ask('Restart the launcher now to apply the window / hardware acceleration change?', 'Restart')) api.restart();
    };
    api.discordStatus().then(t => { const e = $('#dcst'); if (e) e.textContent = t; });
  }
  draw();
};


// ---------- instance icons, drag & drop, content manager, screenshots, worlds ----------
let DROP = null;   // current page's file-drop handler: { label, fn(files) }
const PRESETS = {
  vanilla: { n: 'Vanilla', src: 'icons/vanilla.png' },
  snapshot: { n: 'Snapshot', src: 'icons/snapshot.png' },
  fabric: { n: 'Fabric', src: 'icons/fabric.png', px: true },
  quilt: { n: 'Quilt', src: 'icons/quilt.png' }
};
const isRelease = v => /^\d+\.\d+(\.\d+)?$/.test(String(v || ''));
// default icon: Fabric / Quilt by loader, otherwise Vanilla for releases and Snapshot for snapshots
const defaultPreset = i => ({ fabric: 'fabric', quilt: 'quilt' }[i.loader] || (i.version && !isRelease(i.version) ? 'snapshot' : 'vanilla'));
const presetFor = i => i.preset && PRESETS[i.preset] ? i.preset : defaultPreset(i);
const presetTile = (k, sz) => { const p = PRESETS[k] || PRESETS.vanilla;
  return `<img class="ic pimg" style="width:${sz}px;height:${sz}px${p.px ? ';image-rendering:pixelated' : ''}" src="${p.src}" alt="${p.n}" draggable="false">`; };
const bytes = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : (n || 0) + ' B';
const TL = { mod: 'Mods', resourcepack: 'Resource packs', shader: 'Shaders' }, TS = { mod: 'Mod', resourcepack: 'Resource pack', shader: 'Shader' };

// drop overlay (also stops Electron from navigating to a dropped file)
(() => {
  const dz = document.createElement('div'); dz.id = 'dz'; dz.innerHTML = `<div>${ico('dl', 46)}<b></b><span>Release to drop</span></div>`; document.body.appendChild(dz);
  let n = 0; const isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (!isFiles(e)) return; e.preventDefault(); if (!DROP) return; n++; dz.querySelector('b').textContent = 'Drop to ' + DROP.label; dz.classList.add('on'); });
  addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault(); });
  addEventListener('dragleave', e => { if (!isFiles(e)) return; n = Math.max(0, n - 1); if (!n) dz.classList.remove('on'); });
  addEventListener('drop', e => { if (!isFiles(e)) return; e.preventDefault(); n = 0; dz.classList.remove('on'); if (DROP) DROP.fn([...e.dataTransfer.files]); else toast('Open an instance first, then drop files on it'); });
})();

async function contentTab(tv, i, name, alive) {
  let items = [], q = '', ty = 'all'; const sel = new Set(), key = x => x.dir + '|' + x.file, pair = k => { const [dir, file] = k.split('|'); return { dir, file }; };
  const subDir = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
  tv.innerHTML = `<div class="row" style="margin-bottom:12px"><input id="cq" placeholder="Search installed content..." style="flex:1;min-width:160px">
    <button class="btn g" id="cf" title="Open folder">${ico('folder', 16)}</button><button class="btn g" id="cu">${ico('dl', 16)} Check updates</button><button class="btn g" id="cp">${ico('dl', 16)} Add files</button><button class="btn" id="add">${ico('plus', 16)} Browse Modrinth</button></div>
    <div class="tabs" id="cc"></div><div id="cb"></div><div id="cl"><p class="sub">Loading...</p></div>`;
  const load = async () => { const r = await api.contentList(name); items = Array.isArray(r) ? r : []; for (const k of [...sel]) if (!items.some(x => key(x) === k)) sel.delete(k); };
  const shown = () => items.filter(x => (ty === 'all' || x.type === ty) && mcPlain(x.title + ' ' + x.file).toLowerCase().includes(q)).sort((a, b) => mcPlain(a.title).localeCompare(mcPlain(b.title)));
  function paint() {
    if (!alive() || !$('#cl')) return;
    const L = shown(), on = items.filter(x => x.enabled).length, total = items.reduce((s, x) => s + (x.size || 0), 0);
    $('#cc').innerHTML = [['all', 'All'], ...Object.entries(TL)].map(([t, n]) => `<button class="tab ${ty === t ? 'on' : ''}" data-ty="${t}">${n} <small style="display:inline;opacity:.7">${t === 'all' ? items.length : items.filter(x => x.type === t).length}</small></button>`).join('')
      + `<span class="sub" style="margin:0 0 0 auto;align-self:center">${on}/${items.length} enabled · ${bytes(total)}</span>`;
    $('#cb').innerHTML = sel.size ? `<div class="card row bulk"><b>${sel.size} selected</b><span class="grow"></span><button class="btn g sm" data-b="enable">Enable</button><button class="btn g sm" data-b="disable">Disable</button><button class="btn red sm" data-b="remove">${ico('trash', 14)} Delete</button><button class="btn g sm" data-b="clear">Clear</button></div>` : '';
    $('#cl').innerHTML = L.length ? `<label class="row selall"><input type="checkbox" id="sa" ${L.every(x => sel.has(key(x))) ? 'checked' : ''}><span class="sub" style="margin:0">Select all shown</span></label>`
      + L.map(x => `<div class="card row crow ${x.enabled ? '' : 'off'} ${sel.has(key(x)) ? 'sel' : ''}"><input type="checkbox" data-s="${esc(key(x))}" ${sel.has(key(x)) ? 'checked' : ''}>${thumb({ icon: x.icon, name: mcPlain(x.title) || '?' }, 40)}
        <div class="grow"><b>${mcText(x.title)}</b><small>${esc([TS[x.type], x.version, bytes(x.size)].filter(Boolean).join(' · '))} · ${esc(mcPlain(x.file))}</small></div>
        <label class="sw"><input type="checkbox" data-tg="${esc(key(x))}" ${x.enabled ? 'checked' : ''}><span></span></label><button class="ib" data-rm="${esc(key(x))}" title="Delete">${ico('trash', 16)}</button></div>`).join('')
      : `<div class="drop-empty">${ico('dl', 34)}<b>${items.length ? 'Nothing matches' : 'No content yet'}</b><span>${i.locked ? 'Drag resource packs here, or press Add files. This installation is vanilla, so mods and shaders are not supported.' : 'Drag .jar mods, resource packs or shaders here, or press Add files.'}</span></div>`;
  }
  const report = async r => {
    if (r.ok === false) toast(r.message);
    else toast(r.added.length ? `Added ${r.added.length} file${r.added.length === 1 ? '' : 's'}${r.skipped.length ? `, skipped ${r.skipped.length}` : ''}` : r.skipped.length ? 'Skipped: ' + r.skipped.join(', ') : 'Nothing added');
    await load(); paint();
  };
  DROP = { label: `add to ${name}`, fn: async files => { const paths = files.map(f => api.pathFor(f)).filter(Boolean); if (!paths.length) return toast('Could not read the dropped files'); report(await api.addContent({ n: name, paths, type: ty === 'all' ? null : ty })); } };
  $('#cq').oninput = e => { q = e.target.value.toLowerCase(); paint(); };
  $('#cf').onclick = () => api.openSub({ n: name, dir: subDir[ty] || 'mods' });
  $('#cp').onclick = async () => report(await api.pickContent(name));
  $('#add').onclick = () => go('browse', { target: name, fresh: true, ...(i.locked ? { type: 'resourcepack' } : {}) });
  $('#cu').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Checking...';
    const r = await api.contentCheck(name); b.disabled = false; b.innerHTML = `${ico('dl', 16)} Check updates`;
    if (r.ok === false) return toast(r.message);
    if (r.identified) { await load(); paint(); }
    if (!r.updates.length) return toast(`Everything is up to date (${r.checked} checked${r.identified ? ', ' + r.identified + ' identified' : ''})`);
    const m = modal(`<h3 style="margin-top:0">${r.updates.length} update${r.updates.length === 1 ? '' : 's'} available</h3><div style="max-height:46vh;overflow:auto">${r.updates.map((u, k) => `<label class="card row" style="margin-bottom:8px;cursor:pointer"><input type="checkbox" data-u="${k}" checked style="accent-color:var(--accent)"><div class="grow"><b>${esc(u.title)}</b><small>${esc(u.from)} → ${esc(u.to)} · ${TS[u.type]}</small></div></label>`).join('')}</div>
      <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn g" id="ux">Cancel</button><button class="btn" id="uo">Update selected</button></div>`);
    $('#ux', m).onclick = () => m.remove();
    $('#uo', m).onclick = async () => {
      const pick = $$('[data-u]', m).filter(c => c.checked).map(c => r.updates[+c.dataset.u]); if (!pick.length) return;
      $('#uo', m).disabled = true; $('#uo', m).textContent = 'Updating...';
      const x = await api.contentUpdate({ n: name, items: pick }); m.remove();
      toast(x.ok === false ? x.message : x.errors.length ? `Updated ${x.n}, failed: ${x.errors.join('; ')}` : `Updated ${x.n} item${x.n === 1 ? '' : 's'}`); await load(); paint();
    };
  };
  tv.onclick = async e => {
    const t = e.target.closest('[data-ty],[data-b],[data-rm]'); if (!t) return;
    if (t.dataset.ty) { ty = t.dataset.ty; paint(); }
    else if (t.dataset.rm) { await api.contentRemove({ n: name, ...pair(t.dataset.rm) }); sel.delete(t.dataset.rm); await load(); paint(); }
    else if (t.dataset.b === 'clear') { sel.clear(); paint(); }
    else if (t.dataset.b) {
      const list = [...sel].map(pair); if (t.dataset.b === 'remove' && !await ask(`Delete ${list.length} item${list.length === 1 ? '' : 's'}?`)) return;
      const r = await api.contentBulk({ n: name, action: t.dataset.b, items: list }); if (r.ok === false) toast(r.message);
      if (t.dataset.b === 'remove') sel.clear(); await load(); paint();
    }
  };
  tv.onchange = async e => {
    const t = e.target;
    if (t.dataset.s !== undefined) { t.checked ? sel.add(t.dataset.s) : sel.delete(t.dataset.s); paint(); }
    else if (t.dataset.tg !== undefined) { await api.contentToggle({ n: name, ...pair(t.dataset.tg) }); await load(); paint(); }
    else if (t.id === 'sa') { shown().forEach(x => t.checked ? sel.add(key(x)) : sel.delete(key(x))); paint(); }
  };
  await load(); paint();
}

async function shotsTab(tv, name, alive) {
  tv.innerHTML = '<p class="sub">Loading...</p>';
  let r = await api.shotsList(name); if (!Array.isArray(r)) r = []; if (!alive()) return;
  tv.innerHTML = `<div class="row" style="margin-bottom:12px"><div class="grow sub" style="margin:0">${r.length} screenshot${r.length === 1 ? '' : 's'}</div><button class="btn g" id="sf">${ico('folder', 16)} Open folder</button></div>`
    + (r.length ? `<div class="shots">${r.map((s, k) => `<div class="shot" data-k="${k}"><img src="${esc(s.url)}" loading="lazy" alt=""><div class="cap"><span>${esc(ago(s.time))}</span><button class="ib" data-d="${k}" title="Delete">${ico('trash', 14)}</button></div></div>`).join('')}</div>`
      : `<div class="drop-empty">${ico('browse', 34)}<b>No screenshots yet</b><span>Press F2 in game to take one - it will show up here.</span></div>`);
  $('#sf').onclick = () => api.openSub({ n: name, dir: 'screenshots' });
  tv.onclick = async e => {
    const d = e.target.closest('[data-d]');
    if (d) { e.stopPropagation(); const s = r[+d.dataset.d]; if (await ask(`Delete ${s.file}?`)) { await api.shotsDelete({ n: name, file: s.file }); shotsTab(tv, name, alive); } return; }
    const c = e.target.closest('[data-k]'); if (!c) return; const s = r[+c.dataset.k];
    const m = modal(`<img src="${esc(s.url)}" style="width:100%;border-radius:12px"><div class="row" style="margin-top:12px"><div class="grow"><b>${esc(s.file)}</b><small>${esc(new Date(s.time).toLocaleString())} · ${bytes(s.size)}</small></div><button class="btn g" id="sh">Show in folder</button><button class="btn" id="sx">Close</button></div>`);
    m.querySelector('.md').style.width = 'min(920px,92vw)'; $('#sh', m).onclick = () => api.shotsShow({ n: name, file: s.file }); $('#sx', m).onclick = () => m.remove();
  };
}

async function worldsTab(tv, name, alive) {
  tv.innerHTML = '<p class="sub">Loading...</p>';
  let r = await api.savesList(name); if (!Array.isArray(r)) r = []; if (!alive()) return;
  tv.innerHTML = `<div class="row" style="margin-bottom:12px"><div class="grow sub" style="margin:0">${r.length} world${r.length === 1 ? '' : 's'}</div><button class="btn g" id="wb">Backups</button><button class="btn g" id="wf">${ico('folder', 16)} Open saves folder</button></div>`
    + (r.map(w => `<div class="card row" style="margin-bottom:8px">${presetTile('vanilla', 40)}<div class="grow"><b>${esc(w.name)}</b><small>Last played ${esc(ago(w.time))}</small></div><button class="ib" data-bk="${esc(w.name)}" title="Back up this world">${ico('dl', 16)}</button><button class="ib" data-w="${esc(w.name)}" title="Delete world">${ico('trash', 16)}</button></div>`).join('')
      || `<div class="drop-empty">${ico('library', 34)}<b>No worlds yet</b><span>Worlds you create in this instance will appear here.</span></div>`);
  $('#wf').onclick = () => api.openSub({ n: name, dir: 'saves' }); $('#wb').onclick = () => api.openSub({ n: name, dir: 'backups' });
  tv.onclick = async e => {
    const k = e.target.closest('[data-bk]');
    if (k) { toast('Backing up...'); const x = await api.backupWorld({ n: name, name: k.dataset.bk }); toast(x.ok === false ? x.message : `Backed up "${k.dataset.bk}" (see Backups)`); return; }
    const b = e.target.closest('[data-w]'); if (!b) return;
    if (await ask(`Permanently delete the world "${b.dataset.w}"? This cannot be undone.`)) { const x = await api.savesDelete({ n: name, name: b.dataset.w }); if (x.ok === false) toast(x.message); worldsTab(tv, name, alive); }
  };
}

// ---------- scroll fix, playtime, update checker helpers ----------
const fmtTime = ms => { const m = Math.floor((ms || 0) / 6e4); return m < 1 ? '<1m' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
// Reliable mouse-wheel scrolling: the content area is scrolled by us unless an inner box (log, dialog) can still scroll.
addEventListener('wheel', e => {
  if (e.ctrlKey) return;
  const v = document.getElementById('view'); if (!v) return;
  for (let el = e.target; el && el !== v && el !== document.body; el = el.parentElement) {
    if (el.nodeType !== 1) continue; const oy = getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1 && (e.deltaY < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return;
  }
  if (document.querySelector('.ov')) return;
  if (v.scrollHeight > v.clientHeight) { v.scrollTop += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY; e.preventDefault(); }
}, { passive: false });

// ---------- boot (runs after app.js + ext.js are fully loaded) ----------
const splash = {
  el: () => document.getElementById('splash'),
  set(msg, pct) {
    const e = splash.el(); if (!e) return;
    api.splashStatus(msg);   // shown in the small startup window
  },
  hide() {
    const e = splash.el(); if (e) e.remove();
    api.splashDone();
  },
  fail(err) {
    const e = splash.el(); if (!e) return;
    api.splashDone && api.splashDone();   // show the main window so the error can be read
    e.classList.add('err');
    e.querySelector('.st').textContent = 'Something went wrong while starting';
    const d = e.querySelector('.detail'); d.hidden = false; d.textContent = String(err && (err.stack || err.message) || err);
    e.querySelector('.retry').hidden = false;
  }
};
// default installations: "Latest Release" and "Latest Snapshot" (created once; they follow Mojang's latest versions until you change their version)
async function ensureDefaults() {
  try {
    const v = await loadV(), lt = v.latest; if (!lt) return;
    let list = [...S.instances], changed = false;
    list = list.map(i => i.auto && !i.locked ? (changed = true, { ...i, locked: true }) : i);   // older builds: mark the built-ins as locked
    const defs = [['Latest Release', 'release', lt.release], ['Latest Snapshot', 'snapshot', lt.snapshot]];
    for (const [name, auto, ver] of [...defs].reverse())
      if (ver && !list.some(i => i.locked && i.auto === auto) && !list.some(i => i.name === name)) { changed = true;
        list.unshift({ name, version: ver, loader: 'vanilla', loaderVersion: null, ram: null, jvmArgs: '', dir: null, played: 0, auto, locked: true, preset: auto === 'release' ? 'vanilla' : 'snapshot' }); }
    list = list.map(i => { const ver = i.locked && i.auto === 'release' ? lt.release : i.locked && i.auto === 'snapshot' ? lt.snapshot : null; if (ver && i.version !== ver) { changed = true; return { ...i, version: ver }; } return i; });
    if (changed || !S.defaultsSeeded) { await save({ instances: list, defaultsSeeded: true, ...(S.selected && list.some(i => i.name === S.selected) ? {} : { selected: 'Latest Release' }) }); if (!document.querySelector('.ov') && ['home', 'library'].includes(cur.p)) render(); }   // never redraw the page while a dialog is open
  } catch (e) { console.error(e); }
}
// Track the Home page (news feed + its pictures) so the loading screen can wait for it
const _homePage = pages.home;
pages.home = function () {
  const p = Promise.resolve(_homePage.apply(this, arguments)).then(() => {
    const urls = [...document.querySelectorAll('#nws .pic')].slice(0, 3).map(e => /url\(['"]?([^'")]+)/.exec(e.getAttribute('style') || '')?.[1]).filter(Boolean);
    return Promise.race([Promise.all(urls.map(u => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = u; }))), new Promise(r => setTimeout(r, 4000))]);
  }).catch(() => {});
  window.HOME_READY = p; return p;
};
const MIN_SPLASH_MS = 0;   // no artificial wait: the window opens as soon as the interface is ready
async function boot() {
  const started = Date.now();
  try {
    if (!window.api) throw new Error('Launcher bridge (preload.js) failed to load.');
    splash.set('Loading settings...', 25);
    S = await Promise.race([api.getSettings(), new Promise((_, r) => setTimeout(() => r(new Error('Timed out loading settings')), 10000))]);
    if (!S || !Array.isArray(S.accounts)) S = { ...S, instances: S?.instances || [], accounts: S?.accounts || [] };
    splash.set('Applying theme...', 55); applyTheme();
    splash.set('Preparing interface...', 80); drawSide();
    splash.set('Almost ready...', 95); render();
    const updP = typeof checkUpdate === 'function' ? checkUpdate() : null;   // look for a new version on GitHub now, while the news loads
    if (window.HOME_READY) { splash.set('Loading news...', 97); await Promise.race([window.HOME_READY, new Promise(r => setTimeout(r, 9000))]); }   // wait for the home page / Minecraft news (max 9 s, e.g. when offline)
    if (updP) { splash.set('Checking for updates...', 98); await Promise.race([updP, new Promise(r => setTimeout(r, 8000))]); }   // the loading screen waits for the answer (8 s at most, e.g. when offline)
    splash.set('Almost ready...', 99); await new Promise(r => setTimeout(r, 2500));   // news is in: keep the loading screen a moment longer so it doesn't just flash by
    splash.set('Ready', 100);
    const left = MIN_SPLASH_MS - (Date.now() - started);   // optional minimum time for the loading screen
    if (left > 0) await new Promise(r => setTimeout(r, left));
    splash.hide();
    ensureDefaults();
  } catch (e) { console.error(e); splash.fail(e); }
}
addEventListener('error', e => { if (splash.el()) splash.fail(e.error || e.message); });
addEventListener('unhandledrejection', e => { if (splash.el()) splash.fail(e.reason); });
document.querySelector('#splash .retry').onclick = () => location.reload();
addEventListener('DOMContentLoaded', boot);   // after every script has loaded
