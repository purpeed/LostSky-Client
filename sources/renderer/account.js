// Account page: add / switch accounts, skin and cape.
// Microsoft accounts change the real Minecraft profile (everyone sees it). Offline accounts keep the skin/cape locally (only you see it).
const ACC = { view: null, info: null };
const loadImg = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('Could not read that image')); im.src = src; });
const readURL = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Could not read that file')); r.readAsDataURL(f); });
const b64 = u => u.slice(u.indexOf(',') + 1);

// Alex-style (slim) skins have a transparent column in the right arm
function isSlim(img) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), k = img.width / 64; c.width = c.height = 1;
  if (img.height < img.width) return false;
  x.drawImage(img, 55 * k, 25 * k, 1, 1, 0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[3] === 0;
}
function capeThumb(cv, img) {
  const ck = img.height * 2 === img.width ? img.width / 64 : img.width * 22 === img.height * 46 ? img.width / 46 : img.width / 22;
  cv.width = 40; cv.height = 64; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, ck, ck, 10 * ck, 16 * ck, 0, 0, 40, 64);
}
// The little 3D bust (head + torso + arms) used in the sidebar and account list, in the style of the crafty.gg bust render.
// Drawn by the launcher itself from the skin (works offline, any account): a tiny software renderer with a perspective camera,
// every box face is looked up straight in the skin pixels, so the pixels stay sharp. Slim/classic arms, hat + second layers, legacy 64x32 and HD skins.
const BUST = { yaw: .0883, pit: -.241, D: 60.367, f: 671.403, tx: 126.934, ty: 127.294, hy: -.078, hp: .185, hs: 1.208, hz: 2.118, pivY: 2, legs: .4, N: 256, SS: 3,
  armR: { az: .1585, ax: -.2235, ay: .0125 }, armL: { az: .2046, ax: -.2966, ay: -.0882 } };   // camera + pose fitted on the reference bust picture
