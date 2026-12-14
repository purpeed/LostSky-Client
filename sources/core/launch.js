// Downloads everything and starts the game (vanilla, Fabric, Quilt).
// Everything here runs in Electron's main process, so NOTHING may block: all file work is async, files are
// verified by size (Mojang gives sizes) instead of re-hashing, and version info is cached on disk.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const fsp = fs.promises;
const UA = 'LostSkyClient/2.1';
const OS = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const sig = (ms, signal) => signal ? AbortSignal.any([AbortSignal.timeout(ms), signal]) : AbortSignal.timeout(ms);
const J = async (u, ms = 20000, signal) => {
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: sig(ms, signal) });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${u}`);
  return r.json();
};
// JSON kept on disk: reused while fresh, and an old copy is the fallback when offline
async function cached(file, maxAge, produce) {
  let old = null, age = Infinity;
  try { age = Date.now() - (await fsp.stat(file)).mtimeMs; old = JSON.parse(await fsp.readFile(file, 'utf8')); } catch {}
  if (old && age < maxAge) return old;
  try {
    const j = await produce();
    await fsp.mkdir(path.dirname(file), { recursive: true }); await fsp.writeFile(file, JSON.stringify(j));
    return j;
  } catch (e) { if (old) return old; throw e; }
}

const sha1File = f => new Promise((res, rej) => {
  const h = crypto.createHash('sha1');
  fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
});
// Is the file already there and good? Size is checked first (instant); the hash only when no size is known.
async function okFile(dest, { sha1, size } = {}) {
  let st; try { st = await fsp.stat(dest); } catch { return false; }
  if (size != null) return st.size === size;
  if (!sha1) return st.size > 0;
  return (await sha1File(dest)) === sha1;
}
// Streams the body so callers can show a progress bar: o.onBytes(delta) is called per chunk (a negative delta undoes a failed attempt),
// o.onTotal(n) once when the server tells the size.
async function dl(url, dest, o = {}) {
  if (!o.checked && await okFile(dest, o)) return;
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  for (let t = 1; ; t++) {
    o.signal?.throwIfAborted();
    let counted = 0;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: sig(o.timeout || 90000, o.signal) });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
      const len = +r.headers.get('content-length') || 0; if (len && o.onTotal) o.onTotal(len);
      let buf;
      if (o.onBytes && r.body && r.body.getReader) {
        const rd = r.body.getReader(), parts = [];
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); counted += value.length; o.onBytes(value.length); }
        buf = Buffer.concat(parts);
      } else buf = Buffer.from(await r.arrayBuffer());
      if (o.sha1 && crypto.createHash('sha1').update(buf).digest('hex') !== o.sha1) throw new Error('Corrupted download: ' + url);
      const tmp = dest + '.part'; await fsp.writeFile(tmp, buf); await fsp.rename(tmp, dest);   // never leave half-written files
      return;
    } catch (e) { if (counted && o.onBytes) o.onBytes(-counted); if (o.signal?.aborted || t >= 3) throw e; await sleep(400 * t); }
  }
}
async function pool(items, n, fn, signal) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { signal?.throwIfAborted(); await fn(items[i++]); } })); }

function allowed(rules) {
  if (!rules) return true;
  let ok = false;
  for (const r of rules) {
    const m = (!r.os || ((!r.os.name || r.os.name === OS) && r.os.arch !== 'x86')) && !r.features;
    if (m) ok = r.action === 'allow';
  }
  return ok;
}
const mavenPath = n => { const [g, a, v, c] = n.split('@')[0].split(':'); return `${g.replace(/\./g, '/')}/${a}/${v}/${a}-${v}${c ? '-' + c : ''}.jar`; };

const LOADER_META = { fabric: 'https://meta.fabricmc.net/v2/versions/loader', quilt: 'https://meta.quiltmc.org/v3/versions/loader' };
async function loaderVersions(loader, mc) {   // newest first; stable builds before betas
  const base = LOADER_META[loader]; if (!base) return { ok: true, versions: [] };
  const list = await J(`${base}/${encodeURIComponent(mc)}`);
  const v = list.map(x => ({ id: x.loader.version, stable: x.loader.stable !== false }));
  return { ok: true, versions: [...v.filter(x => x.stable), ...v.filter(x => !x.stable)] };
}
async function loaderProfile(loader, mc, root, want) {
  const base = LOADER_META[loader]; if (!base) throw new Error(`${loader} is not supported yet`);
  return cached(path.join(root, 'cache', `${loader}-${mc}-${want || 'latest'}.json`), want ? Infinity : 6 * 3600e3, async () => {
    let ver = want;
    if (!ver) { const list = await J(`${base}/${mc}`); if (!list.length) throw new Error(`${loader} has no build for Minecraft ${mc}`); ver = (list.find(x => x.loader.stable !== false) || list[0]).loader.version; }
    return J(`${base}/${mc}/${ver}/profile/json`);
  });
}
function merge(base, p) {
  const a = x => x.arguments || {};
  return { ...base, mainClass: p.mainClass, libraries: [...p.libraries, ...base.libraries],
    arguments: { game: [...(a(base).game || []), ...(a(p).game || [])], jvm: [...(a(base).jvm || []), ...(a(p).jvm || [])] } };
}

// Extract a .zip WITHOUT blocking (Windows: System32 tar.exe, falling back to PowerShell; never the wrong 'tar' from PATH)
const run = (c, a, signal) => new Promise((res, rej) => execFile(c, a, { windowsHide: true, maxBuffer: 1 << 24, signal }, (e, so, se) => e ? rej(Object.assign(e, { stderr: se })) : res()));
async function unzip(zip, dest, signal) {
  await fsp.mkdir(dest, { recursive: true });
  const q = s => s.replace(/'/g, "''");
  const tries = process.platform === 'win32'
    ? [[path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', dest]],
       ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${q(zip)}' -DestinationPath '${q(dest)}' -Force`]]]
    : [['unzip', ['-oq', zip, '-d', dest]], ['tar', ['-xf', zip, '-C', dest]]];
  let err;
  for (const [c, a] of tries) { signal?.throwIfAborted(); try { await run(c, a, signal); return; } catch (e) { if (signal?.aborted) throw e; err = e; } }
  throw new Error(`Could not extract ${path.basename(zip)}: ${(err && err.stderr && String(err.stderr).trim()) || (err && err.message)}`);
}

