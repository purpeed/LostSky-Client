const { app, BrowserWindow, ipcMain, shell, dialog, Tray, Menu, nativeImage } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path'), fs = require('fs'), os = require('os');
const auth = require('./core/auth'), { launch } = require('./core/launch'), mr = require('./core/modrinth'), cf = require('./core/curseforge'), skins = require('./core/skins'), rpc = require('./core/discord'), updater = require('./core/updater');

// Only one LostSky Client at a time: a second start just brings the running one to the front (also out of the tray) and exits.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.exit(0);
app.on('second-instance', () => { try { showFromTray(); } catch {} });

const file = n => path.join(app.getPath('userData'), n);
const root = () => path.join(app.getPath('userData'), 'game');
const safe = n => n.replace(/[^\w.-]+/g, '_');
const managedDir = n => path.join(root(), 'instances', safe(n));
// an installation can point at its own folder (e.g. the normal .minecraft); otherwise it lives inside the launcher's data folder
const gameDir = n => { let d; try { d = load().instances.find(i => i.name === n)?.dir; } catch {} return d || managedDir(n); };
const mcDefault = () => process.platform === 'win32' ? path.join(process.env.APPDATA || app.getPath('appData'), '.minecraft') : process.platform === 'darwin' ? path.join(app.getPath('appData'), 'minecraft') : path.join(app.getPath('home'), '.minecraft');
const defaults = { accent: null, theme: 'lostsky', fx: true, glow: true, username: 'Player', instances: [], accounts: [], active: null, ram: 2048, discordOn: false, discordId: '', discordImage: '', javaPath: '', jvmArgs: '', onLaunch: 'keep', anim: true, noWinAnim: true, hwAccel: false, tc: null, v: 3 };
const load = () => {
  let s = {}; try { s = JSON.parse(fs.readFileSync(file('settings.json'), 'utf8')); } catch {}
  if (s.v !== 3) { s.accent = null; s.theme = 'lostsky'; s.v = 3; }   // LostSky theme system: reset to the new default once
  return { ...defaults, ...s };
};
const save = s => { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(file('settings.json'), JSON.stringify(s, null, 2)); };
// built-in installations ("Latest Release" / "Latest Snapshot") are locked: they can't be deleted, renamed or switched to another version / loader
const guardLocked = (cur, patch) => {
  if (!patch.instances) return patch;
  let list = patch.instances.filter(Boolean);
  for (const o of cur.instances.filter(i => i.locked)) {
    const k = list.findIndex(x => x.name === o.name);
    if (k < 0) list.unshift(o);
    else list[k] = { ...list[k], name: o.name, loader: o.loader, loaderVersion: null, icon: o.icon ?? null, preset: o.preset, locked: true, auto: o.auto, version: o.auto ? list[k].version : o.version };
  }
  return { ...patch, instances: list };
};
const pub = s => ({ ...s, accounts: s.accounts.map(({ name, uuid, type }) => ({ name, uuid, type })) }); // never send tokens to the UI
const inst = n => load().instances.find(i => i.name === n);
let win, child = null, running = false, stopping = false, cancelled = false, closing = null, abortCtl = null, gameReady = false;
const send = (ch, v) => win && !win.isDestroyed() && win.webContents.send(ch, v);
// Progress bars in the UI: pg({ label, pct, detail }) updates a card (pct null = unknown length), pg.done(ok, message) removes it.
// Updates are throttled so a fast download can't flood the window with messages.
function progress(id, title) {
  let last = 0, ended = false;
  const fn = (p = {}) => { if (ended) return; const now = Date.now(); if (p.pct != null && p.pct < 100 && now - last < 80) return; last = now; send('progress', { id, title, ...p }); };
  fn.done = (ok = true, msg = '') => { if (ended) return; ended = true; send('progress', { id, title, done: true, ok, msg }); };
  return fn;
}
// Game/launcher log lines are batched (at most ~8 IPC messages per second) so a chatty game can't flood the UI
function logger(name) {
  let buf = [], timer = null;
  const flush = () => { clearTimeout(timer); timer = null; while (buf.length) send('log', { name, line: buf.splice(0, 300).join('\n') }); };
  const fn = line => { rpc.line(line); buf.push(String(line)); if (!timer) timer = setTimeout(flush, 120); };
  fn.flush = flush; return fn;
}
const handle = (ch, fn) => ipcMain.handle(ch, async (_, a) => { try { return await fn(a); } catch (e) { return { ok: false, message: e.message }; } });

// GPU compositing is what makes Windows scale the whole window ("zoom") on some machines; software rendering is plenty for this UI. Settings > Hardware Acceleration turns it back on.
try { if (!load().hwAccel) app.disableHardwareAcceleration(); } catch {}