function headFrom(img) {
  const B = BUST, k = img.width / 64, legacy = img.height * 2 === img.width, slim = !legacy && isSlim(img), aw = slim ? 3 : 4;
  const sc = document.createElement('canvas'); sc.width = img.width; sc.height = img.height; const sx = sc.getContext('2d', { willReadFrequently: true }); sx.drawImage(img, 0, 0);
  const sk = sx.getImageData(0, 0, img.width, img.height).data, SW = img.width, SH = img.height;
  const W = B.N * B.SS, u = W / 256, f = B.f * u, tx = B.tx * u, ty = B.ty * u;     // the camera was fitted on a 256px picture
  const col = new Uint8ClampedArray(W * W * 4), zb = new Float32Array(W * W).fill(1e9);
  const mul = (a, b) => { const r = []; for (let i = 0; i < 3; i++) r.push(a[i][0] * b[0] + a[i][1] * b[1] + a[i][2] * b[2]); return r; };
  const rx = a => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
  const ry = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
  const rz = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const mm = (a, b) => [0, 1, 2].map(i => [0, 1, 2].map(j => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], R = mm(rx(B.pit), ry(B.yaw));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // part = a box (centre x, top y, w, h, d) with its spot in the skin [u, v], how much of its height shows, how much it grows (outer layer),
  // and how it is moved (pre = rotation about pivot, scale, offset); mir = left limb of a legacy skin (the right limb's pixels, mirrored)
  function part(cx, y0, w, h, d, uu, vv, vis, g, pre, pivot, scl, off, mir, shadeK) {
    const W2 = w + 2 * g, D2 = d + 2 * g, H2 = vis + g, X0 = cx - W2 / 2, X1 = cx + W2 / 2, Y0 = y0 - g, Z0 = -D2 / 2, Z1 = D2 / 2;
    const L = [   // [normal, origin, u-edge, v-edge, texture rect in skin pixels, light]
      [[0, 0, 1], [X0, Y0, Z1], [W2, 0, 0], [0, H2, 0], [uu + d, vv + d, w, vis], .97],
      [[-1, 0, 0], [X0, Y0, Z0], [0, 0, D2], [0, H2, 0], [mir ? uu + d + w : uu, vv + d, d, vis], .74],
      [[1, 0, 0], [X1, Y0, Z1], [0, 0, -D2], [0, H2, 0], [mir ? uu : uu + d + w, vv + d, d, vis], .86],
      [[0, -1, 0], [X0, Y0, Z0], [W2, 0, 0], [0, 0, D2], [uu + d, vv, w, d], .9]
    ];
    const place = p => { let q = sub(p, pivot).map(v => v * scl); q = mul(pre, q); q = [q[0] + pivot[0] + off[0], q[1] + pivot[1] + off[1], q[2] + pivot[2] + off[2]]; return mul(R, q); };
    for (const [n, o, U, V, t, light] of L) {
      const O = place(o), PU = place([o[0] + U[0], o[1] + U[1], o[2] + U[2]]), PV = place([o[0] + V[0], o[1] + V[1], o[2] + V[2]]);
      const nn = mul(R, mul(pre, n)), ctr = [O[0] + (PU[0] - O[0] + PV[0] - O[0]) / 2, O[1] + (PU[1] - O[1] + PV[1] - O[1]) / 2, O[2] + (PU[2] - O[2] + PV[2] - O[2]) / 2];
      if (dot(nn, [-ctr[0], -ctr[1], B.D - ctr[2]]) <= 0) continue;               // turned away from the camera
      const O2 = [O[0], O[1], B.D - O[2]], A = [PU[0] - O[0], PU[1] - O[1], -(PU[2] - O[2])], Bv = [PV[0] - O[0], PV[1] - O[1], -(PV[2] - O[2])];
      const N = cross(A, Bv), Ns = cross(Bv, O2), Nt = cross(O2, A), lam = dot(O2, N);   // s = r.Ns / r.N, t = r.Nt / r.N, depth = lam / r.N
      let x0 = 1e9, x1 = -1e9, y0p = 1e9, y1p = -1e9;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const P = [O2[0] + a * A[0] + b * Bv[0], O2[1] + a * A[1] + b * Bv[1], O2[2] + a * A[2] + b * Bv[2]], X = tx + f * P[0] / P[2], Y = ty + f * P[1] / P[2];
        x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0p = Math.min(y0p, Y); y1p = Math.max(y1p, Y);
      }
      for (let py = Math.max(0, Math.floor(y0p)); py <= Math.min(W - 1, Math.ceil(y1p)); py++) for (let px = Math.max(0, Math.floor(x0)); px <= Math.min(W - 1, Math.ceil(x1)); px++) {
        const r0 = (px + .5 - tx) / f, r1 = (py + .5 - ty) / f, dn = r0 * N[0] + r1 * N[1] + N[2]; if (Math.abs(dn) < 1e-9) continue;
        let ss = (r0 * Ns[0] + r1 * Ns[1] + Ns[2]) / dn, tt = (r0 * Nt[0] + r1 * Nt[1] + Nt[2]) / dn; const z = lam / dn;
        if (ss < 0 || ss >= 1 || tt < 0 || tt >= 1 || z <= 0 || z >= zb[py * W + px]) continue;
        if (mir) ss = 1 - ss;
        const kx = Math.min(SW - 1, Math.floor((t[0] + ss * t[2]) * k)), ky = Math.min(SH - 1, Math.floor((t[1] + tt * t[3]) * k)), si = (ky * SW + kx) * 4;
        if (sk[si + 3] < 128) continue;                                           // transparent skin pixel (outer layers)
        const di = (py * W + px) * 4, l = light * (shadeK || 1); zb[py * W + px] = z;
        col[di] = sk[si] * l; col[di + 1] = sk[si + 1] * l; col[di + 2] = sk[si + 2] * l; col[di + 3] = 255;
      }
    }
  }
  const none = [0, 0, 0], g = .5, outer = !legacy;
  const arm = side => {                                   // side -1 = character's right (viewer's left)
    const cx = side * (4 + aw / 2), A = side < 0 ? B.armR : B.armL, pre = mm(mm(rz(-side * A.az), rx(A.ax)), ry(A.ay)), pv = [cx, B.pivY, 0], left = side > 0;
    const base = left && !legacy ? [32, 48] : [40, 16];
    part(cx, 0, aw, 12, 4, base[0], base[1], 12, 0, pre, pv, 1, none, left && legacy);
    if (outer) part(cx, 0, aw, 12, 4, left ? 48 : 40, left ? 48 : 32, 12, g, pre, pv, 1, none, false);
  };
  const leg = side => { const left = side > 0, base = left && !legacy ? [16, 48] : [0, 16]; part(side * 2, 12, 4, 12, 4, base[0], base[1], B.legs, 0, I3, none, 1, none, left && legacy); if (outer) part(side * 2, 12, 4, 12, 4, left ? 0 : 0, left ? 48 : 32, B.legs, g, I3, none, 1, none, false); };
  leg(-1); leg(1);
  arm(-1); arm(1);
  part(0, 0, 8, 12, 4, 16, 16, 12, 0, I3, none, 1, none, false);
  if (outer) part(0, 0, 8, 12, 4, 16, 32, 12, g, I3, none, 1, none, false);
  const hpre = mm(rx(B.hp), ry(B.hy)), hoff = [0, 0, B.hz];
  part(0, -8, 8, 8, 8, 0, 0, 8, 0, hpre, none, B.hs, hoff, false);
  part(0, -8, 8, 8, 8, 32, 0, 8, g, hpre, none, B.hs, hoff, false);
  // shrink the supersampled picture to its final size (box filter, alpha-weighted so the edges stay clean)
  const N = B.N, S = B.SS, c = document.createElement('canvas'); c.width = c.height = N; const cx2 = c.getContext('2d'), out = cx2.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let r = 0, gg = 0, b = 0, a = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = ((y * S + j) * W + x * S + i) * 4, al = col[q + 3]; r += col[q] * al; gg += col[q + 1] * al; b += col[q + 2] * al; a += al; }
    const o = (y * N + x) * 4; if (a) { out.data[o] = r / a; out.data[o + 1] = gg / a; out.data[o + 2] = b / a; out.data[o + 3] = a / (S * S); }
  }
  cx2.putImageData(out, 0, 0);
  return c.toDataURL('image/png');
}
async function refreshHeads() {   // build every account's bust from its skin (offline accounts: the bundled/local skin file, no network needed)
  try { const latest = await api.getSettings(); if (latest && Array.isArray(latest.accounts)) S = latest; } catch {}
  const keep = new Set(S.accounts.map(a => a.uuid));
  for (const id of Object.keys(HEADS)) if (!keep.has(id)) delete HEADS[id];
  for (const a of S.accounts) {
    try { const i = await api.accInfo({ uuid: a.uuid }); if (i.skin) HEADS[a.uuid] = headFrom(await loadImg(i.skin)); else delete HEADS[a.uuid]; } catch {}
  }
  drawSide(); if ($('#acc-list')) drawAccts();
}
api.on('accounts', () => { refreshHeads(); });

