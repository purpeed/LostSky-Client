// Skins & capes.
//  - Microsoft accounts: changed through Mojang's profile API, so everyone in multiplayer sees them.
//  - Offline accounts: kept as local files and loaded in game by the CustomSkinLoader mod, so ONLY YOU see them.
const fs = require('fs'), path = require('path');
const fsp = fs.promises;
const MC = 'https://api.minecraftservices.com', UA = { 'User-Agent': 'LostSkyClient/2.1' };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX = 2 * 1024 * 1024;
const DEFAULT_OFFLINE_SKIN = path.join(__dirname, 'default-offline-skin.png');
const T = ms => AbortSignal.timeout(ms);

// ---- PNG checks (no dependencies: read the size straight from the header) ----
function dims(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(PNG) || buf.toString('latin1', 12, 16) !== 'IHDR') throw new Error('That file is not a PNG image.');
  if (buf.length > MAX) throw new Error('Image is too large (max 2 MB).');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
const skinOk = (w, h, strict) => strict ? (w === 64 && (h === 64 || h === 32)) : (w % 64 === 0 && (h === w || h === w / 2));
const capeOk = (w, h) => (w % 64 === 0 && h === w / 2) || (w % 22 === 0 && h === w / 22 * 17) || (w % 46 === 0 && h === w / 46 * 22);
function checkSkin(buf, strict) { const { w, h } = dims(buf); if (!skinOk(w, h, strict)) throw new Error(`A skin must be 64x64 or 64x32 pixels (this one is ${w}x${h}).`); }
function checkCape(buf) { const { w, h } = dims(buf); if (!capeOk(w, h)) throw new Error(`A cape must be 64x32 pixels (this one is ${w}x${h}).`); }

// ---- local (offline) storage ----
const dirOf = (base, uuid) => { const id = String(uuid || '').replace(/[^\w-]/g, ''); if (!id) throw new Error('Bad account'); return path.join(base, id); };
const durl = b => 'data:image/png;base64,' + b.toString('base64');
// sha256 of earlier bundled default skins. An account that still holds one of them (an untouched copy) is moved to the current default;
// any skin the user picked themselves has a different hash and is never overwritten.
const OLD_DEFAULT_SKINS = new Set(['ce9b4cc103a88359e22fe4862e582f017474f51efbd68c63a2ed5d4ff6a8bcd7', 'aa6294cf6d5e0f79097a7aa941a4bcfc0b76020008312b7a845610c89c7c63b3']);
const sha256 = b => require('crypto').createHash('sha256').update(b).digest('hex');
async function ensureDefaultSkin(base, uuid) {
  const d = dirOf(base, uuid), skinPath = path.join(d, 'skin.png');
  try { if (!OLD_DEFAULT_SKINS.has(sha256(await fsp.readFile(skinPath)))) return false; } catch {}
  await fsp.mkdir(d, { recursive: true });
  await fsp.copyFile(DEFAULT_OFFLINE_SKIN, skinPath);
  await fsp.writeFile(path.join(d, 'meta.json'), JSON.stringify({ model: 'classic' }));
  return true;
}
async function resetLocalSkin(base, uuid) {
  const d = dirOf(base, uuid);
  await fsp.mkdir(d, { recursive: true });
  await fsp.copyFile(DEFAULT_OFFLINE_SKIN, path.join(d, 'skin.png'));
  await fsp.writeFile(path.join(d, 'meta.json'), JSON.stringify({ model: 'classic' }));
}
async function getLocal(base, uuid) {
  await ensureDefaultSkin(base, uuid); // migrate existing offline accounts to the bundled default skin
  const d = dirOf(base, uuid), rd = f => fsp.readFile(path.join(d, f)).catch(() => null);
  const [s, c, m] = await Promise.all([rd('skin.png'), rd('cape.png'), rd('meta.json')]);
  let model = 'classic'; try { model = JSON.parse(m).model === 'slim' ? 'slim' : 'classic'; } catch {}
  return { skin: s ? durl(s) : null, cape: c && durl(c), model };
}
async function setLocal(base, uuid, kind, buf, model) {
  if (kind === 'skin') checkSkin(buf, false); else checkCape(buf);
  const d = dirOf(base, uuid); await fsp.mkdir(d, { recursive: true });
  await fsp.writeFile(path.join(d, kind + '.png'), buf);
  if (kind === 'skin') await fsp.writeFile(path.join(d, 'meta.json'), JSON.stringify({ model: model === 'slim' ? 'slim' : 'classic' }));
}
const clearLocal = (base, uuid, kind) => fsp.rm(path.join(dirOf(base, uuid), kind + '.png'), { force: true });

