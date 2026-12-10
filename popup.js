'use strict';

const styleGroup = document.getElementById('style-group');
const accentGroup = document.getElementById('accent-group');
const displayGroup = document.getElementById('display-group');
const folderTagsInput = document.getElementById('show-folder-tags');
const enableStarredInput = document.getElementById('enable-starred');
const languageGroup = document.getElementById('language');
const statusEl = document.getElementById('status');
const version = globalThis.chrome?.runtime?.getManifest?.().version;
if (version) document.getElementById('version-tag').textContent = `v${version}`;

const RETRO_ACCENTS = ['paper', 'mac', 'amber'];
const MODERN_ACCENTS = ['mono', 'blue', 'indigo'];
const SETTINGS_CACHE_KEY = 'gbm:settings:v1';
const SETTING_KEYS = [
  'language',
  'uiStyle',
  'uiAccent',
  'retroAccent',
  'modernAccent',
  'showFolderTags',
  'enableStarred',
  'starredCollapsed',
  'settingsUpdatedAt'
];

let saved = {
  language: 'zh-CN',
  uiStyle: 'retro',
  retroAccent: 'paper',
  modernAccent: 'mono',
  showFolderTags: false,
  enableStarred: false,
  starredCollapsed: false,
  settingsUpdatedAt: 0
};
let saveQueue = Promise.resolve();

function activeAccent(settings = saved) {
  return settings.uiStyle === 'modern' ? settings.modernAccent : settings.retroAccent;
}

function hasStoredSettings(raw) {
  return Boolean(raw && typeof raw === 'object' && SETTING_KEYS.some((key) => raw[key] !== undefined));
}

function normalizeSettings(raw = {}) {
  const uiStyle = raw.uiStyle === 'modern' ? 'modern' : 'retro';
  const retroAccent = RETRO_ACCENTS.includes(raw.retroAccent)
    ? raw.retroAccent
    : (RETRO_ACCENTS.includes(raw.uiAccent) ? raw.uiAccent : 'paper');
  const modernAccent = MODERN_ACCENTS.includes(raw.modernAccent)
    ? raw.modernAccent
    : (MODERN_ACCENTS.includes(raw.uiAccent) ? raw.uiAccent : 'mono');
  return {
    language: raw.language === 'en' ? 'en' : 'zh-CN',
    uiStyle,
    retroAccent,
    modernAccent,
    showFolderTags: Boolean(raw.showFolderTags),
    enableStarred: Boolean(raw.enableStarred),
    starredCollapsed: Boolean(raw.starredCollapsed),
    settingsUpdatedAt: Number.isFinite(raw.settingsUpdatedAt) ? raw.settingsUpdatedAt : 0
  };
}

function serializeSettings(settings) {
  return {
    language: settings.language,
    uiStyle: settings.uiStyle,
    uiAccent: activeAccent(settings),
    retroAccent: settings.retroAccent,
    modernAccent: settings.modernAccent,
    showFolderTags: settings.showFolderTags,
    enableStarred: settings.enableStarred,
    starredCollapsed: settings.starredCollapsed,
    settingsUpdatedAt: settings.settingsUpdatedAt
  };
}

function readLocalCache() {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return hasStoredSettings(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalCache(settings) {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(serializeSettings(settings)));
  } catch {
    // 忽略受限环境下的 localStorage 写入失败。
  }
}

async function readStorageArea(area) {
  if (!area?.get) return null;
  try {
    const data = await area.get(SETTING_KEYS);
    return hasStoredSettings(data) ? data : null;
  } catch {
    return null;
  }
}

async function writeStorageArea(area, payload) {
  if (!area?.set) return false;
  try {
    await area.set(payload);
    return true;
  } catch {
    return false;
  }
}

