// Modrinth: search, project info, mod/pack install (with required dependencies), content management
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const API = 'https://api.modrinth.com/v2', UA = { 'User-Agent': 'LostSkyClient/2.0' };
const DIRS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
const j = async u => { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(`Modrinth ${r.status}`); return r.json(); };
const sha1 = f => new Promise((res, rej) => { const h = crypto.createHash('sha1'); fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
const sha1buf = b => crypto.createHash('sha1').update(b).digest('hex');
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); }
const metaFile = d => path.join(d, 'lostsky-content.json');
const readMeta = d => { try { return JSON.parse(fs.readFileSync(metaFile(d), 'utf8')); } catch { return {}; } };
const writeMeta = (d, m) => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(metaFile(d), JSON.stringify(m)); };

// onBytes(received, total) is optional: it drives the progress bars (total is 0 when the server doesn't say)
async function download(url, dest, hash, onBytes) {
  if (fs.existsSync(dest) && (!hash || await sha1(dest) === hash)) { onBytes && onBytes(1, 1); return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(300000) }); if (!r.ok) throw new Error(`Download failed (${r.status})`);
  const total = +r.headers.get('content-length') || 0; let buf;
  if (onBytes && r.body && r.body.getReader) {
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes(got, total); }
    buf = Buffer.concat(parts);
  } else buf = Buffer.from(await r.arrayBuffer());
  if (hash && sha1buf(buf) !== hash) throw new Error('File hash mismatch - download corrupted');
  await fs.promises.writeFile(dest + '.part', buf); await fs.promises.rename(dest + '.part', dest);
}
const fmtMB = n => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
const bytesInfo = (got, total) => total ? { pct: 100 * got / total, detail: `${fmtMB(got)} / ${fmtMB(total)}` } : { pct: null, detail: fmtMB(got) };

function search({ query, type, loader, mc, sort, offset }) {
  const f = [[`project_type:${type || 'mod'}`]];
  if (loader && type === 'mod') f.push([`categories:${loader}`]);
  if (mc) f.push([`versions:${mc}`]);
  const q = new URLSearchParams({ query: query || '', facets: JSON.stringify(f), limit: '24', offset: String(offset || 0), index: sort || 'relevance' });
  return j(`${API}/search?${q}`);
}
async function project(id) {
  const [p, versions, team] = await Promise.all([j(`${API}/project/${id}`), j(`${API}/project/${id}/version`), j(`${API}/project/${id}/members`).catch(() => [])]);
  return { p, versions: versions.slice(0, 40), author: team[0]?.user?.username || '' };
}
function versionsFor(id, type, inst) {
  const q = new URLSearchParams({ game_versions: JSON.stringify([inst.version]) });
  if (type === 'mod') q.set('loaders', JSON.stringify(inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader]));
  return j(`${API}/project/${id}/version?${q}`);
}

async function install({ gameDir, inst, projectId, versionId, seen = new Set(), progress }) {
  if (seen.has(projectId)) return []; seen.add(projectId);
  const p = await j(`${API}/project/${projectId}`);
  if (inst.locked && p.project_type !== 'resourcepack') throw new Error(`"${inst.name}" is a vanilla installation, so it can only take resource packs. Create a Fabric or Quilt installation for mods and shaders.`);
  if (p.project_type === 'mod' && (!inst.loader || inst.loader === 'vanilla')) throw new Error(`"${inst.name}" has no mod loader. Create a Fabric or Quilt instance first.`);
  const v = versionId ? await j(`${API}/version/${versionId}`) : (await versionsFor(projectId, p.project_type, inst))[0];
  if (!v) throw new Error(`No version of ${p.title} for Minecraft ${inst.version}${p.project_type === 'mod' ? ' (' + inst.loader + ')' : ''}`);
  const f = v.files.find(x => x.primary) || v.files[0];
  const file = path.basename(f.filename);
  progress && progress({ label: `Downloading ${p.title}`, pct: 0, detail: seen.size > 1 ? `dependency ${seen.size - 1}` : '' });
  await download(f.url, path.join(gameDir, DIRS[p.project_type] || 'mods', file), f.hashes.sha1, (g, t) => progress && progress({ label: `Downloading ${p.title}`, ...bytesInfo(g, t), detail: (seen.size > 1 ? `dependency · ` : '') + bytesInfo(g, t).detail }));
  const meta = readMeta(gameDir); dropOld(gameDir, meta, projectId, 'modrinth', file);
  meta[file] = { projectId, title: p.title, icon: p.icon_url, version: v.version_number, type: p.project_type }; writeMeta(gameDir, meta);
  const done = [p.title];
  for (const d of v.dependencies || []) if (d.dependency_type === 'required' && d.project_id) done.push(...await install({ gameDir, inst, projectId: d.project_id, versionId: d.version_id, seen, progress }));
  return done;
}