// ---- Microsoft accounts (Mojang profile API) ----
async function ms(token, method, p, body) {
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  const r = await fetch(MC + p, { method, signal: T(30000), body: form ? body : body ? JSON.stringify(body) : undefined,
    headers: { ...UA, Authorization: 'Bearer ' + token, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.errorMessage || data.error || `Minecraft services error (${r.status})`);
  return data;
}
async function png(url) {
  const u = new URL(String(url).replace(/^http:/, 'https:'));
  if (!/(^|\.)minecraft\.net$/.test(u.hostname)) throw new Error('Unexpected texture host');
  const r = await fetch(u, { headers: UA, signal: T(15000) });
  if (!r.ok) throw new Error('Texture download failed (' + r.status + ')');
  return Buffer.from(await r.arrayBuffer());
}
async function profileInfo(token) {
  const p = await ms(token, 'GET', '/minecraft/profile');
  const sk = (p.skins || []).find(s => s.state === 'ACTIVE'), capes = p.capes || [];
  const [skin, ...imgs] = await Promise.all([sk ? png(sk.url).then(durl).catch(() => null) : null, ...capes.map(c => png(c.url).then(durl).catch(() => null))]);
  return { skin, model: sk?.variant === 'SLIM' ? 'slim' : 'classic', capes: capes.map((c, i) => ({ id: c.id, alias: c.alias || 'Cape', active: c.state === 'ACTIVE', img: imgs[i] })) };
}
function uploadSkin(token, buf, model) {
  checkSkin(buf, true);
  const fd = new FormData(); fd.append('variant', model === 'slim' ? 'slim' : 'classic'); fd.append('file', new Blob([buf], { type: 'image/png' }), 'skin.png');
  return ms(token, 'POST', '/minecraft/profile/skins', fd);
}
const resetSkin = token => ms(token, 'DELETE', '/minecraft/profile/skins/active');
const setCape = (token, id) => id ? ms(token, 'PUT', '/minecraft/profile/capes/active', { capeId: id }) : ms(token, 'DELETE', '/minecraft/profile/capes/active');

// ---- copy someone's skin by username ----
async function fromName(name) {
  name = String(name || '').trim(); if (!/^\w{1,16}$/.test(name)) throw new Error('Enter a valid Minecraft username.');
  const r = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`, { headers: UA, signal: T(15000) });
  if (r.status === 204 || r.status === 404) throw new Error(`No Minecraft account is named "${name}".`);
  if (!r.ok) throw new Error(`Mojang lookup failed (${r.status})`);
  const { id, name: real } = await r.json();
  const pr = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${id}`, { headers: UA, signal: T(15000) });
  if (!pr.ok) throw new Error(pr.status === 429 ? 'Mojang is rate-limiting skin lookups - try again in a minute.' : `Profile lookup failed (${pr.status})`);
  const prop = ((await pr.json()).properties || []).find(x => x.name === 'textures');
  const t = prop ? JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8')).textures || {} : {};
  if (!t.SKIN) throw new Error(`${real} has no custom skin.`);
  return { name: real, model: t.SKIN.metadata?.model === 'slim' ? 'slim' : 'classic', skin: await png(t.SKIN.url), cape: t.CAPE ? await png(t.CAPE.url).catch(() => null) : null };
}

// ---- before launch: make an offline account's skin/cape visible in game (via CustomSkinLoader) ----
async function prepareLaunch({ base, gameDir, inst, acct, mr, emit }) {
  if (acct.type !== 'offline') return;
  await ensureDefaultSkin(base, acct.uuid);
  const loc = await getLocal(base, acct.uuid), root = path.join(gameDir, 'CustomSkinLoader', 'LocalSkin');
  const put = async (kind, folder, on) => {
    const f = path.join(root, folder, acct.name + '.png');
    if (on) { await fsp.mkdir(path.dirname(f), { recursive: true }); await fsp.copyFile(path.join(dirOf(base, acct.uuid), kind + '.png'), f); }
    else await fsp.rm(f, { force: true });
  };
  if (!loc.skin && !loc.cape) { await put('skin', 'skins', false); await put('cape', 'capes', false); return; }
  if (!inst.loader || inst.loader === 'vanilla') { emit('Your local skin/cape needs a Fabric or Quilt instance - plain Vanilla cannot load custom offline skins.'); return; }
  const mods = path.join(gameDir, 'mods'); await fsp.mkdir(mods, { recursive: true });
  if (!(await fsp.readdir(mods)).some(f => /customskinloader/i.test(f) && /\.jar$/i.test(f))) {
    emit('Adding the CustomSkinLoader mod so your skin/cape show up...');
    let hit = null;
    for (const loader of inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader]) {
      const r = await mr.search({ query: 'CustomSkinLoader', type: 'mod', loader, mc: inst.version, sort: 'downloads' });
      hit = (r.hits || []).find(h => /custom\s*skin\s*loader/i.test(h.title)); if (hit) break;
    }
    if (!hit) throw new Error(`CustomSkinLoader has no build for Minecraft ${inst.version} (${inst.loader})`);
    await mr.install({ gameDir, inst, projectId: hit.project_id });
  }
  await put('skin', 'skins', !!loc.skin); await put('cape', 'capes', !!loc.cape);
}

module.exports = { checkSkin, checkCape, ensureDefaultSkin, resetLocalSkin, getLocal, setLocal, clearLocal, profileInfo, uploadSkin, resetSkin, setCape, fromName, prepareLaunch };
