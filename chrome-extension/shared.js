// Settings + GitHub helpers shared by the popup and the settings page.

export const DEFAULTS = {
  repo: 'Chamboni/digital-garden',
  branch: 'main',
  site: 'https://digital-garden.wizard-cham-cham.workers.dev',
  token: '',
};

// chrome.storage.local keeps the token on this computer only (it isn't synced).
// Outside the extension (previewing popup.html in a normal tab) fall back to localStorage.
const store = globalThis.chrome?.storage?.local;

export async function getSettings() {
  if (store) return { ...DEFAULTS, ...(await store.get(Object.keys(DEFAULTS))) };
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('garden-settings') || '{}') }; } catch { return { ...DEFAULTS }; }
}

export async function saveSettings(values) {
  if (store) return store.set(values);
  try { localStorage.setItem('garden-settings', JSON.stringify({ ...(await getSettings()), ...values })); } catch {}
}

export async function remember(key, value) {
  if (store) return store.set({ [key]: value });
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export async function recall(key) {
  if (store) return (await store.get(key))[key];
  try { return JSON.parse(localStorage.getItem(key)); } catch { return undefined; }
}

export function github(settings) {
  const base = `https://api.github.com/repos/${settings.repo}`;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${settings.token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  async function call(path, init = {}) {
    const res = await fetch(base + path, { ...init, headers: { ...headers, ...(init.headers || {}) } });
    if (!res.ok) {
      let msg = `${res.status}`;
      try { msg = (await res.json()).message || msg; } catch {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  return {
    repoInfo: () => call(''),
    async exists(path) {
      try { await call(`/contents/${path}?ref=${settings.branch}`); return true; }
      catch (e) { if (e.status === 404) return false; throw e; }
    },
    put(path, base64, message) {
      return call(`/contents/${path}`, {
        method: 'PUT',
        body: JSON.stringify({ message, content: base64, branch: settings.branch }),
      });
    },
  };
}

export function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// Same shape of slug the CMS makes: "Toronto font (?)" -> "toronto-font".
export function slugify(title) {
  return title
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '') || 'seed';
}

// Stage colours for the stage pills, in the scale for the time of day: the dark
// scale by day (5:00–17:00), the light scale by night. Same values and hours as
// the site (assets/css/garden.css, assets/js/sky.js).
export const STAGE_COLOURS = {
  dark: { fresh: '#f4a30e', budding: '#eb8b8b', bloomed: '#ffffff' },
  light: { fresh: '#ffdd55', budding: '#fcff9c', bloomed: '#ffffff' },
};
export function stageScale(date = new Date()) {
  const h = date.getHours();
  return h >= 5 && h < 17 ? 'dark' : 'light';
}

// The petal from the Figma file (assets/img/icons/petal.svg), filled with a stage colour.
export function petalIcon(status) {
  const fill = STAGE_COLOURS[stageScale()][status];
  return `<svg class="petal-icon" viewBox="0 0 9 14" width="9" height="14" aria-hidden="true">` +
    `<path d="M7 2H8V4H9V9H8V12H7V14H2V12H1V9H0V4H1V2H2V0H7V2Z" fill="${fill}" stroke="#b3b792" stroke-width="1.5" paint-order="stroke" vector-effect="non-scaling-stroke"/></svg>`;
}
