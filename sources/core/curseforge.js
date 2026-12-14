// CurseForge: search, project info, install / uninstall for Minecraft mods, resource packs and shaders.
// Same shapes as core/modrinth.js so the UI can treat both sources alike. Needs a (free) API key from console.curseforge.com.
const fs = require('fs'), path = require('path');
const { readMeta, writeMeta, download, remove, scan, dropOld } = require('./modrinth');
const API = 'https://api.curseforge.com/v1', GAME = 432, UA = 'LostSkyClient/2.0';
const CLASS = { mod: 6, modpack: 4471, resourcepack: 12, shader: 6552 }, TYPE_OF = Object.fromEntries(Object.entries(CLASS).map(([k, v]) => [v, k]));
const DIRS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
const LOADER = { fabric: 4, quilt: 5, forge: 1, neoforge: 6 }, SORT = { relevance: 2, downloads: 6, follows: 2, updated: 3 };
const REL = ['', 'release', 'beta', 'alpha'];
let getKey = () => '';
const configure = f => { getKey = f; };

async function j(p, q) {
  const key = String(getKey() || '').trim().replace(/^["']|["']$/g, '').replace(/\\\$/g, '$'); if (!key) throw new Error('CurseForge needs an API key.');   // tolerate pasted quotes / "\$"
  let r;
  try { r = await fetch(API + p + (q ? '?' + new URLSearchParams(q) : ''), { headers: { 'x-api-key': key, Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(20000) }); }
  catch (e) { throw new Error('Could not reach CurseForge (' + (e.cause?.code || e.message) + '). Check your internet / firewall.'); }
  if (!r.ok) {
    const body = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
    if (r.status === 401 || r.status === 403) throw new Error(`CurseForge rejected the API key (HTTP ${r.status}). Make sure you copied the whole key from console.curseforge.com > API keys.${body ? ' Reply: ' + body : ''}`);
    throw new Error(`CurseForge error HTTP ${r.status}${body ? ': ' + body : ''}`);
  }
  return r.json();
}
const text = h => String(h || '').replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
const mcOf = f => (f.gameVersions || []).filter(x => /^\d/.test(x));
const loadersOf = f => (f.gameVersions || []).map(x => x.toLowerCase()).filter(x => x in LOADER);
const wanted = (type, inst) => type === 'mod' && inst && inst.loader && inst.loader !== 'vanilla' ? (inst.loader === 'quilt' ? ['quilt', 'fabric'] : [inst.loader]) : null;
const fits = (f, type, inst) => !!inst && mcOf(f).includes(inst.version) && (!wanted(type, inst) || loadersOf(f).some(l => wanted(type, inst).includes(l)));
const byDate = (a, b) => new Date(b.fileDate) - new Date(a.fileDate);
const norm = f => ({ id: String(f.id), name: f.displayName || f.fileName, version_number: f.fileName, version_type: REL[f.releaseType] || 'release', game_versions: mcOf(f), loaders: loadersOf(f), date: f.fileDate, downloads: f.downloadCount });
const allFiles = async id => ((await j(`/mods/${id}/files`, { pageSize: 50 })).data || []).sort(byDate);

async function search({ query, type, loader, mc, sort, offset }) {
  type = type || 'mod';
  const q = { gameId: GAME, classId: CLASS[type], searchFilter: query || '', pageSize: 24, index: offset || 0, sortField: SORT[sort] || 2, sortOrder: 'desc' };
  if (mc) q.gameVersion = mc; if (loader && type === 'mod' && LOADER[loader]) q.modLoaderType = LOADER[loader];
  const r = await j('/mods/search', q);
  return { hits: (r.data || []).map(m => ({
    project_id: String(m.id), project_type: TYPE_OF[m.classId] || type, title: m.name, description: m.summary, icon_url: m.logo?.thumbnailUrl || m.logo?.url || null,
    versions: [...new Set((m.latestFilesIndexes || []).map(x => x.gameVersion))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    display_categories: (m.categories || []).map(c => c.name.toLowerCase()) })) };
}
async function project(id) {
  const [m, d, files] = await Promise.all([j(`/mods/${id}`), j(`/mods/${id}/description`).catch(() => ({ data: '' })), allFiles(id).catch(() => [])]);
  const x = m.data, v = files.map(norm);
  return { p: { id: String(x.id), title: x.name, description: x.summary, icon_url: x.logo?.url || null, downloads: x.downloadCount, followers: x.thumbsUpCount || 0, project_type: TYPE_OF[x.classId],
    body: text(d.data), loaders: [...new Set(v.flatMap(f => f.loaders))], game_versions: [...new Set(v.flatMap(f => f.game_versions))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    license: null, source_url: x.links?.sourceUrl || x.links?.websiteUrl || '' }, versions: v.slice(0, 40), author: x.authors?.[0]?.name || '' };
}
async function versionList({ projectId, type, inst }) {
  const files = await allFiles(projectId), list = files.map(f => ({ ...norm(f), compatible: fits(f, type, inst) }));
  const rec = list.find(v => v.compatible && v.version_type === 'release') || list.find(v => v.compatible);
  if (rec) rec.recommended = true;
  return list.slice(0, 80);
}

async function install({ gameDir, inst, projectId, versionId, seen = new Set(), progress }) {
  projectId = String(projectId); if (seen.has(projectId)) return []; seen.add(projectId);
  const m = (await j(`/mods/${projectId}`)).data, type = TYPE_OF[m.classId];
  if (!DIRS[type]) throw new Error('Modpacks from CurseForge are not supported yet. Use Modrinth for modpacks.');
  if (inst.locked && type !== 'resourcepack') throw new Error(`"${inst.name}" is a vanilla installation, so it can only take resource packs. Create a Fabric or Quilt installation for mods and shaders.`);
  if (type === 'mod' && (!inst.loader || inst.loader === 'vanilla')) throw new Error(`"${inst.name}" has no mod loader. Create a Fabric or Quilt instance first.`);
  let f;
  if (versionId) f = (await j(`/mods/${projectId}/files/${versionId}`)).data;
  else { const l = (await allFiles(projectId)).filter(x => fits(x, type, inst)); f = l.find(x => x.releaseType === 1) || l[0]; }
  if (!f) throw new Error(`No version of ${m.name} for Minecraft ${inst.version}${type === 'mod' ? ' (' + inst.loader + ')' : ''}`);
  if (!f.downloadUrl) throw new Error(`${m.name} does not allow downloads outside CurseForge. Get it from ${m.links?.websiteUrl || 'its CurseForge page'} and use Add files.`);
  if (!/^https:\/\/([a-z0-9-]+\.)*(forgecdn\.net|curseforge\.com)\//i.test(f.downloadUrl)) throw new Error('Untrusted download URL');
  const file = path.basename(f.fileName);
  progress && progress({ label: `Downloading ${m.name}`, pct: 0 });
  await download(f.downloadUrl, path.join(gameDir, DIRS[type], file), (f.hashes || []).find(h => h.algo === 1)?.value, (g, t) => progress && progress({ label: `Downloading ${m.name}`, pct: t ? 100 * g / t : null, detail: t ? `${(g / 1048576).toFixed(1)} / ${(t / 1048576).toFixed(1)} MB` : `${(g / 1048576).toFixed(1)} MB` }));
  const meta = readMeta(gameDir); dropOld(gameDir, meta, projectId, 'curseforge', file);
  meta[file] = { projectId, source: 'curseforge', title: m.name, icon: m.logo?.thumbnailUrl || null, version: f.displayName || f.fileName, type }; writeMeta(gameDir, meta);
  const done = [m.name];
  for (const d of f.dependencies || []) if (d.relationType === 3 && d.modId) done.push(...await install({ gameDir, inst, projectId: d.modId, seen, progress }));   // 3 = required dependency
  return done;
}
async function installed(gameDir) {
  const out = {};
  for (const f of scan(gameDir)) if (f.m.source === 'curseforge' && f.m.projectId) out[f.m.projectId] = { file: f.file, dir: f.dir, version: f.m.version, title: f.m.title };
  return out;
}
async function uninstall(gameDir, projectId) {
  const e = (await installed(gameDir))[String(projectId)]; if (!e) throw new Error('That is not installed in this installation');
  remove(gameDir, e.dir, e.file); return { ok: true, title: e.title };
}

module.exports = { configure, search, project, versionList, install, installed, uninstall };