async function javaFor(root, major, emit, custom, signal, onBytes) {
  if (custom) { if (!fs.existsSync(custom)) throw new Error('Custom Java path not found: ' + custom); return custom; }
  if (process.platform !== 'win32') return 'java';
  const dir = path.join(root, 'java', String(major));
  const find = () => { if (!fs.existsSync(dir)) return null; for (const d of fs.readdirSync(dir)) { const p = path.join(dir, d, 'bin', 'java.exe'); if (fs.existsSync(p)) return p; } return null; };
  let j = find(); if (j) return j;
  emit(`Downloading Java ${major} (one time)...`);
  const zip = path.join(root, 'java', `${major}.zip`);
  await fsp.rm(zip, { force: true }); await fsp.rm(dir, { recursive: true, force: true });   // clear leftovers from a failed attempt
  await fsp.mkdir(dir, { recursive: true });
  try {
    let got = 0, tot = 0;
    await dl(`https://api.adoptium.net/v3/binary/latest/${major}/ga/windows/x64/jre/hotspot/normal/eclipse`, zip, { signal, timeout: 300000, onTotal: n => { tot = n; }, onBytes: d => { got += d; onBytes && onBytes(got, tot, 'download'); } });
    onBytes && onBytes(1, 1, 'install');
    emit(`Installing Java ${major}...`); await unzip(zip, dir, signal);
    j = find(); if (!j) throw new Error('Java install failed (java.exe not found after extracting)');
    return j;
  } catch (e) { await fsp.rm(dir, { recursive: true, force: true }); throw e; }
  finally { await fsp.rm(zip, { force: true }); }
}