function pickAuthoritativeSettings(localData, syncData, cacheData) {
  const localTs = Number.isFinite(localData?.settingsUpdatedAt) ? localData.settingsUpdatedAt : 0;
  const syncTs = Number.isFinite(syncData?.settingsUpdatedAt) ? syncData.settingsUpdatedAt : 0;
  if (localData && syncData) {
    if (syncTs > localTs) {
      return { source: 'sync', raw: { ...localData, ...syncData } };
    }
    return { source: 'local', raw: { ...syncData, ...localData } };
  }
  if (localData) return { source: 'local', raw: localData };
  if (syncData) return { source: 'sync', raw: syncData };
  if (cacheData) return { source: 'cache', raw: cacheData };
  return { source: 'default', raw: {} };
}

function setControlsDisabled(disabled) {
  styleGroup.disabled = disabled;
  accentGroup.disabled = disabled;
  displayGroup.disabled = disabled;
  languageGroup.disabled = disabled;
}

function render() {
  const en = saved.language === 'en';
  const accent = activeAccent(saved);
  document.documentElement.lang = saved.language;
  document.documentElement.dataset.gbmStyle = saved.uiStyle;
  document.documentElement.dataset.gbmAccent = accent;

  document.getElementById('subtitle').textContent = en
    ? 'Lightweight batch organizer for ChatGPT'
    : 'ChatGPT 轻量批量整理助手';
  document.getElementById('style-title').textContent = en ? 'Interface mode' : '界面模式';
  document.getElementById('style-retro-label').textContent = en ? 'Retro' : '复古模式';
  document.getElementById('style-retro-sub').textContent = en ? 'Vintage' : 'Retro';
  document.getElementById('style-modern-label').textContent = en ? 'Modern' : '现代模式';
  document.getElementById('style-modern-sub').textContent = en ? 'Glass UI' : 'Modern';

  document.getElementById('accent-title').textContent = saved.uiStyle === 'retro'
    ? (en ? 'Retro palette' : '复古配色')
    : (en ? 'Modern palette' : '现代配色');

  document.getElementById('accent-paper-label').textContent = en ? 'Paper' : '纸墨档案';
  document.getElementById('accent-mac-label').textContent = en ? 'Retro Mac' : '经典桌面';
  document.getElementById('accent-amber-label').textContent = en ? 'Amber' : '琥珀仪器';

  document.getElementById('accent-mono-label').textContent = en ? 'Mono' : '极简黑白';
  document.getElementById('accent-blue-label').textContent = en ? 'Tech Blue' : '科技蓝';
  document.getElementById('accent-indigo-label').textContent = en ? 'Indigo' : '静谧紫';

  document.getElementById('display-title').textContent = en ? 'Features' : '功能选项';
  document.getElementById('folder-tags-label').textContent = en ? 'Show tags in folders' : '文件夹内显示标签';
  document.getElementById('folder-tags-sub').textContent = en
    ? 'Also show tags inside expanded projects'
    : '项目目录展开后的子对话也显示标签';
  document.getElementById('starred-label').textContent = en ? 'Enable starred chats' : '开启标星功能';
  document.getElementById('starred-sub').textContent = en
    ? 'Star chats inline with a Starred section at top'
    : '对话行添加星标并在侧栏顶部展示已标星';

  document.getElementById('language-title').textContent = en ? 'Interface language' : '界面语言';

  styleGroup.querySelector(`input[value="${saved.uiStyle}"]`).checked = true;
  accentGroup.querySelector(`input[name="retroAccent"][value="${saved.retroAccent}"]`).checked = true;
  accentGroup.querySelector(`input[name="modernAccent"][value="${saved.modernAccent}"]`).checked = true;
  folderTagsInput.checked = saved.showFolderTags;
  enableStarredInput.checked = saved.enableStarred;
  languageGroup.querySelector(`input[value="${saved.language}"]`).checked = true;
}

async function applyToCurrentTab(settings) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return false;
    const result = await chrome.tabs.sendMessage(tab.id, {
      type: 'gbm:set-settings',
      language: settings.language,
      uiStyle: settings.uiStyle,
      uiAccent: activeAccent(settings),
      retroAccent: settings.retroAccent,
      modernAccent: settings.modernAccent,
      showFolderTags: settings.showFolderTags,
      enableStarred: settings.enableStarred,
      starredCollapsed: settings.starredCollapsed,
      settingsUpdatedAt: settings.settingsUpdatedAt
    });
    return Boolean(result?.ok || result?.language === settings.language);
  } catch {
    return false;
  }
}