pages.account = async function () {
  ACC.msCount = S.accounts.filter(x => x.type === 'microsoft').length;
  view.innerHTML = `<div id="accts"><h1 style="margin:8px 0 2px">Wardrobe</h1><p class="sub" style="margin-bottom:14px">Your accounts, skins and capes. Use the ⋮ menu on an account to change its look.</p>
    <div id="acc-list"></div>
    <h3 class="ahead">Add an account</h3>
    <div class="aadd">
      <button class="btn" id="ms">Sign in with Microsoft</button>
      <span class="sub" style="margin:0">or</span>
      <input id="off" type="text" placeholder="Offline username" maxlength="16" autocomplete="off" spellcheck="false">
      <button class="btn g" id="addoff">Add offline</button>
    </div>
    <div class="sub" id="msinfo" style="margin:10px 0 0"></div>
    <div class="sub" id="offinfo" style="margin:6px 0 0"></div></div>`;
  drawAccts();
  $('#ms').onclick = async () => {
    const b = $('#ms'), info = $('#msinfo'); b.disabled = true; info.textContent = 'Contacting Microsoft...';
    const r = await api.msLogin().catch(e => ({ ok: false, message: e.message })); b.disabled = false;
    if (!r.ok) return info.textContent = r.message || 'Could not reach Microsoft.';
    info.innerHTML = `Go to <b>${esc(r.uri)}</b> and enter this code:<div class="acode"><b id="mscode">${esc(r.code)}</b><button class="btn g sm" id="cpc">Copy</button></div>Waiting for you to finish signing in...`;
    $('#cpc').onclick = () => { navigator.clipboard.writeText(r.code).then(() => toast('Code copied')).catch(() => toast('Select the code and copy it manually')); };
  };
  const addOff = async () => {
    const r = await api.addOffline($('#off').value).catch(e => ({ ok: false, message: e.message }));
    if (!r.ok) { $('#offinfo').textContent = r.message; return toast(r.message); }
    $('#offinfo').textContent = ''; toast(`Added ${r.name}`); $('#off').value = ''; $('#off').focus();
  };
  $('#addoff').onclick = addOff;
  $('#off').onkeydown = e => { if (e.key === 'Enter') addOff(); };
};