async function installPack({ root, projectId, versionId, name, progress }) {
  const p = await j(`${API}/project/${projectId}`);
  const v = versionId ? await j(`${API}/version/${versionId}`) : (await j(`${API}/project/${projectId}/version`))[0];
  if (!v) throw new Error('This modpack has no versions');
  const f = v.files.find(x => x.primary) || v.files[0];
  const mr = path.join(root, 'tmp', 'pack.zip');   // .mrpack is a zip; the .zip name lets every extractor accept it
  progress && progress({ label: `Downloading ${p.title}`, pct: 0 });
  await download(f.url, mr, f.hashes.sha1, (g, t) => progress && progress({ label: `Downloading ${p.title}`, ...bytesInfo(g, t), pct: t ? 20 * g / t : null }));
  return unpackFile({ root, mr, name, icon: p.icon_url, progress });
}

// Installs a .mrpack that is already on disk (downloaded above, or picked by the user via Import modpack)
async function unpackFile({ root, mr, name, icon, progress }) {
  progress && progress({ label: 'Reading modpack', pct: 20 });
  const tmp = path.join(root, 'tmp', 'pack'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  await require('./launch').unzip(mr, tmp);
  const idx = JSON.parse(fs.readFileSync(path.join(tmp, 'modrinth.index.json'), 'utf8')), dep = idx.dependencies || {};
  const loader = dep['fabric-loader'] ? 'fabric' : dep['quilt-loader'] ? 'quilt' : null;
  if (!loader) throw new Error('Only Fabric and Quilt modpacks are supported so far (Forge/NeoForge coming).');
  const safe = name.replace(/[^\w.-]+/g, '_'), gameDir = path.join(root, 'instances', safe);
  const files = idx.files.filter(x => x.env?.client !== 'unsupported');
  let n = 0;
  await pool(files, 8, async x => {
    const dest = path.resolve(gameDir, x.path); if (!dest.startsWith(path.resolve(gameDir))) return;
    await download(x.downloads[0], dest, x.hashes.sha1); n++;
    progress && progress({ label: 'Downloading modpack files', pct: 20 + 75 * n / Math.max(1, files.length), detail: `${n}/${files.length} files` });
  });
  progress && progress({ label: 'Finishing up', pct: 97 });
  for (const o of ['overrides', 'client-overrides']) if (fs.existsSync(path.join(tmp, o))) fs.cpSync(path.join(tmp, o), gameDir, { recursive: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { name, version: dep.minecraft, loader, icon, played: 0, files: n };
}

function list(gameDir) {
  const meta = readMeta(gameDir), out = []; let dirty = false;
  for (const [type, dir] of Object.entries(DIRS)) {
    const d = path.join(gameDir, dir); if (!fs.existsSync(d)) continue;
    for (const file of fs.readdirSync(d)) {
      if (!/\.(jar|zip|disabled)$/.test(file)) continue;
      const key = file.replace(/\.disabled$/, ''), full = path.join(d, file);
      let size = 0; try { size = fs.statSync(full).size; } catch {}
      let m = meta[key] || {};
      // dropped into the folder by hand (or added before this existed): read the name / version / icon from the file itself, once
      const needs = !m.projectId && (!meta[key] || (m.local ? m.sz !== size : (!m.icon && !m.noMatch && m.sz === undefined && m.title === key.replace(/\.(jar|zip)$/i, ''))));
      if (needs) { const lm = localMeta(gameDir, full, key, type); m = meta[key] = { ...m, ...lm, ...(m.noMatch ? { noMatch: true } : {}) }; dirty = true; }
      out.push({ type, dir, file, enabled: !file.endsWith('.disabled'), title: m.title || key.replace(/\.(jar|zip)$/i, ''), icon: m.icon || null, version: m.version || '', size });
    }
  }
  if (dirty) try { writeMeta(gameDir, meta); } catch {}
  return out;
}
function target(gameDir, dir, file) {
  if (!Object.values(DIRS).includes(dir) || file !== path.basename(file)) throw new Error('Bad path');
  return path.join(gameDir, dir, file);
}
function toggle(gameDir, dir, file) { const p = target(gameDir, dir, file); fs.renameSync(p, file.endsWith('.disabled') ? p.slice(0, -9) : p + '.disabled'); }
function remove(gameDir, dir, file) {
  fs.rmSync(target(gameDir, dir, file)); const m = readMeta(gameDir), key = file.replace(/\.disabled$/, ''), old = m[key]; delete m[key]; writeMeta(gameDir, m);
  // drop the cached icon of a locally added file when nothing else uses it
  try { if (old && old.local && old.icon && !Object.values(m).some(x => x && x.icon === old.icon)) fs.rmSync(require('url').fileURLToPath(old.icon), { force: true }); } catch {}
}

// ---- local files: drag & drop / file picker, bulk actions ----
const zipNames = f => {
  try {
    const fd = fs.openSync(f, 'r'), size = fs.fstatSync(fd).size, tl = Math.min(size, 65557), tail = Buffer.alloc(tl);
    fs.readSync(fd, tail, 0, tl, size - tl);
    let e = tl - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) { fs.closeSync(fd); return []; }
    const cnt = tail.readUInt16LE(e + 10), cs = tail.readUInt32LE(e + 12), co = tail.readUInt32LE(e + 16), cd = Buffer.alloc(cs);
    fs.readSync(fd, cd, 0, cs, co); fs.closeSync(fd);
    const out = []; let o = 0;
    for (let n = 0; n < cnt && o + 46 <= cs && cd.readUInt32LE(o) === 0x02014b50; n++) {
      const l = cd.readUInt16LE(o + 28), x = cd.readUInt16LE(o + 30), c = cd.readUInt16LE(o + 32);
      out.push(cd.toString('utf8', o + 46, o + 46 + l)); o += 46 + l + x + c;
    }
    return out;
  } catch { return []; }
};

// ---- read name / version / icon from inside a mod jar (or pack.png of a resource pack) ----
// Files dragged into the folder or added by hand have no Modrinth entry, so this is what gives them a title and an icon.
const zlib = require('zlib'), { pathToFileURL } = require('url');
function zipIndex(fd, size) {
  const tl = Math.min(size, 65557), tail = Buffer.alloc(tl); fs.readSync(fd, tail, 0, tl, size - tl);
  let e = tl - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return new Map();
  const cnt = tail.readUInt16LE(e + 10), cs = tail.readUInt32LE(e + 12), co = tail.readUInt32LE(e + 16), cd = Buffer.alloc(cs);
  fs.readSync(fd, cd, 0, cs, co);
  const idx = new Map(); let o = 0;
  for (let n = 0; n < cnt && o + 46 <= cs && cd.readUInt32LE(o) === 0x02014b50; n++) {
    const l = cd.readUInt16LE(o + 28), x = cd.readUInt16LE(o + 30), c = cd.readUInt16LE(o + 32);
    idx.set(cd.toString('utf8', o + 46, o + 46 + l), { method: cd.readUInt16LE(o + 10), csize: cd.readUInt32LE(o + 20), usize: cd.readUInt32LE(o + 24), off: cd.readUInt32LE(o + 42) });
    o += 46 + l + x + c;
  }
  return idx;
}
function zipRead(fd, ent, max = 8 * 1024 * 1024) {
  if (!ent || ent.usize > max) return null;
  const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, ent.off);
  if (h.readUInt32LE(0) !== 0x04034b50) return null;
  const data = Buffer.alloc(ent.csize); fs.readSync(fd, data, 0, ent.csize, ent.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28));
  return ent.method === 0 ? data : ent.method === 8 ? zlib.inflateRawSync(data) : null;
}
const parseJson = b => { if (!b) return null; const t = b.toString('utf8').replace(/^\uFEFF/, ''); try { return JSON.parse(t); } catch { try { return JSON.parse(t.replace(/[\u0000-\u001f]+/g, ' ')); } catch { return null; } } };
const clean = v => { v = typeof v === 'string' ? v.trim() : ''; return v && !v.includes('${') ? v : ''; };
const tomlStr = (t, k) => { const m = t.match(new RegExp('^\\s*' + k + '\\s*=\\s*(?:"""([\\s\\S]*?)"""|"([^"\\n]*)"|\'([^\'\\n]*)\')', 'm')); return m ? clean(m[1] ?? m[2] ?? m[3]) : ''; };
function jarInfo(file) {
  let fd; const r = { title: '', version: '', icon: null };
  try {
    fd = fs.openSync(file, 'r'); const idx = zipIndex(fd, fs.fstatSync(fd).size), get = n => idx.has(n) ? zipRead(fd, idx.get(n)) : null;
    let iconPath = '';
    const fab = parseJson(get('fabric.mod.json')), qlt = parseJson(get('quilt.mod.json'));
    if (fab) {
      r.title = clean(fab.name) || clean(fab.id); r.version = clean(fab.version);
      iconPath = typeof fab.icon === 'string' ? fab.icon : fab.icon && typeof fab.icon === 'object' ? fab.icon[Object.keys(fab.icon).map(Number).sort((a, b) => b - a)[0]] : '';
    } else if (qlt && qlt.quilt_loader) {
      const q = qlt.quilt_loader, md = q.metadata || {};
      r.title = clean(md.name) || clean(q.id); r.version = clean(q.version);
      iconPath = typeof md.icon === 'string' ? md.icon : md.icon && typeof md.icon === 'object' ? md.icon[Object.keys(md.icon).map(Number).sort((a, b) => b - a)[0]] : '';
    } else {
      const toml = get('META-INF/mods.toml') || get('META-INF/neoforge.mods.toml');
      if (toml) { const t = toml.toString('utf8'); r.title = tomlStr(t, 'displayName') || tomlStr(t, 'modId'); r.version = tomlStr(t, 'version'); iconPath = tomlStr(t, 'logoFile'); }
      else {
        const mi = parseJson(get('mcmod.info')), e = Array.isArray(mi) ? mi[0] : mi && Array.isArray(mi.modList) ? mi.modList[0] : null;
        if (e) { r.title = clean(e.name) || clean(e.modid); r.version = clean(e.version); iconPath = e.logoFile || ''; }
        else if (idx.has('pack.mcmeta') || idx.has('pack.png')) iconPath = 'pack.png';   // resource pack
      }
    }
    iconPath = String(iconPath || '').replace(/^\/+/, '');
    const png = (iconPath && get(iconPath)) || (!fab && !qlt ? get('pack.png') : null);
    if (png && png.length > 8 && png.readUInt32BE(0) === 0x89504e47) r.icon = png;
  } catch { /* unreadable jar: fall back to the file name */ }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
  return r;
}
// meta entry for a local file: title + version + icon (the icon is cached as a PNG inside the instance folder)
function localMeta(gameDir, full, base, type) {
  const info = jarInfo(full), out = { title: info.title || base.replace(/\.(jar|zip)$/i, ''), type, local: true, sz: (() => { try { return fs.statSync(full).size; } catch { return 0; } })() };
  if (info.version) out.version = info.version;
  if (info.icon) {
    try {
      const dir = path.join(gameDir, '.lostsky-icons'); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, crypto.createHash('sha1').update(info.icon).digest('hex') + '.png'); fs.writeFileSync(f, info.icon); out.icon = pathToFileURL(f).href;
    } catch {}
  }
  return out;
}
const kindOf = (f, hint) => {
  if (/\.jar$/i.test(f)) return 'mod';
  const n = zipNames(f);
  if (n.some(x => /^([^/]+\/)?shaders\//i.test(x))) return 'shader';
  if (n.some(x => /^(fabric|quilt)\.mod\.json$/.test(x))) return 'mod';
  if (n.some(x => x === 'pack.mcmeta' || /^assets\//.test(x))) return 'resourcepack';
  return hint && DIRS[hint] ? hint : 'resourcepack';
};
function addFiles(gameDir, paths, hint, onlyPacks) {
  const added = [], skipped = [], meta = readMeta(gameDir);
  for (const src of paths || []) {
    const nm = path.basename(String(src));
    try {
      if (!fs.statSync(src).isFile()) { skipped.push(nm + ' (folder)'); continue; }
      if (/\.mrpack$/i.test(src)) { skipped.push(nm + ' (install modpacks from Discover)'); continue; }
      if (!/\.(jar|zip)$/i.test(src)) { skipped.push(nm + ' (not .jar/.zip)'); continue; }
      const type = kindOf(src, hint);
      if (onlyPacks && type !== 'resourcepack') { skipped.push(nm + ' (only resource packs can be added here)'); continue; }
      const dir = path.join(gameDir, DIRS[type]); fs.mkdirSync(dir, { recursive: true });
      const ext = path.extname(src), base = path.basename(src, ext); let name = base + ext, k = 1;
      while (fs.existsSync(path.join(dir, name)) || fs.existsSync(path.join(dir, name + '.disabled'))) name = `${base} (${k++})${ext}`;
      fs.copyFileSync(src, path.join(dir, name)); meta[name] = localMeta(gameDir, path.join(dir, name), name, type); added.push({ name, type });
    } catch (e) { skipped.push(nm + ' (' + e.message + ')'); }
  }
  writeMeta(gameDir, meta); return { ok: true, added, skipped };
}
function bulk(gameDir, action, items) {
  let n = 0;
  for (const { dir, file } of items || []) {
    const p = target(gameDir, dir, file), off = file.endsWith('.disabled');
    if (action === 'remove') { remove(gameDir, dir, file); n++; }
    else if (action === 'enable' && off) { fs.renameSync(p, p.slice(0, -9)); n++; }
    else if (action === 'disable' && !off) { fs.renameSync(p, p + '.disabled'); n++; }
  }
  return { ok: true, n };
}


// ---- what is installed / which versions fit / uninstall ----
// every mod, resource pack and shader file of an installation, joined with what we know about it (lostsky-content.json)
function scan(gameDir, meta = readMeta(gameDir)) {
  const out = [];
  for (const [type, dir] of Object.entries(DIRS)) {
    const d = path.join(gameDir, dir); if (!fs.existsSync(d)) continue;
    for (const file of fs.readdirSync(d)) {
      if (!/\.(jar|zip)(\.disabled)?$/.test(file)) continue;
      const base = file.replace(/\.disabled$/, ''); out.push({ type, dir, file, base, full: path.join(d, file), m: meta[base] || {} });
    }
  }
  return out;
}
// switching version = new file name; the old file of the same project has to go or the game loads both
function dropOld(gameDir, meta, projectId, source, keep) {
  for (const o of scan(gameDir, meta)) if (String(o.m.projectId) === String(projectId) && (o.m.source || 'modrinth') === source && o.base !== keep) { fs.rmSync(o.full, { force: true }); delete meta[o.base]; }
}
// projectId -> { file, dir, version, title } for everything from Modrinth in this installation. Files that were added by hand are
// recognised by their SHA-1 once and remembered, so "Uninstall" also shows up for mods you dropped in yourself.
async function installed(gameDir) {
  const meta = readMeta(gameDir), files = scan(gameDir, meta), out = {}, unknown = [];
  for (const f of files) {
    if (f.m.projectId && (f.m.source || 'modrinth') === 'modrinth') out[f.m.projectId] = { file: f.file, dir: f.dir, version: f.m.version, title: f.m.title };
    else if (!f.m.projectId && !f.m.noMatch) unknown.push(f);
  }
  if (unknown.length) {
    try {
      await pool(unknown, 6, async f => { f.hash = await sha1(f.full); });
      const cur = await postJ(`${API}/version_files`, { hashes: unknown.map(f => f.hash), algorithm: 'sha1' });
      const ids = [...new Set(unknown.map(f => cur[f.hash]?.project_id).filter(Boolean))];
      const ps = ids.length ? await j(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`) : [], by = Object.fromEntries(ps.map(p => [p.id, p]));
      for (const f of unknown) {
        const v = cur[f.hash], p = v && by[v.project_id];
        if (!p) { meta[f.base] = { ...f.m, noMatch: true }; continue; }
        meta[f.base] = { ...f.m, projectId: p.id, title: p.title, icon: p.icon_url, version: v.version_number, type: f.type };
        out[p.id] = { file: f.file, dir: f.dir, version: v.version_number, title: p.title };
      }
      writeMeta(gameDir, meta);
    } catch { /* offline: just don't flag them this time */ }
  }
  return out;
}
async function uninstall(gameDir, projectId) {
  const e = (await installed(gameDir))[projectId]; if (!e) throw new Error('That is not installed in this installation');
  remove(gameDir, e.dir, e.file); return { ok: true, title: e.title };
}
// every version of a project, each flagged for the installation: compatible (Minecraft version + loader) and recommended
// (= newest compatible release; if there is no release, the newest compatible beta/alpha). For modpacks there is no installation: "recommended" = newest release.
async function versionList({ projectId, type, inst }) {
  const all = await j(`${API}/project/${projectId}/version`);
  const loaders = type === 'mod' && inst && inst.loader && inst.loader !== 'vanilla' ? (inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader]) : null;
  const list = all.map(v => ({ id: v.id, name: v.name || v.version_number, version_number: v.version_number, version_type: v.version_type, game_versions: v.game_versions || [], loaders: v.loaders || [],
    date: v.date_published, downloads: v.downloads, compatible: !!inst && (v.game_versions || []).includes(inst.version) && (!loaders || (v.loaders || []).some(l => loaders.includes(l))) }));
  const rec = inst ? (list.find(v => v.compatible && v.version_type === 'release') || list.find(v => v.compatible)) : (list.find(v => v.version_type === 'release') || list[0]);
  if (rec) rec.recommended = true;
  return list.slice(0, 80);
}

// ---- update checker (matches installed files to Modrinth by SHA-1, also identifies files you added by hand) ----
const postJ = async (u, body) => { const r = await fetch(u, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`Modrinth ${r.status}`); return r.json(); };
async function check(gameDir, inst) {
  const meta = readMeta(gameDir), files = [];
  for (const [type, dir] of Object.entries(DIRS)) {
    const d = path.join(gameDir, dir); if (!fs.existsSync(d)) continue;
    for (const file of fs.readdirSync(d)) if (/\.(jar|zip)(\.disabled)?$/.test(file)) files.push({ type, dir, file, full: path.join(d, file) });
  }
  if (!files.length) return { ok: true, checked: 0, updates: [], identified: 0 };
  await pool(files, 6, async f => { f.hash = await sha1(f.full); });   // async + limited: hashing every jar no longer freezes the launcher
  const loaders = inst.loader === 'quilt' ? ['quilt', 'fabric'] : inst.loader && inst.loader !== 'vanilla' ? [inst.loader] : [];
  const latest = {}, mods = files.filter(f => f.type === 'mod').map(f => f.hash), other = files.filter(f => f.type !== 'mod').map(f => f.hash);
  if (mods.length) Object.assign(latest, await postJ(`${API}/version_files/update`, { hashes: mods, algorithm: 'sha1', game_versions: [inst.version], ...(loaders.length ? { loaders } : {}) }).catch(() => ({})));
  if (other.length) Object.assign(latest, await postJ(`${API}/version_files/update`, { hashes: other, algorithm: 'sha1', game_versions: [inst.version] }).catch(() => ({})));
  const cur = await postJ(`${API}/version_files`, { hashes: files.map(f => f.hash), algorithm: 'sha1' }).catch(() => ({}));
  // identify files we know nothing about (title / icon / version)
  const base = f => f.file.replace(/\.disabled$/, ''); let identified = 0;
  const unknown = files.filter(f => cur[f.hash] && !meta[base(f)]?.projectId), ids = [...new Set(unknown.map(f => cur[f.hash].project_id))];
  if (ids.length) {
    const ps = await j(`${API}/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`).catch(() => []), by = Object.fromEntries(ps.map(p => [p.id, p]));
    for (const f of unknown) { const v = cur[f.hash], p = by[v.project_id]; if (!p) continue;
      meta[base(f)] = { projectId: p.id, title: p.title, icon: p.icon_url, version: v.version_number, type: f.type }; identified++; }
    if (identified) writeMeta(gameDir, meta);
  }
  const updates = [];
  for (const f of files) {
    const v = latest[f.hash]; if (!v) continue;
    const vf = v.files.find(x => x.primary) || v.files[0]; if (!vf || vf.hashes.sha1 === f.hash) continue;
    const m = meta[base(f)] || {};
    updates.push({ dir: f.dir, file: f.file, type: f.type, title: m.title || base(f).replace(/\.(jar|zip)$/, ''), from: cur[f.hash]?.version_number || m.version || '?', to: v.version_number,
      projectId: v.project_id, url: vf.url, newFile: vf.filename, sha1: vf.hashes.sha1 });
  }
  return { ok: true, checked: files.length, updates, identified };
}
async function applyUpdates(gameDir, items, progress) {
  const meta = readMeta(gameDir), errors = []; let n = 0, k = 0; const tot = (items || []).length;
  for (const u of items || []) {
    const step = (g, t) => progress && progress({ label: `Updating ${u.title}`, pct: 100 * (k + (t ? g / t : 0)) / tot, detail: `${k + 1}/${tot}` + (t ? ` · ${fmtMB(g)} / ${fmtMB(t)}` : '') });
    step(0, 0);
    try {
      if (!/^https:\/\/cdn\.modrinth\.com\//.test(u.url)) throw new Error('Untrusted download URL');
      target(gameDir, u.dir, u.file);
      const dir = path.join(gameDir, u.dir), off = u.file.endsWith('.disabled'), oldBase = u.file.replace(/\.disabled$/, ''), newName = path.basename(u.newFile);
      await download(u.url, path.join(dir, newName), u.sha1, step);
      if (newName !== oldBase || off) fs.rmSync(path.join(dir, u.file), { force: true });
      if (off) fs.renameSync(path.join(dir, newName), path.join(dir, newName + '.disabled'));
      const old = meta[oldBase] || {}; delete meta[oldBase];
      meta[newName] = { ...old, projectId: u.projectId, title: old.title || u.title, version: u.to, type: u.type }; n++;
    } catch (e) { errors.push(`${u.title}: ${e.message}`); }
    k++;
  }
  writeMeta(gameDir, meta); return { ok: true, n, errors };
}

module.exports = { check, applyUpdates, search, project, install, installPack, unpackFile, list, toggle, remove, addFiles, bulk, installed, uninstall, versionList, scan, dropOld, readMeta, writeMeta, download };