let splashWin = null;
function showSplash() {   // small frameless box (like SKLauncher's) shown while the main window loads
  const tc = load().tc || {}, q = { v: app.getVersion(), ...Object.fromEntries(['bg', 'surface', 'line', 'text', 'hi', 'accent'].filter(k => tc[k]).map(k => [k, tc[k]])) };
  splashWin = new BrowserWindow({ width: 340, height: 400, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, center: true, show: false, skipTaskbar: true, alwaysOnTop: true,
    transparent: true, hasShadow: false, backgroundColor: '#00000000', icon: appIcon(),   // transparent window so the card's rounded corners show
    webPreferences: { preload: path.join(__dirname, 'splash-preload.js'), contextIsolation: true, nodeIntegration: false } });
  splashWin.once('ready-to-show', () => splashWin && !splashWin.isDestroyed() && splashWin.show());
  splashWin.loadFile(path.join(__dirname, 'renderer', 'splash.html'), { query: q });
  splashWin.on('closed', () => { splashWin = null; });
}
function closeSplash() { if (splashWin && !splashWin.isDestroyed()) splashWin.close(); splashWin = null; }
function revealMain() { if (win && !win.isDestroyed() && !win.isVisible()) { win.show(); win.webContents.focus(); } closeSplash(); }
ipcMain.on('splash:status', (_, t) => { if (splashWin && !splashWin.isDestroyed()) splashWin.webContents.send('splash:status', String(t)); });
ipcMain.on('splash:done', revealMain);

