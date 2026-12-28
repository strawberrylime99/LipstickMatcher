import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = 'src/routes/blog/';
const normalize = s => s.toLowerCase().replace(/-20\d{6}(?:-\d+)?$/, '').replace(/[^a-z0-9]/g, '');
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

export function check({files, source, existing, rejected, graphic}) {
  const md = files.find(f => f.endsWith('.md'));
  const slug = md?.match(/^src\/routes\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/)?.[1];
  requireThat(slug && !/-20\d{6}(?:-\d+)?$/.test(slug), 'Use one stable, undated slug');
  const image = '/blog/' + slug + '.svg';
  requireThat(files.length === 2 && files.includes('static' + image), 'Add only the article and matching SVG');
  requireThat(![...existing, ...rejected].some(s => normalize(s) === normalize(slug)), 'Existing or rejected topic');
  const [,header,body] = source.replaceAll('\r','').match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/) ?? [];
  requireThat(header, 'Missing front matter');
  const meta = {};
  for (const line of header.split('\n')) {
    const [,key,value] = line.match(/^(title|description|date|tags): (.+)$/) ?? [];
    requireThat(key && !(key in meta), 'Unexpected metadata field');
    meta[key] = key === 'date' ? value : JSON.parse(value);
  }
  for (const key of ['title','description']) {
    requireThat(typeof meta[key] === 'string' && meta[key].trim(), 'Missing ' + key);
  }
  requireThat(Array.isArray(meta.tags) && meta.tags.length && meta.tags.every(t => typeof t === 'string' && t.trim()), 'Add tags');
  requireThat(/^\d{4}-\d{2}-\d{2}$/.test(meta.date) && new Date(meta.date).toISOString().startsWith(meta.date), 'Invalid date');
  requireThat(!/[<>{}]/.test(source) && !/^(?:import |export |# )/m.test(body), 'Use plain Markdown without executable markup or a second H1');
  const links = [...body.matchAll(/(!?)\[([^\]\n]+)\]\(([^)]+)\)/g)];
  requireThat(links.some(([,img,alt,url]) => img && alt.trim() && url === image), 'Embed illustration with alt text');
  const urls = links.filter(m => !m[1]).map(m => m[3]);
  requireThat(urls.includes('/'), 'Link the matcher');
  const related = urls.filter(u => u.startsWith('/blog/'));
  requireThat(related.length && related.every(u => existing.includes(u.slice(6))), 'Link existing guides only');
  requireThat(urls.every(u => u === '/' || u === '/how-its-matched' || related.includes(u) || /^https:\/\/[^\s]+$/.test(u)), 'Unexpected link');
  requireThat(new Set(urls.filter(u => u.startsWith('https://'))).size >= 2, 'Cite two distinct sources');
  requireThat(/^<svg\s/.test(graphic.trim()) && graphic.includes('viewBox=') && graphic.includes('<title>') &&
    !/<(?!\/?(?:svg|title|desc|g|rect|path|circle|line|text|tspan|ellipse|polyline|polygon)\b)|\bon\w+\s*=|href|url\s*\(|style\s*=/i.test(graphic),
    'Use a standalone labelled SVG with simple shapes');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  requireThat(/^[a-f0-9]{40}$/.test(base), 'Supply the base commit SHA');
  const diff = flags => execFileSync('git', ['diff','--no-renames','--name-only','-z',...flags,base,'HEAD'], {encoding:'utf8'}).split('\0').filter(Boolean);
  requireThat(!diff(['--diff-filter=a']).length, 'Only new files allowed');
  const files = diff([]);
  requireThat(files.length === 2 && files.every(f => lstatSync(f).isFile()), 'Expected two ordinary files');
  const read = suffix => readFileSync(files.find(f => f.endsWith(suffix)), 'utf8');
  const existing = readdirSync(dir).filter(f => f.endsWith('.md') && !files.includes(dir+f)).map(f => f.slice(0,-3));
  const rejected = JSON.parse(readFileSync('content/automation-topics.json','utf8')).rejectedSlugs ?? [];
  check({files, source:read('.md'), graphic:read('.svg'), existing, rejected});
  console.log('Article structure passed. Review sources, recommendations and preview before merging.');
}
