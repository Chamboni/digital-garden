# Chloe-Amelie Garden

A digital garden: every **node** is an idea, drawn as a dandelion. **Branches** are the connected
thoughts, files and links that grow out of it (and branches can fork into sub-branches). Each branch's
line shows how grown it is — **bloomed** (solid), **budding** (dashed), **fresh** (dotted) — and
**threads** connect related entries across clusters.

The dandelions lay themselves out from the data, so adding entries is all it takes to make them grow.

## How it fits together

```
content/entries/*.json   one file per entry — what the CMS writes
build.py                 compiles them into data/garden.json (Python, no installs)
index.html               the garden + zoomed-in dandelion (#/n/<node>)
entry.html?id=<slug>     the interior page for one entry
admin/                   Decap CMS — the "plant a seed" form, works on your phone
site.config.js           site title, philosophy blurb, comments (giscus) settings
```

### An entry

| Field | Meaning |
|---|---|
| `title` | Name of the entry |
| `parent` | **Grows from**: the node/branch it grows from. Empty = a new dandelion (node). Pick **＋ New dandelion…** to plant a new node and grow this entry from it in one save (`admin/save-hooks.js`) |
| `tags` | **Type**: any of `document link photo drawing video audio` (uploads add theirs automatically) |
| `status` | **Stage**: `fresh` · `budding` · `bloomed` |
| `planted` / `tended` | stamped automatically by the CMS on save |
| `files` | uploads, each with a type (photo, drawing, document, audio, video, link) |
| `body` | **Notes**, in Markdown |
| `related` | **Threads to**: optional related entries in other dandelions |

The CMS lives behind the fish next to "Chamcham's Place" (it links to `/admin`).

### Look and feel

- Sky colours, cloud colours and cloud settings: top of `assets/js/sky.js`.
  Preview any time of day with `?sky=morning`, `?sky=afternoon`, `?sky=evening` or `?sky=night` on the URL.
- Page colours and fonts: the top of `assets/css/garden.css`.
- Stage colours: `--fresh`, `--budding`, `--bloomed` at the top of `assets/css/garden.css`. There are two
  scales: the dark one by day (morning, afternoon) and the light one (`:root[data-scale="light"]`) by
  night. `assets/js/chrome.js` picks the scale from the time of day; keys and lists only show the current one.
- Petals: `assets/img/icons/petal.svg`, `petal-corner.svg`, `node.svg` (the head) and `stem.svg` are the Figma
  exports. Their paths live in `PETAL` / `PETAL_CORNER` / `HEAD` in `assets/js/data.js`, and `assets/js/dandelion.js` lays them out in
  square rings around the head, using the corner piece at each corner.

## Preview locally

```bash
python3 build.py && python3 -m http.server 8000
```

Then open http://localhost:8000. Re-run `python3 build.py` after editing anything in `content/entries/`.

## Put it online + tend it from anywhere

The site is hosted on **Cloudflare Workers** (free static assets). Settings live in
`wrangler.jsonc`, response headers in `_headers`, and `.assetsignore` keeps source files
(entries, the Chrome extension, this README) off the public site.

1. **Make a GitHub repo** (e.g. `digital-garden`) and push this folder to it.
2. **Deploy on Cloudflare**: Workers & Pages → Create → Import a repository → pick the repo.
   - Build command: `python3 build.py`
   - Deploy command: `npx wrangler deploy` (the default)

   Every push to `main` rebuilds. The site lives at **https://chamcham.place** (a Custom Domain on the
   Worker, registered with Cloudflare Registrar; Settings → Domains & Routes).
3. **Let the CMS log in with GitHub.** Decap needs a small OAuth service; we use the open-source
   [sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth) Worker (MIT, works with Decap):
   - Deploy it with its "Deploy to Cloudflare" button.
   - On GitHub: Settings → Developer settings → OAuth Apps → New. Homepage = your site URL,
     callback = `https://sveltia-cms-auth.<your-subdomain>.workers.dev/callback`.
   - On the auth Worker (Settings → Variables and Secrets): `GITHUB_CLIENT_ID`,
     `GITHUB_CLIENT_SECRET` (as a secret) and `ALLOWED_DOMAINS` = your site's hostname.
4. In `admin/config.yml`, set `repo:` to `your-username/digital-garden` and `base_url:` to the
   auth Worker's URL, commit, push.
5. Visit `https://<your-site>/admin` (bookmark it on your phone's home screen). Each save commits
   to GitHub, Cloudflare rebuilds, and the garden regrows in about a minute.

Uploaded photos are resized by Cloudflare Images (`images.url_transformations` in
`wrangler.jsonc`). The free plan covers 5,000 unique resizes a month; past that, pages fall back
to the original files.

## Comments

Entry pages have a comments column. To switch it on, enable Discussions on the GitHub repo, get the
IDs from https://giscus.app and paste them into `site.config.js`.
