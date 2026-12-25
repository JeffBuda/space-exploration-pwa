// The version switcher: a static page (no script, no network) listing every published bundle.
// All links are relative to `<site>/versions/`, so the page works at any repository path.

const PARTS = [
  { label: 'Game', path: '' },
  { label: 'Storybook', path: 'storybook/' },
  { label: 'PyBot IDE', path: 'pybot-ide/' },
  { label: 'PyBot docs', path: 'pybot-docs/' },
];

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const day = (iso) => (typeof iso === 'string' ? iso.slice(0, 10) : '');

/** The machine-readable list published as `versions.json`; `path` is relative to the site root. */
export function buildVersionsModel({ evergreen, dev, snapshots, generatedAt }) {
  const fromRelease = evergreen.source === 'release';
  return {
    schema: 1,
    generatedAt,
    evergreen: {
      version: evergreen.version,
      source: evergreen.source,
      sha: evergreen.sha,
      builtAt: evergreen.builtAt,
      path: '',
    },
    dev: { sha: dev.sha, builtAt: dev.builtAt, path: 'dev/' },
    releases: snapshots.map((snapshot) => ({
      version: snapshot.version,
      sha: snapshot.sha,
      releasedAt: snapshot.releasedAt ?? snapshot.builtAt,
      prerelease: snapshot.prerelease === true,
      latest: fromRelease && snapshot.version === evergreen.version,
      path: `prod/${snapshot.version}/`,
    })),
  };
}

function links(path) {
  const items = PARTS.map(
    (part) => `<a class="button" href="../${escapeHtml(path + part.path)}">${part.label}</a>`
  );
  return `<p class="links">${items.join('')}</p>`;
}

function card({ title, badges = [], meta, path }) {
  const chips = badges.map((badge) => `<span class="badge">${escapeHtml(badge)}</span>`).join('');
  return `<li class="card"><h3>${escapeHtml(title)}${chips}</h3><p class="meta">${escapeHtml(meta)}</p>${links(path)}</li>`;
}

function evergreenCard(model) {
  const { evergreen } = model;
  const short = evergreen.sha.slice(0, 7);
  if (evergreen.source === 'release') {
    const meta = `Always the newest release, built from ${short}. Your original saves live here.`;
    return card({ title: `v${evergreen.version}`, badges: ['Latest'], meta, path: '' });
  }
  const meta = `No release yet, so this follows main (${short}). Your original saves live here.`;
  return card({ title: 'Evergreen', badges: ['Follows main'], meta, path: '' });
}

function releaseCards(model) {
  return model.releases
    .map((release) =>
      card({
        title: `v${release.version}`,
        badges: [release.prerelease ? 'Prerelease' : '', release.latest ? 'Latest' : ''].filter(
          Boolean
        ),
        meta: `Released ${day(release.releasedAt)}, built from ${release.sha.slice(0, 7)}.`,
        path: release.path,
      })
    )
    .join('');
}

const STYLE = `
:root{color-scheme:dark;--bg:__BG__;--ink:#e8ecf4;--muted:#9aa4b8;--line:#ffffff1f;--card:#ffffff0f;--accent:#7dd3fc}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:46rem;margin:0 auto;padding:2rem 1rem 3rem}
h1{margin:0 0 .25rem;font-size:1.75rem}h2{margin:2rem 0 .75rem;font-size:1.1rem;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
h3{margin:0;font-size:1.1rem}
.lead,.meta,footer{color:var(--muted)}.meta{margin:.25rem 0 .75rem}
ul{list-style:none;margin:0;padding:0;display:grid;gap:.75rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:.75rem;padding:1rem}
.badge{margin-left:.5rem;padding:.1rem .5rem;border-radius:999px;border:1px solid var(--accent);color:var(--accent);font-size:.75rem;font-weight:400;vertical-align:middle}
.links{display:flex;flex-wrap:wrap;gap:.5rem;margin:0}
.button{display:inline-block;min-height:2.75rem;padding:.6rem 1rem;border:1px solid var(--line);border-radius:.5rem;color:var(--ink);text-decoration:none}
.button:first-child{background:var(--accent);border-color:var(--accent);color:#04121c;font-weight:600}
.button:hover,.button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
footer{margin-top:2rem;font-size:.9rem}a{color:var(--accent)}
`;

/** `themeColor` is the game's background (`theme_color` of its manifest), so the page matches it. */
export function renderVersionsPage(model, { themeColor }) {
  const style = STYLE.replace('__BG__', escapeHtml(themeColor));
  const released =
    model.releases.length === 0
      ? '<p class="meta">No releases yet.</p>'
      : `<ul>${releaseCards(model)}</ul>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="${escapeHtml(themeColor)}">
<title>Space Exploration: versions</title>
<style>${style}</style>
</head>
<body>
<main>
<h1>Space Exploration</h1>
<p class="lead">Pick a version. Each one is a full bundle: the game, Storybook, the PyBot IDE and the PyBot docs.</p>
<h2>Evergreen</h2>
<ul>${evergreenCard(model)}</ul>
<h2>Development</h2>
<ul>${card({ title: 'main', badges: ['Unreleased'], meta: `The newest merged code, built from ${model.dev.sha.slice(0, 7)} on ${day(model.dev.builtAt)}.`, path: model.dev.path })}</ul>
<h2>Releases</h2>
${released}
<footer>
<p>Each version keeps its own saves, so playing an older one never touches your evergreen run. The same list is published as <a href="../versions.json">versions.json</a>.</p>
</footer>
</main>
</body>
</html>
`;
}
