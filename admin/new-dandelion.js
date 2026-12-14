// "＋ New dandelion…" in the CMS's Grows-from picker (admin/garden-picker.js).
//
// The picker stores `new-dandelion:<name>` in the entry's `parent` field. Just
// before the CMS saves the entry, this plants that dandelion as its own entry
// (the same way /plant and the Chrome extension save, through the GitHub API,
// with the GitHub login the CMS already has) and points `parent` at it.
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

// Wait until GitHub reports the new commit at the tip of the branch, so the
// CMS's own commit (made right after this) builds on top of it.
async function waitForBranch(settings, sha) {
  const url = `https://api.github.com/repos/${settings.repo}/branches/${encodeURIComponent(settings.branch)}`;
  const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${settings.token}`, 'X-GitHub-Api-Version': '2022-11-28' };
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(url, { headers, cache: 'no-store' });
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

  const node = { title, status: 'fresh', tags: [], planted: now, tended: now, body: '' };
  const res = await gh.put(`content/entries/${slug}.json`, utf8ToBase64(JSON.stringify(node, null, 2) + '\n'), `Plant “${slug}”`);
  if (res?.commit?.sha) await waitForBranch(settings, res.commit.sha);
  return data.set('parent', slug);
}

if (globalThis.CMS) {
  CMS.registerEventListener({
    name: 'preSave',
    handler: ({ entry }) => {
      const data = entry.get('data');
      // The slug this entry will be saved under, so the new dandelion can't take it.
      const selfSlug = entry.get('newRecord') ? slugify(data.get('title') || '') : entry.get('slug');
      return plantNewDandelion(data, { selfSlug });
    },
  });
}
