const PREFIX = 'blockcraft:';
const SETTINGS_KEY = 'blockcraft:settings';
const WORLD_LIST_KEY = 'blockcraft:worlds';

function safeParse(str, fallback) {
  if (str == null) return fallback;
  try { const v = JSON.parse(str); return v == null ? fallback : v; } catch { return fallback; }
}

export const SaveSystem = {
  getSettings() {
    return safeParse(localStorage.getItem(SETTINGS_KEY), {
      renderDistance: 2,
      sensitivity: 1.0,
      musicVol: 0.5,
      sfxVol: 0.7,
      showFps: false,
      dayNight: true
    });
  },
  saveSettings(s) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
  },

  listWorlds() {
    const list = safeParse(localStorage.getItem(WORLD_LIST_KEY), []);
    return Array.isArray(list) ? list : [];
  },

  getWorldMeta(name) {
    return this.listWorlds().find(w => w.name === name) || null;
  },

  saveWorld(data) {
    try {
      const key = PREFIX + 'world:' + data.name;
      const payload = JSON.stringify(data);
      localStorage.setItem(key, payload);
      const list = this.listWorlds().filter(w => w.name !== data.name);
      list.unshift({
        name: data.name,
        seed: data.seed,
        mode: data.mode,
        savedAt: Date.now(),
        bytes: payload.length
      });
      localStorage.setItem(WORLD_LIST_KEY, JSON.stringify(list.slice(0, 12)));
      return true;
    } catch (e) {
      console.error('Save failed', e);
      return false;
    }
  },

  loadWorld(name) {
    try {
      const raw = localStorage.getItem(PREFIX + 'world:' + name);
      return raw ? safeParse(raw, null) : null;
    } catch { return null; }
  },

  deleteWorld(name) {
    localStorage.removeItem(PREFIX + 'world:' + name);
    const list = this.listWorlds().filter(w => w.name !== name);
    localStorage.setItem(WORLD_LIST_KEY, JSON.stringify(list));
  },

  hasAnyWorld() { return this.listWorlds().length > 0; }
};
