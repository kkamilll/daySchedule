// Usage: npm run build:demo [-- output-folder]
// Builds the static demo: the interface from public/ and the API routes bundled to run in the browser.
const fs = require('fs');
const path = require('path');
const { CSP } = require('../src/security');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
const REPO_URL = 'https://github.com/kkamilll/daySchedule';

// Modules that need Node.js are replaced with their browser versions
const REPLACED = { 'src/security.js': 'demo/security.js', 'src/live.js': 'demo/live.js' };

function bundle(entry) {
  const modules = new Map();
  const add = (file) => {
    const id = path.relative(ROOT, file).replaceAll('\\', '/');
    if (REPLACED[id]) return add(path.join(ROOT, REPLACED[id]));
    if (modules.has(id)) return id;
    modules.set(id, '');
    const code = fs.readFileSync(file, 'utf8').replace(/require\('([^']+)'\)/g, (_, name) => {
      if (!name.startsWith('.')) throw new Error(`${id} needs "${name}", which is not available in the browser`);
      return `require('${add(require.resolve(path.resolve(path.dirname(file), name)))}')`;
    });
    modules.set(id, code);
    return id;
  };
  const start = add(path.join(ROOT, entry));
  const bodies = [...modules].map(([id, code]) => `'${id}': (module, require) => {\n${code}\n}`);
  return `(() => {
const modules = {\n${bodies.join(',\n')}\n};
const loaded = {};
function load(id) {
  if (!loaded[id]) {
    loaded[id] = { exports: {} };
    modules[id](loaded[id], load);
  }
  return loaded[id].exports;
}
load('${start}');
})();\n`;
}

function insert(html, marker, addition) {
  if (html.split(marker).length !== 2) throw new Error(`Expected exactly one ${marker} in index.html`);
  return html.replace(marker, addition);
}

function buildPage() {
  // frame-ancestors works only as a header, and the demo never talks to a server
  const csp = CSP.replace("connect-src 'self'", "connect-src 'none'").replace(/ frame-ancestors [^;]+;/, '');
  const note = `<p class="demo-note">Demo with sample data. Changes stay in this tab and disappear after a reload. <a href="${REPO_URL}">Source code</a></p>`;
  let html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  html = insert(html, '<meta charset="UTF-8">', `<meta charset="UTF-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`);
  html = insert(html, '</head>', '  <link rel="stylesheet" href="demo.css">\n</head>');
  html = insert(html, '<div class="workspace">', `<div class="workspace">\n      ${note}`);
  return insert(html, '<script src="app.js">', '<script src="demo.js"></script>\n  <script src="app.js">');
}

const page = buildPage();
const script = bundle('demo/main.js');
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'demo/demo.css'), path.join(OUT, 'demo.css'));
fs.writeFileSync(path.join(OUT, 'index.html'), page);
fs.writeFileSync(path.join(OUT, 'demo.js'), script);
console.log(`Demo built in ${OUT}`);
