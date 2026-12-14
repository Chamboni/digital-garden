// What happens just before the CMS saves an entry (on top of the date stamps in
// admin/index.html):
//
// 1. "＋ New dandelion…" in the Grows-from picker (admin/garden-picker.js) stores
//    `new-dandelion:<name>` in `parent`. We plant that dandelion as its own entry
//    (the same way /plant and the Chrome extension save, through the GitHub API,
//    with the GitHub login the CMS already has) and point `parent` at it.
//
// 2. We fill in the hidden `node` field: the dandelion this entry belongs to
//    (itself, if it is one). The CMS list can then group and sort by dandelion.
import { DEFAULTS, github, utf8ToBase64, slugify } from '../chrome-extension/shared.js';

const NEW = 'new-dandelion:';

// Decap keeps the signed-in GitHub user (and its token) in localStorage.
function cmsToken() {
  for (const key of ['decap-cms-user', 'netlify-cms-user']) {
    try {
      const user = JSON.parse(localStorage.getItem(key) || 'null');
      if (user && user.token) return user.token;
    } catch {}
  }
  return null;
}

function apiHeaders(token) {
  return { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
}

// Wait until GitHub reports the new commit at the tip of the branch, so the
// CMS's own commit (made right after this) builds on top of it.
async function waitForBranch(settings, sha) {
  const url = `https://api.github.com/repos/${settings.repo}/branches/${encodeURIComponent(settings.branch)}`;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(url, { headers: apiHeaders(settings.token), cache: 'no-store' });
      if (res.ok && (await res.json()).commit?.sha === sha) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
}

export async function plantNewDandelion(data, { now = new Date().toISOString(), selfSlug = null } = {}) {
  const parent = data.get('parent');
  if (typeof parent !== 'string' || !parent.startsWith(NEW)) return data;

  const title = parent.slice(NEW.length).trim();
  if (!title) throw new Error('Give the new dandelion a name.');
  const token = cmsToken();
  if (!token) throw new Error('Not signed in to GitHub. Log out of the CMS and back in, then save again.');

  const settings = { ...DEFAULTS, token };
  const gh = github(settings);
  const base = slugify(title);
  let slug = base;
  for (let n = 2; slug === selfSlug || (await gh.exists(`content/entries/${slug}.json`)); n++) slug = `${base}-${n}`;

  const node = { title, node: slug, status: 'fresh', tags: [], planted: now, tended: now, body: '' };
  const res = await gh.put(`content/entries/${slug}.json`, utf8ToBase64(JSON.stringify(node, null, 2) + '\n'), `Plant “${slug}”`);
  if (res?.commit?.sha) await waitForBranch(settings, res.commit.sha);
  return data.set('parent', slug);
}

// The parent of an entry: from the published garden, or straight from GitHub
// for anything planted since the last rebuild.
async function parentOf(id, garden) {
  if (garden.has(id)) return garden.get(id).parent || null;
  const token = cmsToken();
  if (!token) return null;
  try {
    const url = `https://api.github.com/repos/${DEFAULTS.repo}/contents/content/entries/${encodeURIComponent(id)}.json?ref=${DEFAULTS.branch}`;
    const res = await fetch(url, { headers: { ...apiHeaders(token), Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).parent || null;
  } catch { return null; }
}

let gardenPromise = null;
const loadGarden = () =>
  (gardenPromise ||= fetch('/data/garden.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : { entries: [] }))
    .then((j) => new Map((j.entries || []).map((e) => [e.id, e])))
    .catch(() => new Map()));

// Follow "grows from" up to the dandelion at the top.
export async function dandelionOf(parent, selfSlug, garden) {
  if (!parent) return selfSlug; // no parent: this entry is a dandelion
  let id = parent;
  const seen = new Set([selfSlug]);
  for (;;) {
    if (seen.has(id)) return parent; // a loop: give up gracefully
    seen.add(id);
    const up = await parentOf(id, garden);
    if (!up) return id;
    id = up;
  }
}

if (globalThis.CMS) {
  CMS.registerEventListener({
    name: 'preSave',
    handler: async ({ entry }) => {
      // The slug this entry will be saved under.
      const selfSlug = entry.get('newRecord') ? slugify(entry.get('data').get('title') || '') : entry.get('slug');
      let data = await plantNewDandelion(entry.get('data'), { selfSlug });
      const node = await dandelionOf(data.get('parent') || '', selfSlug, await loadGarden());
      return data.set('node', node);
    },
  });
}