// The window / taskbar icon is set from the files shipped inside the app, so it does not depend on the icon stored in the .exe (or on Windows' icon cache).
function appIcon() {
  let i = nativeImage.createFromPath(path.join(__dirname, 'lostsky.ico'));
  if (i.isEmpty()) { console.error('lostsky.ico could not be loaded, using lostsky.png'); i = nativeImage.createFromPath(path.join(__dirname, 'lostsky.png')); }
  return i;
}
if (process.platform === 'win32') app.setAppUserModelId('client.lostsky.app');   // own taskbar identity (same as the build appId): Windows then uses OUR window icon instead of a cached / generic one
function createWindow() {
  showSplash();
  const noAnim = !!load().noWinAnim;   // Windows: a frameless window without WS_THICKFRAME has no open/maximize/minimize animation
  win = new BrowserWindow({ ...(noAnim && process.platform === 'win32' ? { thickFrame: false } : {}), width: 1180, height: 740, minWidth: 940, minHeight: 600, show: false, backgroundColor: '#000000',
    icon: appIcon(), titleBarStyle: 'hidden', titleBarOverlay: { color: '#0a0a0a', symbolColor: '#a3a3a3', height: 76 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.setIcon(appIcon()); win.removeMenu();
  // "Run launcher in the background": the X button hides the window to the tray instead of closing it; use the tray icon (right-click > Close) to really quit
  win.on('close', e => { if (quitting || load().onLaunch !== 'background') return; e.preventDefault(); hideToTray(false); });   // the window appears when the page reports it is ready (splash:done)
  win.on('focus', () => win.webContents.focus()); win.on('restore', () => win.webContents.focus());
  win.webContents.on('did-fail-load', (_, code, desc) => console.error('Load failed:', code, desc));
  win.webContents.on('console-message', (_, lvl, msg) => lvl >= 2 && console.error('[renderer]', msg));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  setTimeout(revealMain, 20000); // never stay hidden
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

// "Run launcher in the background": the window is hidden while the game runs and a tray icon (Open / Quit) is kept; it comes back when the game closes
let tray = null, quitting = false, hiddenForGame = false;
function hideToTray(forGame) {
  if (!win || win.isDestroyed()) return;
  hiddenForGame = !!forGame;
  if (!tray) {
    try {
      let img = appIcon();
      if (!img.isEmpty()) img = img.resize({ width: 18, height: 18 });
      tray = new Tray(img);
      tray.setToolTip('LostSky Client (running in the background)');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open LostSky Client', click: showFromTray }, { type: 'separator' }, { label: 'Close LostSky Client', click: () => { quitting = true; app.quit(); } }]));
      tray.on('click', showFromTray);
    } catch { tray = null; return win.minimize(); }   // no tray available: fall back to a normal minimize so the launcher can't get lost
  }
  win.hide();
}
function showFromTray() {
  hiddenForGame = false;
  if (tray) { tray.destroy(); tray = null; }
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus(); win.webContents.focus();
}
ipcMain.handle('app:restart', () => { setTimeout(() => { app.relaunch(); app.exit(0); }, 150); return true; });

// ---- updates: the launcher asks the public releases repo, then downloads the installer and runs it silently (it starts the launcher again when done) ----
const updDir = path.join(os.tmpdir(), 'LostSkyClient-Update');
let updating = false, revoked = false;   // revoked = the installed version was deleted on GitHub: the launcher only offers the replacement until it is installed
handle('app:info', () => ({ version: app.getVersion(), platform: process.platform }));
handle('update:check', async () => { const r = await updater.check(app.getVersion(), { enforce: app.isPackaged }); revoked = !!(r && r.required && r.available); return r; });
handle('update:install', async () => {
  if (updating) throw new Error('The update is already running.');
  if (running || child) throw new Error('Close Minecraft first, then update.');
  updating = true; let leaving = false;
  const pg = progress('update', 'Updating LostSky Client');
  try {
    pg({ label: 'Looking for the new version', pct: null });
    const info = await updater.check(app.getVersion(), { enforce: app.isPackaged });
    if (!info.available) { pg.done(true, 'You are already up to date.'); return { ok: true, upToDate: true }; }
    if (process.platform !== 'win32') { shell.openExternal(info.page); pg.done(true, 'Opened the download page.'); return { ok: true, opened: true }; }
    const mb = n => (n / 1048576).toFixed(1);
    const file = await updater.download(info, (got, total) => pg({ label: 'Downloading ' + info.latest, pct: total ? got / total * 100 : null, detail: total ? `${mb(got)} / ${mb(total)} MB` : `${mb(got)} MB` }), updDir);
    pg({ label: 'Installing ' + info.latest, pct: 100, detail: 'The launcher restarts by itself' });
    updater.run(file); leaving = true;
    pg.done(true, 'Restarting...');
    setTimeout(() => { quitting = true; try { rpc.close(); } catch {} if (tray) { tray.destroy(); tray = null; } app.exit(0); }, 900);
    return { ok: true };
  } catch (e) { pg.done(false, e.message); throw e; }
  finally { if (!leaving) updating = false; }
});

ipcMain.handle('ui:focus', () => { if (win && !win.isDestroyed()) win.webContents.focus(); return true; });
ipcMain.handle('settings:get', () => pub(load()));
ipcMain.handle('settings:set', (_, patch) => { const { accounts, active, ...ok0 } = patch; const cur0 = load(), ok = guardLocked(cur0, ok0); const s = { ...cur0, ...ok }; save(s); if ('discordOn' in ok || 'discordId' in ok || 'discordImage' in ok) rpc.configure(s); return pub(s); });
rpc.setAccount(() => { const s = load(); return (s.accounts || []).find(a => a.uuid === s.active) || null; });
ipcMain.handle('discord:status', () => rpc.status());
// version list: kept on disk and ALSO in memory. Any number of callers (startup, the "new installation" dialog...) share ONE request,
// and a cached list is returned instantly (refreshed in the background when older than 30 minutes) so nothing ever waits on the network twice.
let versionsMem = null, versionsFetch = null;
function fetchVersions() {
  if (versionsFetch) return versionsFetch;
  const f = file('versions-cache.json');
  return versionsFetch = (async () => {
    const r = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), v = { latest: j.latest, versions: j.versions.map(v => ({ id: v.id, type: v.type })) };
    versionsMem = { t: Date.now(), v };
    fs.promises.mkdir(app.getPath('userData'), { recursive: true }).then(() => fs.promises.writeFile(f, JSON.stringify(v))).catch(() => {});   // never block on disk
    return v;
  })().finally(() => { versionsFetch = null; });
}
async function getVersions() {
  if (!versionsMem) {
    try { const f = file('versions-cache.json'); versionsMem = { t: fs.statSync(f).mtimeMs, v: JSON.parse(await fs.promises.readFile(f, 'utf8')) }; } catch {}
  }
  if (versionsMem) {
    if (Date.now() - versionsMem.t > 30 * 60e3) fetchVersions().catch(() => {});   // stale: show what we have now, refresh quietly
    return versionsMem.v;
  }
  return fetchVersions();
}
handle('versions:list', () => getVersions());

// ---- installation dialog helpers, news ----
const loaderCache = new Map();   // loader|mc -> { t, p }  (the dialog asks again every time a tab or version changes)
handle('loader:versions', ({ loader, mc }) => {
  const k = loader + '|' + mc, c = loaderCache.get(k);
  if (c && Date.now() - c.t < 10 * 60e3) return c.p;
  const p = require('./core/launch').loaderVersions(loader, mc); loaderCache.set(k, { t: Date.now(), p });
  p.catch(() => loaderCache.delete(k)); return p;
});
handle('dir:default', () => mcDefault());
handle('dir:pick', async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose the game folder', properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
let newsCache = null;
handle('news:get', async () => {
  if (newsCache && Date.now() - newsCache.t < 30 * 60e3) return newsCache.v;
  const base = 'https://launchercontent.mojang.com', j = await (await fetch(base + '/v2/javaPatchNotes.json', { signal: AbortSignal.timeout(10000) })).json();
  const abs = u => !u ? '' : /^https?:/.test(u) ? u : base + (u.startsWith('/') ? '' : '/') + u;
  const v = { ok: true, items: (j.entries || []).slice(0, 7).map(e => ({ title: e.title, version: e.version, type: e.type, date: e.date, text: e.shortText, image: abs(e.image && e.image.url),
    url: 'https://minecraft.wiki/w/Java_Edition_' + encodeURIComponent(String(e.version || '').replace(/ /g, '_')) })) };
  newsCache = { t: Date.now(), v }; return v;
});

// version artwork for the Home page, taken from Mojang's patch notes
let artCache = null;
handle('art:get', async () => {
  if (artCache) return artCache;
  const base = 'https://launchercontent.mojang.com', j = await (await fetch(base + '/v2/javaPatchNotes.json', { signal: AbortSignal.timeout(10000) })).json();
  return (artCache = { ok: true, items: (j.entries || []).filter(e => e.image?.url).map(e => ({ version: e.version, image: new URL(e.image.url, base).href })) });
});

// ---- Modrinth ----
cf.configure(() => load().cfKey);   // CurseForge API key (entered in the Browse screen)
const srcOf = o => o && o.source === 'curseforge' ? cf : mr;   // the Browse screen passes which source it is looking at
handle('mr:search', o => srcOf(o).search(o));
handle('mr:project', a => typeof a === 'string' ? mr.project(a) : srcOf(a).project(a.id));
handle('mr:install', async o => {
  const pg = progress('install:' + Date.now() + Math.random(), 'Installing to ' + o.name); pg({ label: 'Preparing', pct: null });
  try { const installed = await srcOf(o).install({ gameDir: gameDir(o.name), inst: inst(o.name), projectId: o.projectId, versionId: o.versionId, progress: pg }); pg.done(true, installed.join(', ')); return { ok: true, installed }; }
  catch (e) { pg.done(false, e.message); throw e; }
});
handle('mr:versions', o => srcOf(o).versionList({ projectId: o.projectId, type: o.type, inst: o.name ? inst(o.name) : null }));   // every version + compatible / recommended for that installation
handle('mr:installed', o => srcOf(o).installed(gameDir(o.name)));
handle('mr:uninstall', o => srcOf(o).uninstall(gameDir(o.name), o.projectId));
handle('mr:pack', async ({ projectId, versionId, title }) => {
  const s = load(); let name = title, k = 2; while (s.instances.some(i => i.name === name)) name = `${title} (${k++})`;
  const pg = progress('pack:' + Date.now(), 'Installing modpack'); pg({ label: 'Preparing', pct: null });
  let i; try { i = await mr.installPack({ root: root(), projectId, versionId, name, progress: pg }); pg.done(true, name); } catch (e) { pg.done(false, e.message); throw e; }
  const s2 = load(); s2.instances.unshift(i); save(s2); return { ok: true, name };
});
handle('pack:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Import a modpack', properties: ['openFile'], filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }] });
  if (r.canceled) return { ok: true, cancelled: true };
  const s = load(), title = path.basename(r.filePaths[0]).replace(/\.mrpack$/i, ''); let name = title, k = 2; while (s.instances.some(i => i.name === name)) name = `${title} (${k++})`;
  const zip = path.join(root(), 'tmp', 'pack.zip'); fs.mkdirSync(path.dirname(zip), { recursive: true }); fs.copyFileSync(r.filePaths[0], zip);
  const pg = progress('pack:' + Date.now(), 'Importing modpack'); pg({ label: 'Preparing', pct: null });
  let i; try { i = await mr.unpackFile({ root: root(), mr: zip, name, icon: null, progress: pg }); pg.done(true, name); } catch (e) { pg.done(false, e.message); throw e; }
  const s2 = load(); s2.instances.unshift(i); save(s2); return { ok: true, name };
});
handle('content:list', n => mr.list(gameDir(n)));
handle('content:toggle', ({ n, dir, file }) => { mr.toggle(gameDir(n), dir, file); return { ok: true }; });
handle('content:remove', ({ n, dir, file }) => { mr.remove(gameDir(n), dir, file); return { ok: true }; });
handle('instance:folder', n => { fs.mkdirSync(gameDir(n), { recursive: true }); shell.openPath(gameDir(n)); return { ok: true }; });
handle('instance:delete', n => {
  const s = load(), i = s.instances.find(x => x.name === n);
  if (i && i.locked) throw new Error('This default installation cannot be deleted');
  s.instances = s.instances.filter(x => x.name !== n); if (s.selected === n) s.selected = null; save(s);
  if (i && !i.dir) fs.rmSync(managedDir(n), { recursive: true, force: true });   // a custom folder (like .minecraft) is never deleted
  return pub(s);
});