// Skin & cape editor for one account (opened from the 3-dot menu on the Accounts page)
const tgt = () => S.accounts.find(x => x.uuid === ACC.target);
pages.accountskin = function (uuid) {
  ACC.target = uuid; const a = tgt(); if (!a) return closePage();
  view.innerHTML = `<div class="row" style="margin:8px 0 14px"><button class="btn g sm" id="skback">${ico('back', 16)} Back</button></div>
    <h1 style="margin:0 0 4px">Edit skin &amp; cape</h1><p class="sub"><b>${esc(a.name)}</b> <span class="pill">${a.type === 'microsoft' ? 'Online' : 'Offline'}</span></p><div id="skin"></div>`;
  $('#skback').onclick = closePage;
  loadSkin(cur);
};

async function loadSkin(tok) {
  const box = $('#skin'); if (!box || cur !== tok) return; const a = tgt();
  if (!a) { ACC.info = null; DROP = null; return box.innerHTML = '<p class="sub">This account no longer exists.</p>'; }
  box.innerHTML = '<p class="sub">Loading skin...</p>';
  const info = await api.accInfo({ uuid: a.uuid }); if (cur !== tok || !$('#skin') || tgt()?.uuid !== a.uuid) return;
  if (info.ok === false) return box.innerHTML = `<p class="sub">${esc(info.message)}</p>`;
  ACC.info = info; paintSkin();
  if (info.skin) loadImg(info.skin).then(im => { HEADS[a.uuid] = headFrom(im); drawSide(); }).catch(() => {});
}