const flat = list => list.flatMap(x => typeof x === 'string' ? [x] : allowed(x.rules) ? [].concat(x.value) : []);
const fill = (s, v) => s.replace(/\$\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

async function launch({ root, inst, account, ram, emit, onExit, javaPath, jvmArgs, signal, progress }) {
  const chk = () => signal?.throwIfAborted();
  const P = (label, pct, detail) => { try { progress && progress({ label, pct: pct == null ? null : Math.max(0, Math.min(99, Math.round(pct))), detail }); } catch {} };
  const mb = n => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
  P('Fetching version info', 2);
  const mc = inst.version, safe = inst.name.replace(/[^\w.-]+/g, '_');
  emit('Fetching version info...');
  const mf = path.join(root, 'cache', 'version_manifest_v2.json');
  let man = await cached(mf, 30 * 60e3, () => J(MANIFEST, 20000, signal)), entry = man.versions.find(v => v.id === mc);
  if (!entry) { man = await cached(mf, 0, () => J(MANIFEST, 20000, signal)); entry = man.versions.find(v => v.id === mc); }   // brand-new release? refresh once
  if (!entry) throw new Error('Unknown Minecraft version ' + mc);
  const vj = await cached(path.join(root, 'versions', mc, mc + '.json'), Infinity, () => J(entry.url, 20000, signal));
  const ver = inst.loader && inst.loader !== 'vanilla' ? merge(vj, await loaderProfile(inst.loader, mc, root, inst.loaderVersion)) : vj;

  const libRoot = path.join(root, 'libraries'), natDir = path.join(root, 'natives', safe), gameDir = inst.dir || path.join(root, 'instances', safe);
  await fsp.mkdir(natDir, { recursive: true }); await fsp.mkdir(gameDir, { recursive: true });

  let javaWait = false, javaNote = null;   // Java downloads in parallel with the game files; its bar only shows once everything else is done
  const javaP = javaFor(root, vj.javaVersion?.majorVersion || 8, emit, javaPath, signal, (got, tot, stage) => {
    const major = vj.javaVersion?.majorVersion || 8;
    javaNote = stage === 'install' ? ['Installing Java ' + major, 94, ''] : ['Downloading Java ' + major, tot ? 85 + 9 * got / tot : null, tot ? `${mb(got)} / ${mb(tot)}` : mb(got)];
    if (javaWait) P(...javaNote);
  }); javaP.catch(() => {});   // runs in parallel with the downloads below (matters on the first launch)
  const jobs = [], cp = [], seen = new Set(), natives = [];
  for (const lib of ver.libraries) {
    if (!allowed(lib.rules)) continue;
    const key = lib.name.split(':').slice(0, 2).join(':') + (lib.name.split(':')[3] || '');
    const cls = lib.natives && lib.natives[OS] ? lib.natives[OS].replace('${arch}', '64') : null;
    if (cls) { const a = lib.downloads?.classifiers?.[cls]; if (a) { const d = path.join(libRoot, a.path); jobs.push({ url: a.url, dest: d, sha1: a.sha1, size: a.size }); natives.push(d); } continue; }
    if (seen.has(key)) continue; seen.add(key);
    const art = lib.downloads?.artifact;
    const rel = art?.path || mavenPath(lib.name), dest = path.join(libRoot, rel);
    jobs.push({ url: art?.url || (lib.url || 'https://libraries.minecraft.net/') + rel, dest, sha1: art?.sha1, size: art?.size });
    cp.push(dest);
  }
  const jar = path.join(root, 'versions', mc, mc + '.jar');
  jobs.push({ url: vj.downloads.client.url, dest: jar, sha1: vj.downloads.client.sha1, size: vj.downloads.client.size });
  cp.push(jar);

  // 1) quick "what is missing?" pass (stat only)  2) download just those
  chk(); const missing = []; await pool(jobs, 32, async j => { if (!(await okFile(j.dest, j))) missing.push(j); }, signal);
  if (missing.length) {
    let doneN = 0, got = 0; const total = missing.reduce((a, j) => a + (j.size || 150000), 0);
    P('Downloading libraries', 5, `0/${missing.length} files`);
    await pool(missing, 6, async j => {
      await dl(j.url, j.dest, { ...j, checked: true, signal, onBytes: d => { got += d; P('Downloading libraries', 5 + 35 * Math.min(1, got / total), `${doneN}/${missing.length} files · ${mb(Math.max(0, got))} / ${mb(total)}`); } });
      doneN++; if (doneN % 20 === 0 || doneN === missing.length) emit(`Libraries ${doneN}/${missing.length}`);
    }, signal);
  } else P('Checking libraries', 40);

  // natives: extract only when the set of native jars changed (not on every launch)
  if (natives.length) {
    const key = natives.map(n => path.basename(n)).join('|'), mark = path.join(natDir, '.natives');
    let have = ''; try { have = await fsp.readFile(mark, 'utf8'); } catch {}
    if (have !== key) {
      emit('Extracting natives...'); P('Extracting natives', 42);
      await fsp.rm(natDir, { recursive: true, force: true }); await fsp.mkdir(natDir, { recursive: true });
      for (const n of natives) await unzip(n, natDir, signal);
      await fsp.writeFile(mark, key);
    }
  }

  const idx = ver.assetIndex, idxFile = path.join(root, 'assets', 'indexes', idx.id + '.json');
  chk(); await dl(idx.url, idxFile, { sha1: idx.sha1, size: idx.size, signal });
  const objs = Object.values(JSON.parse(await fsp.readFile(idxFile, 'utf8')).objects)
    .map(o => ({ ...o, dest: path.join(root, 'assets', 'objects', o.hash.slice(0, 2), o.hash) }));
  const okMark = path.join(root, 'assets', 'indexes', idx.id + '.ok'), good = o => okFile(o.dest, { sha1: o.hash, size: o.size });
  let verified = false;
  try { verified = (await fsp.readFile(okMark, 'utf8')) === String(objs.length); } catch {}
  if (verified) {   // checked in full before: just spot-check a few files instead of statting thousands on every launch
    const probe = Array.from({ length: Math.min(24, objs.length) }, () => objs[Math.floor(Math.random() * objs.length)]);
    verified = (await Promise.all(probe.map(good))).every(Boolean);
  }
  const lost = []; if (!verified) await pool(objs, 32, async o => { if (!(await good(o))) lost.push(o); }, signal);
  if (lost.length) {
    let a = 0, got = 0; emit(`Downloading ${lost.length} game assets...`);
    const total = lost.reduce((n, o) => n + (o.size || 5000), 0);
    P('Downloading assets', 45, `0/${lost.length} files`);
    await pool(lost, 8, async o => {
      await dl(`https://resources.download.minecraft.net/${o.hash.slice(0, 2)}/${o.hash}`, o.dest, { sha1: o.hash, size: o.size, checked: true, signal, onBytes: d => { got += d; P('Downloading assets', 45 + 40 * Math.min(1, got / total), `${a}/${lost.length} files · ${mb(Math.max(0, got))} / ${mb(total)}`); } });
      if (++a % 200 === 0 || a === lost.length) emit(`Assets ${a}/${lost.length}`);
    }, signal);
  } else P('Checking assets', 85);

  if (!verified) fsp.writeFile(okMark, String(objs.length)).catch(() => {});   // everything is in place now (any missing file was downloaded above)
  javaWait = true; if (javaNote) P(...javaNote); else P('Preparing Java', 90);
  const java = await javaP; chk(); P('Starting Minecraft', 96);
  const vars = { auth_player_name: account.name, version_name: mc, game_directory: gameDir, assets_root: path.join(root, 'assets'),
    game_assets: path.join(root, 'assets'), assets_index_name: idx.id, auth_uuid: account.uuid, auth_access_token: account.token,
    auth_session: account.token, user_type: account.type === 'offline' ? 'legacy' : 'msa', version_type: vj.type, natives_directory: natDir, launcher_name: 'LostSky',
    launcher_version: '2.1', classpath: cp.join(path.delimiter), classpath_separator: path.delimiter, library_directory: libRoot,
    user_properties: '{}', clientid: '', auth_xuid: '' };
  let jvm, game;
  if (ver.arguments) { jvm = flat(ver.arguments.jvm || []); game = flat(ver.arguments.game || []); }
  else { jvm = ['-Djava.library.path=${natives_directory}', '-cp', '${classpath}']; game = ver.minecraftArguments.split(' '); }
  const extra = String(jvmArgs || '').match(/(?:[^\s"]+|"[^"]*")+/g)?.map(x => x.replace(/^"|"$/g, '')) || [];
  // G1 tuned for Minecraft (the flags Mojang's launcher uses); skipped when the user already chose a garbage collector or sets the same options
  const gc = extra.some(x => /^-XX:[+-](Use\w*GC|UnlockExperimentalVMOptions)/.test(x) || /^-XX:(G1|MaxGCPauseMillis)/.test(x)) ? [] :
    ['-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:G1NewSizePercent=20', '-XX:G1ReservePercent=20', '-XX:MaxGCPauseMillis=50', '-XX:G1HeapRegionSize=32M'];
  const mem = Math.max(512, ram || 2048), xms = extra.some(x => /^-Xm[sx]/.test(x)) ? [] : [`-Xms${Math.min(mem, 512)}M`];   // start with a usable heap instead of growing it while loading
  const args = [`-Xmx${mem}M`, ...xms, ...gc, ...extra, ...jvm, ver.mainClass, ...game].map(s => fill(s, vars));

  emit(`Starting Minecraft ${mc}${inst.loader && inst.loader !== 'vanilla' ? ' + ' + inst.loader : ''}...`);
  P('Starting Minecraft', 97);
  const child = spawn(java, args, { cwd: gameDir, windowsHide: true });
  if (signal) { const kill = () => { try { child.kill(); } catch {} }; signal.addEventListener('abort', kill, { once: true }); child.once('exit', () => signal.removeEventListener('abort', kill)); }
  child.stdout.on('data', d => emit(String(d).trimEnd()));
  child.stderr.on('data', d => emit(String(d).trimEnd()));
  let closed = false;
  const fin = c => { if (closed) return; closed = true; onExit && onExit(c); };
  child.on('error', e => { emit('Could not start Java: ' + e.message); fin(-1); });   // otherwise the launcher would stay "starting" forever
  child.on('exit', c => { emit(`Game closed (exit code ${c}).`); fin(c); });
  return child;
}

module.exports = { launch, loaderVersions, allowed, merge, mavenPath, fill, unzip, okFile, dl, pool };
