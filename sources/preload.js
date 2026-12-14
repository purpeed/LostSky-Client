const { contextBridge, ipcRenderer, webUtils } = require('electron');
const send = c => (...a) => ipcRenderer.send(c, ...a);
const inv = c => (...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('api', {
  getSettings: inv('settings:get'), setSettings: inv('settings:set'), versions: inv('versions:list'),
  search: inv('mr:search'), project: inv('mr:project'), install: inv('mr:install'), installPack: inv('mr:pack'),
  versionList: inv('mr:versions'), installedMap: inv('mr:installed'), uninstall: inv('mr:uninstall'),
  contentList: inv('content:list'), contentToggle: inv('content:toggle'), contentRemove: inv('content:remove'),
  openFolder: inv('instance:folder'), renameInstance: inv('instance:rename'), duplicateInstance: inv('instance:duplicate'), titlebar: inv('ui:titlebar'), deleteInstance: inv('instance:delete'),
  addContent: inv('content:add'), pickContent: inv('content:pick'), contentBulk: inv('content:bulk'), openSub: inv('instance:sub'),
  shotsList: inv('shots:list'), shotsDelete: inv('shots:delete'), shotsShow: inv('shots:show'), savesList: inv('saves:list'), savesDelete: inv('saves:delete'),
  pathFor: f => { try { return webUtils.getPathForFile(f); } catch { return ''; } },
  contentCheck: inv('content:check'), contentUpdate: inv('content:update'), pickJava: inv('dialog:java'), detectJava: inv('java:detect'), backupWorld: inv('saves:backup'),
  focusWindow: inv('ui:focus'), loaderVersions: inv('loader:versions'), defaultDir: inv('dir:default'), pickDir: inv('dir:pick'), news: inv('news:get'), art: inv('art:get'), splashStatus: send('splash:status'), splashDone: send('splash:done'), importPack: inv('pack:import'), discordStatus: inv('discord:status'), play: inv('game:play'), stop: inv('game:stop'), restart: inv('app:restart'), appInfo: inv('app:info'), updateCheck: inv('update:check'), updateInstall: inv('update:install'),
  accInfo: inv('acct:info'), accSkin: inv('acct:skin'), accSkinReset: inv('acct:skin:reset'), accCape: inv('acct:cape'), accImport: inv('acct:import'),
  addOffline: inv('account:offline'), msLogin: inv('account:ms'), useAccount: inv('account:use'), removeAccount: inv('account:remove'),
  on: (ch, cb) => { if (['log', 'accounts', 'toast', 'game', 'progress'].includes(ch)) ipcRenderer.on(ch, (_, v) => cb(v)); }
});