function paintSkin() {
  const a = tgt(), i = ACC.info, box = $('#skin'), real = a.type === 'microsoft', tok = cur; if (!box || !a || !i) return;
  const active = real ? i.capes.find(c => c.active) : null, capeImg = real ? active?.img : i.cape;
  box.innerHTML = `<div class="split" style="align-items:flex-start"><div class="card pvc"><div id="pv"></div><div class="tabs" style="justify-content:center;margin:10px 0 0">
      <button class="tab ${ACC.view === 'front' ? 'on' : ''}" data-vw="front">Front</button><button class="tab ${ACC.view === 'side' ? 'on' : ''}" data-vw="side">Side</button><button class="tab ${ACC.view === 'back' ? 'on' : ''}" data-vw="back">Back</button></div>
      <small style="margin-top:8px">Drag to rotate · scroll to zoom · double-click to reset${i.skin ? '' : '<br>Default skin'}</small></div>
    <div class="grow"><div class="card"><h3 style="margin-top:0">Skin</h3>
      <div class="row"><button class="btn" id="su">Upload skin (.png)</button><input type="file" id="sf" accept="image/png" hidden>
        <select id="sm"><option value="auto">Model: auto-detect</option><option value="classic">Classic (wide arms)</option><option value="slim">Slim (3px arms)</option></select>
        <button class="btn g" id="sr">${real ? 'Reset skin' : 'Restore default skin'}</button></div>
      <div class="row" style="margin-top:10px"><input id="sn" placeholder="Copy the skin of a Minecraft username" maxlength="16" style="flex:1;min-width:200px"><button class="btn g" id="si">Import</button></div>
      <p class="sub" style="margin:10px 0 0">${real ? 'Saved to your Minecraft account - everyone on every server sees it.' : 'Offline account: the skin is stored in the launcher and added to the game for you. <b>Only you can see it</b> - other players on a server will not.'}</p></div>
    <div class="card" style="margin-top:12px"><h3 style="margin-top:0">Cape</h3>${real
      ? (i.capes.length ? `<div class="capes"><button class="cp ${active ? '' : 'on'}" data-cape=""><div class="nocape">None</div><small>No cape</small></button>${i.capes.map((c, n) => `<button class="cp ${c.active ? 'on' : ''}" data-cape="${esc(c.id)}"><canvas data-cc="${n}"></canvas><small>${esc(c.alias)}</small></button>`).join('')}</div>`
        : '<p class="sub" style="margin:0">This account does not own any capes yet. Capes come from Mojang events, Minecon, Migrator and similar - they cannot be uploaded.</p>')
      : `<div class="row"><button class="btn" id="cu">Upload cape (.png)</button><input type="file" id="cf" accept="image/png" hidden><button class="btn g" id="cr">Remove cape</button><span class="sub" style="margin:0">64x32 PNG</span></div>
         <p class="sub" style="margin:10px 0 0">${i.cape ? 'Cape set - check the Back view.' : 'No cape set.'} Offline capes are also only visible to you.</p>`}</div>
    ${real ? '' : `<p class="sub" style="margin-top:12px">Offline skins and capes need a <b>Fabric or Quilt</b> instance: the launcher adds the CustomSkinLoader mod for you the next time you press Play.</p>`}</div></div>`;
  const redraw = async () => {
    const host = $('#pv'); if (!host || cur !== tok) return;
    try {
      const [sk, cp] = await Promise.all([i.skin ? loadImg(i.skin) : SK3.defaultSkin(), capeImg ? loadImg(capeImg) : null]);
      if (cur !== tok || !$('#pv')) return;
      SK3.mount(host, sk, { slim: i.model === 'slim', cape: cp });
      host.addEventListener('sk3drag', () => { ACC.view = null; $$('[data-vw]', box).forEach(b => b.classList.remove('on')); });
    } catch (e) { host.textContent = 'Could not draw this skin: ' + e.message; }
  };
  redraw();
  $$('[data-cc]').forEach(c => loadImg(i.capes[+c.dataset.cc].img).then(im => capeThumb(c, im)).catch(() => {}));
  DROP = { label: 'set as your skin', fn: files => { const f = files.find(f => /png$/i.test(f.type) || /\.png$/i.test(f.name)); f ? setSkin(f) : toast('Drop a .png skin file'); } };

  const done = async (p, msg) => {
    const r = await p.catch(e => ({ ok: false, message: e.message })); if (r.ok === false) return toast(r.message);
    toast(msg); await loadSkin(cur); if (!real) refreshHeads();
  };
  async function setSkin(file) {
    try {
      const url = await readURL(file), im = await loadImg(url), pick = $('#sm').value, slim = pick === 'auto' ? isSlim(im) : pick === 'slim';
      toast(real ? 'Uploading skin...' : 'Saving skin...');
      await done(api.accSkin({ uuid: a.uuid, data: b64(url), model: slim ? 'slim' : 'classic' }), real ? 'Skin updated on your account' : 'Skin saved - it shows up in game on next launch');
    } catch (e) { toast(e.message); }
  }
  async function setCape(file) {
    try { const url = await readURL(file); await done(api.accCape({ uuid: a.uuid, data: b64(url) }), 'Cape saved - it shows up in game on next launch'); } catch (e) { toast(e.message); }
  }
  $('#su').onclick = () => $('#sf').click(); $('#sf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; f && setSkin(f); };
  $('#sr').onclick = () => done(api.accSkinReset({ uuid: a.uuid }), 'Skin reset');
  $('#si').onclick = () => { const n = $('#sn').value.trim(); if (n) { toast('Looking up ' + n + '...'); done(api.accImport({ uuid: a.uuid, username: n }), `Copied ${n}'s skin`); } };
  $('#sn').onkeydown = e => { if (e.key === 'Enter') $('#si').click(); };
  if (!real) { $('#cu').onclick = () => $('#cf').click(); $('#cf').onchange = e => { const f = e.target.files[0]; e.target.value = ''; f && setCape(f); };
    $('#cr').onclick = () => done(api.accCape({ uuid: a.uuid, clear: true }), 'Cape removed'); }
  box.onclick = e => {
    const v = e.target.closest('[data-vw]'); if (v) { ACC.view = v.dataset.vw; $$('[data-vw]', box).forEach(b => b.classList.toggle('on', b === v)); return SK3.snap(ACC.view); }
    const c = e.target.closest('[data-cape]'); if (c) done(api.accCape({ uuid: a.uuid, capeId: c.dataset.cape }), c.dataset.cape ? 'Cape equipped' : 'Cape hidden');
  };
}

// offline heads for the sidebar once the launcher has started
setTimeout(() => { if (window.api && typeof S !== 'undefined' && S.accounts) refreshHeads(); }, 1200);