handle('instance:rename', ({ old, name }) => {
  name = String(name || '').trim(); const s = load();
  if (!name) throw new Error('Name required'); if (s.instances.some(i => i.name === name)) throw new Error('That name is already used');
  const cur = s.instances.find(i => i.name === old);
  if (cur && cur.locked) throw new Error('This default installation cannot be renamed');
  if (cur && !cur.dir && fs.existsSync(managedDir(old))) fs.renameSync(managedDir(old), managedDir(name));
  s.instances = s.instances.map(i => i.name === old ? { ...i, name } : i); if (s.selected === old) s.selected = name; save(s); return pub(s);
});
handle('instance:duplicate', n => {
  const s = load(), src = s.instances.find(i => i.name === n); let name = `${n} (copy)`, k = 2;
  while (s.instances.some(i => i.name === name)) name = `${n} (copy ${k++})`;
  if (!src.dir && fs.existsSync(managedDir(n))) fs.cpSync(managedDir(n), managedDir(name), { recursive: true });   // copies of a custom-folder install share that folder
  s.instances.unshift({ ...src, name, played: 0, locked: undefined, auto: undefined }); save(s); return pub(s);
});
ipcMain.handle('ui:titlebar', (_, o) => { try { win.setTitleBarOverlay({ color: o.color, symbolColor: o.symbol, height: 76 }); win.setBackgroundColor(o.bg || o.color); } catch {} return true; });