function handleSettingChange(patch) {
  saveQueue = saveQueue.then(async () => {
    const previous = saved;
    const next = normalizeSettings({ ...saved, ...patch, settingsUpdatedAt: Date.now() });
    const payload = serializeSettings(next);
    saved = next;
    writeLocalCache(saved);
    render();
    statusEl.textContent = '';

    const storage = globalThis.chrome?.storage;
    const [localOk, syncOk] = await Promise.all([
      writeStorageArea(storage?.local, payload),
      writeStorageArea(storage?.sync, payload)
    ]);
    if (!localOk && !syncOk && storage?.local) {
      saved = previous;
      writeLocalCache(saved);
      render();
      statusEl.textContent = saved.language === 'en'
        ? 'Could not save — try again'
        : '保存失败，请重试';
      return;
    }

    const applied = await applyToCurrentTab(saved);
    statusEl.textContent = saved.language === 'en'
      ? applied ? 'Saved and applied to this tab' : 'Saved — remembered on next open'
      : applied ? '已保存并应用到当前标签页' : '已保存，下次打开自动记忆';
  });
  return saveQueue;
}

styleGroup.addEventListener('change', ({ target }) => {
  if (target.name === 'uiStyle') void handleSettingChange({ uiStyle: target.value });
});

accentGroup.addEventListener('change', ({ target }) => {
  if (target.name === 'retroAccent') void handleSettingChange({ retroAccent: target.value });
  else if (target.name === 'modernAccent') void handleSettingChange({ modernAccent: target.value });
});

displayGroup.addEventListener('change', ({ target }) => {
  if (target.name === 'showFolderTags') void handleSettingChange({ showFolderTags: target.checked });
  else if (target.name === 'enableStarred') void handleSettingChange({ enableStarred: target.checked });
});

languageGroup.addEventListener('change', ({ target }) => {
  if (target.name === 'language') void handleSettingChange({ language: target.value });
});

async function init() {
  const cached = readLocalCache();
  if (cached) {
    saved = normalizeSettings(cached);
    render();
  }
  try {
    const storage = globalThis.chrome?.storage;
    const [localData, syncData] = await Promise.all([
      readStorageArea(storage?.local),
      readStorageArea(storage?.sync)
    ]);
    const picked = pickAuthoritativeSettings(localData, syncData, cached);
    saved = normalizeSettings(picked.raw);
    writeLocalCache(saved);
    render();
    setControlsDisabled(false);

    // 若其中一侧存储为空或过期，自动补全以保证新窗口/跨设备打开时立即恢复。
    if (picked.source !== 'default') {
      const payload = serializeSettings(saved);
      if (picked.source === 'sync' || picked.source === 'cache') {
        void writeStorageArea(storage?.local, payload);
      }
      if (picked.source === 'local' || picked.source === 'cache') {
        void writeStorageArea(storage?.sync, payload);
      }
    }

    if (storage?.onChanged) {
      storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' && area !== 'sync') return;
        const patch = {};
        let touched = false;
        for (const key of SETTING_KEYS) {
          if (changes[key]) {
            patch[key] = changes[key].newValue;
            touched = true;
          }
        }
        if (!touched) return;
        const incomingTs = Number.isFinite(patch.settingsUpdatedAt) ? patch.settingsUpdatedAt : 0;
        if (incomingTs && saved.settingsUpdatedAt && incomingTs < saved.settingsUpdatedAt) return;
        saved = normalizeSettings({ ...saved, ...patch });
        writeLocalCache(saved);
        render();
      });
    }

    if (!await applyToCurrentTab(saved)) {
      statusEl.textContent = saved.language === 'en'
        ? 'Settings remembered across windows'
        : '已记住上次设置，打开 ChatGPT 自动生效';
    }
  } catch {
    setControlsDisabled(false);
    statusEl.textContent = '无法读取设置 / Could not load settings';
  }
}

void init();