// ---- content manager, screenshots, worlds ----
const SUB = ['mods', 'resourcepacks', 'shaderpacks', 'screenshots', 'saves', 'backups'];
const plain = f => { f = String(f || ''); if (!f || f !== path.basename(f)) throw new Error('Bad file name'); return f; };
handle('content:add', ({ n, paths, type }) => mr.addFiles(gameDir(n), paths, type, !!inst(n)?.locked));
handle('content:pick', async n => {
  const r = await dialog.showOpenDialog(win, { title: inst(n)?.locked ? 'Add resource packs' : 'Add mods, resource packs or shaders', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Mods & packs', extensions: ['jar', 'zip'] }] });
  return r.canceled ? { ok: true, added: [], skipped: [] } : mr.addFiles(gameDir(n), r.filePaths, null, !!inst(n)?.locked);
});
handle('content:check', n => mr.check(gameDir(n), inst(n)));
handle('content:update', async ({ n, items }) => {
  const pg = progress('update:' + Date.now(), 'Updating ' + n); pg({ label: 'Preparing', pct: null });
  try { const r = await mr.applyUpdates(gameDir(n), items, pg); pg.done(!(r.errors && r.errors.length && !r.n), r.errors && r.errors.length ? r.errors[0] : `${r.n} updated`); return r; }
  catch (e) { pg.done(false, e.message); throw e; }
});
// Scan JAVA_HOME, PATH and the usual install folders for Java runtimes and read each one's version.
handle('java:detect', async () => {
  const { execFile } = require('child_process'), os = require('os'), win32 = process.platform === 'win32', exe = win32 ? 'java.exe' : 'java';
  const found = new Set(), add = p => { try { if (p && fs.existsSync(p) && fs.statSync(p).isFile()) found.add(fs.realpathSync(p)); } catch {} };
  const fromHome = h => h && add(path.join(h, 'bin', exe));
  fromHome(process.env.JAVA_HOME); fromHome(process.env.JDK_HOME); fromHome(process.env.JRE_HOME);
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) add(path.join(d.replace(/^"|"$/g, ''), exe));
  const scan = (dir, depth = 2, sub = []) => {   // look in <dir>/<vendor>/bin/java and <dir>/<vendor>/<x>/bin/java (macOS: .../Contents/Home)
    let names = []; try { names = fs.readdirSync(dir); } catch { return; }
    for (const n of names) { const p = path.join(dir, n); add(path.join(p, 'bin', exe)); add(path.join(p, 'Contents', 'Home', 'bin', exe)); if (depth > 1) scan(p, depth - 1); }
  };
  if (win32) {
    const pf = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramW6432].filter(Boolean);
    for (const base of pf) for (const v of ['Java', 'Eclipse Adoptium', 'Eclipse Foundation', 'Microsoft', 'Zulu', 'BellSoft', 'Amazon Corretto', 'Semeru', 'AdoptOpenJDK', 'Temurin', 'GraalVM', 'Android\\Android Studio']) scan(path.join(base, v));
    scan(path.join(os.homedir(), '.jdks')); scan(path.join(os.homedir(), '.gradle', 'jdks'));
    scan(path.join(process.env.APPDATA || '', '.minecraft', 'runtime')); scan(path.join(process.env.LOCALAPPDATA || '', 'Packages'), 1);
  } else if (process.platform === 'darwin') {
    scan('/Library/Java/JavaVirtualMachines'); scan(path.join(os.homedir(), 'Library', 'Java', 'JavaVirtualMachines')); scan('/opt/homebrew/opt', 1); scan('/usr/local/opt', 1);
  } else {
    scan('/usr/lib/jvm'); scan('/usr/java'); scan('/opt/java'); scan('/opt/jdk'); scan(path.join(os.homedir(), '.sdkman', 'candidates', 'java')); scan(path.join(os.homedir(), '.jdks')); add('/usr/bin/java');
  }
  // Launcher-downloaded runtimes
  try { const jr = path.join(root(), 'java'); for (const m of fs.readdirSync(jr)) scan(path.join(jr, m), 1); } catch {}
  const probe = p => new Promise(res => execFile(p, ['-version'], { windowsHide: true, timeout: 8000 }, (e, so, se) => {
    const out = String(se || so || ''), m = out.match(/version "([^"]+)"/);
    if (e && !m) return res(null);
    const ver = m ? m[1] : '?', major = ver.startsWith('1.') ? +ver.split('.')[1] : parseInt(ver, 10);
    const vendor = /Temurin|Adoptium/i.test(out) ? 'Temurin' : /Zulu/i.test(out) ? 'Zulu' : /Corretto/i.test(out) ? 'Corretto' : /Microsoft/i.test(out) ? 'Microsoft' : /GraalVM/i.test(out) ? 'GraalVM' : /Semeru|OpenJ9/i.test(out) ? 'Semeru' : /OpenJDK/i.test(out) ? 'OpenJDK' : /Java\(TM\)/i.test(out) ? 'Oracle' : 'Java';
    res({ path: p, version: ver, major: Number.isFinite(major) ? major : 0, vendor, x64: /64-Bit/i.test(out) });
  }));
  const list = (await Promise.all([...found].map(probe))).filter(Boolean).sort((a, b) => b.major - a.major || a.path.localeCompare(b.path));
  return { ok: true, list };
});
handle('dialog:java', async () => { const r = await dialog.showOpenDialog(win, { title: 'Select java.exe', properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'Java', extensions: ['exe'] }] : [] }); return r.canceled ? null : r.filePaths[0]; });
handle('saves:backup', ({ n, name }) => {
  const src = path.join(gameDir(n), 'saves', plain(name)); if (!fs.existsSync(src)) throw new Error('World not found');
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19), dest = path.join(gameDir(n), 'backups', `${name}_${stamp}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.cpSync(src, dest, { recursive: true }); return { ok: true };
});
handle('content:bulk', ({ n, action, items }) => mr.bulk(gameDir(n), action, items));
handle('instance:sub', ({ n, dir }) => { if (!SUB.includes(dir)) throw new Error('Bad folder'); const d = path.join(gameDir(n), dir); fs.mkdirSync(d, { recursive: true }); shell.openPath(d); return { ok: true }; });
handle('shots:list', n => {
  const d = path.join(gameDir(n), 'screenshots'); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter(f => /\.(png|jpe?g)$/i.test(f)).map(f => { const p = path.join(d, f), st = fs.statSync(p); return { file: f, url: pathToFileURL(p).href, time: st.mtimeMs, size: st.size }; }).sort((a, b) => b.time - a.time);
});
handle('shots:delete', ({ n, file }) => { fs.rmSync(path.join(gameDir(n), 'screenshots', plain(file))); return { ok: true }; });
handle('shots:show', ({ n, file }) => { shell.showItemInFolder(path.join(gameDir(n), 'screenshots', plain(file))); return { ok: true }; });
handle('saves:list', n => {
  const d = path.join(gameDir(n), 'saves'); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => ({ name: e.name, time: fs.statSync(path.join(d, e.name)).mtimeMs })).sort((a, b) => b.time - a.time);
});
handle('saves:delete', ({ n, name }) => { fs.rmSync(path.join(gameDir(n), 'saves', plain(name)), { recursive: true, force: true }); return { ok: true }; });

// ---- Accounts ----
function addAccount(a) { const s = load(); s.accounts = [a, ...s.accounts.filter(x => x.uuid !== a.uuid)]; s.active = a.uuid; save(s); send('accounts', 1); }
ipcMain.handle('account:offline', async (_, name) => {
  name = String(name || '').trim().replace(/\s+/g, '_').replace(/[^\w]/g, '');   // spaces -> _, drop odd symbols
  if (!name) return { ok: false, message: 'Type a username (letters, numbers or _).' };
  if (name.length > 16) return { ok: false, message: 'Username can be at most 16 characters.' };
  const account = auth.offline(name);
  await skins.ensureDefaultSkin(skinBase(), account.uuid); // install the creator-provided default skin for new offline accounts
  addAccount(account); return { ok: true, name };
});
ipcMain.handle('account:ms', async () => {
  try {
    const d = await auth.deviceStart(); shell.openExternal(d.verification_uri);
    auth.devicePoll(d).then(addAccount).catch(e => send('toast', e.message));
    return { ok: true, code: d.user_code, uri: d.verification_uri };
  } catch (e) { return { ok: false, message: e.message }; }
});
ipcMain.handle('account:use', (_, uuid) => { const s = load(); s.active = uuid; save(s); rpc.refresh(); return pub(s); });
ipcMain.handle('account:remove', (_, uuid) => { const s = load(); s.accounts = s.accounts.filter(a => a.uuid !== uuid); if (s.active === uuid) s.active = s.accounts[0]?.uuid || null; save(s); rpc.refresh(); return pub(s); });

// ---- Skins & capes ----
const skinBase = () => path.join(app.getPath('userData'), 'skins');
const accountOf = uuid => { const a = load().accounts.find(x => x.uuid === uuid); if (!a) throw new Error('Account not found'); return a; };
async function freshToken(uuid) {
  let a = accountOf(uuid);
  if (a.type === 'microsoft' && Date.now() > a.expires - 60000) {
    a = await auth.refresh(a); const s = load(); s.accounts = s.accounts.map(x => x.uuid === a.uuid ? a : x); save(s);   // refresh without changing the active account
  }
  return a.token;
}
const fromB64 = d => { const b = Buffer.from(String(d || ''), 'base64'); if (!b.length) throw new Error('No image received'); return b; };
handle('acct:info', async ({ uuid }) => {
  const a = accountOf(uuid);
  return a.type === 'microsoft' ? { ok: true, type: 'microsoft', ...await skins.profileInfo(await freshToken(uuid)) } : { ok: true, type: 'offline', ...await skins.getLocal(skinBase(), uuid) };
});
handle('acct:skin', async ({ uuid, data, model }) => {
  const a = accountOf(uuid), b = fromB64(data);
  if (a.type === 'microsoft') await skins.uploadSkin(await freshToken(uuid), b, model); else await skins.setLocal(skinBase(), uuid, 'skin', b, model);
  return { ok: true };
});
handle('acct:skin:reset', async ({ uuid }) => {
  const a = accountOf(uuid);
  if (a.type === 'microsoft') await skins.resetSkin(await freshToken(uuid)); else await skins.resetLocalSkin(skinBase(), uuid);
  return { ok: true };
});
handle('acct:cape', async ({ uuid, capeId, data, clear }) => {      // Microsoft: capeId (empty = hide cape). Offline: data (png) or clear
  const a = accountOf(uuid);
  if (a.type === 'microsoft') await skins.setCape(await freshToken(uuid), capeId || null);
  else if (clear) await skins.clearLocal(skinBase(), uuid, 'cape'); else await skins.setLocal(skinBase(), uuid, 'cape', fromB64(data));
  return { ok: true };
});
handle('acct:import', async ({ uuid, username }) => {
  const a = accountOf(uuid), r = await skins.fromName(username);
  if (a.type === 'microsoft') await skins.uploadSkin(await freshToken(uuid), r.skin, r.model);
  else { await skins.setLocal(skinBase(), uuid, 'skin', r.skin, r.model); if (r.cape) await skins.setLocal(skinBase(), uuid, 'cape', r.cape); }
  return { ok: true, name: r.name };
});

// ---- Game ----
const state = (name, status) => { send('game', { name, status }); rpc.game(name ? inst(name) : null, status, child && child.pid); };
// The player closed the game window (Alt+F4, X, Quit Game): reset the Stop button right away and make sure the Java process really ends
// (some setups leave it running for a long time after its window is gone, which kept the launcher on "Stop" and Discord on "playing").
const killTree = c => { try { if (process.platform === 'win32') require('child_process').execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {}); else c.kill('SIGKILL'); } catch {} };
rpc.onClosed(() => {
  const c = child; if (!c || closing || c.exitCode !== null) return;
  send('game', { name: null, status: 'stopped' });
  closing = new Promise(res => {
    const t = setTimeout(() => { stopping = true; killTree(c); }, 6000);   // normal shutdown (saving the world) takes a second or two
    c.once('exit', () => { clearTimeout(t); res(); });
  });
});
ipcMain.handle('game:stop', () => { if (child) { stopping = true; if (!gameReady) { send('game', { name: null, status: 'stopped' }); killTree(child); } else child.kill(); }   // still loading = nothing to save: end it hard and reset the button at once
   else if (running) { cancelled = true; send('toast', 'Launch cancelled'); try { abortCtl && abortCtl.abort(); } catch {} send('game', { name: null, status: 'stopped' }); } return true; });
ipcMain.handle('game:play', async (_, i) => {
  if (closing) await closing;   // the previous game is still shutting down
  if (revoked) return { ok: false, message: 'This version of LostSky Client was removed. Install the new version first.' };
  if (running) return { ok: false, message: 'A game is already starting or running.' };
  const s = load(); let acct = s.accounts.find(a => a.uuid === s.active);
  if (!acct) return { ok: false, message: 'Add an account first (Account page in the sidebar).' };
  running = true; cancelled = false; gameReady = false; const ctl = abortCtl = new AbortController(), signal = ctl.signal; state(i.name, 'starting');
  const log = logger(i.name), pg = progress('launch:' + i.name, 'Launching ' + i.name); pg({ label: 'Preparing', pct: 1 });
  try {
    if (acct.type === 'microsoft' && Date.now() > acct.expires - 60000) { log('Refreshing Microsoft session...'); acct = await auth.refresh(acct); addAccount(acct); }
    if (acct.type === 'offline') await skins.prepareLaunch({ base: skinBase(), gameDir: gameDir(i.name), inst: i, acct, mr, emit: log }).catch(e => log('Skin setup skipped: ' + e.message));
    signal.throwIfAborted(); let t0 = 0, ready = false, readyT = null;
    // "running" only once the game has really loaded (its log says the sound engine / texture atlas is up), not the moment Java is spawned
    const markReady = () => { if (ready || !child || child.exitCode !== null) return; ready = true; pg({ label: 'Minecraft is running', pct: 100 }); pg.done(true); gameReady = true; clearTimeout(readyT); t0 = Date.now(); state(i.name, 'running'); if (s.onLaunch === 'minimize' && win && !win.isDestroyed()) win.minimize(); else if (s.onLaunch === 'background') hideToTray(true); };
    const READY = /Sound engine started|OpenAL initialized|Created: \d+x\d+(x\d+)? .*atlas/i;
    const watch = line => { log(line); if (!ready && READY.test(String(line))) markReady(); };
    child = await launch({ root: root(), inst: i, account: acct, ram: i.ram || s.ram, javaPath: s.javaPath, jvmArgs: [s.jvmArgs, i.jvmArgs].filter(Boolean).join(' '), emit: watch, signal, progress: pg, onExit: c => {
      clearTimeout(readyT); pg.done(!c, c ? 'Minecraft closed before it finished loading' : '');
      log.flush(); running = false; child = null; closing = null; state(null, 'stopped');
      if (t0) { const s2 = load(); s2.instances = s2.instances.map(x => x.name === i.name ? { ...x, playtime: (x.playtime || 0) + (Date.now() - t0) } : x); save(s2); send('accounts', 1); }
      if (s.onLaunch === 'minimize' && win && !win.isDestroyed()) win.restore(); else if (s.onLaunch === 'background' && hiddenForGame) showFromTray();   // only comes back by itself if the game launch hid it
      if (c && !stopping) send('toast', 'Minecraft closed with an error - check the Logs tab.'); stopping = false; } });
    if (cancelled) { cancelled = false; stopping = true; child.kill(); return { ok: true }; }
    state(i.name, 'starting');   // tell Discord the game's pid now, but stay in "starting" until it has loaded
    pg({ label: 'Loading Minecraft', pct: 98, detail: 'waiting for the game window' });
    readyT = setTimeout(markReady, 120000);   // safety net for versions/mods whose log never prints the marker
    return { ok: true };
  } catch (e) {
    pg.done(false, cancelled || signal.aborted ? 'Cancelled' : e.message);
    if (abortCtl === ctl) { running = false; abortCtl = null; state(null, 'stopped'); }
    if (cancelled || signal.aborted || e.name === 'AbortError') { cancelled = false; log('Launch cancelled.'); log.flush(); return { ok: true }; }
    log('ERROR: ' + e.message); log.flush(); return { ok: false, message: e.message };
  }
});

if (gotLock) app.whenReady().then(() => { createWindow(); getVersions().then(v => { try { require('./core/launch').loaderVersions('fabric', v.latest.release).then(r => loaderCache.set('fabric|' + v.latest.release, { t: Date.now(), p: Promise.resolve(r) })).catch(() => {}); } catch {} }).catch(() => {});   // warm the version lists so the New installation dialog opens instantly
  setTimeout(() => rpc.configure(load()), 1500);
  if (process.argv.includes('--updated')) setTimeout(() => send('toast', 'LostSky Client was updated to ' + app.getVersion()), 7000);
  setTimeout(() => fs.rm(updDir, { recursive: true, force: true }, () => {}), 20000); });   // the installer of the last update is not needed any more   // Discord + server list are not needed to show the window
app.on('before-quit', () => { quitting = true; rpc.close(); if (tray) { tray.destroy(); tray = null; } });
app.on('window-all-closed', () => app.quit());
