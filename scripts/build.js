#!/usr/bin/env node
// Builds dist/Planner_US.html and dist/Planner_Canada.html from src/, and dist/Help.html from docs/help/ (docs/architecture/help.md).
//   node scripts/build.js              build once into dist/
//   node scripts/build.js --watch      rebuild the planners whenever anything under src/ changes, the help whenever docs/help/ does
//   node scripts/build.js --no-help    the planners only (the help runs its example plans, about 5 seconds)
//   node scripts/build.js --sourcemap  inline a source map (development; `npm run dev` uses it)
//   node scripts/build.js --minify     minify the script (not the default)
//   node scripts/build.js --out DIR    write into DIR instead of dist/
//   (shared code imports country code as '#country/<name>'; the build passes the planner's name as the esbuild condition)
const fs = require('fs');
const path = require('path');
const { assembleHtml } = require('./lib/assemble-html');
const { updatedOn } = require('./lib/build-info');
const { landingExample } = require('./lib/landing-example');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const outIdx = args.indexOf('--out');
const outDir = path.resolve(root, outIdx >= 0 ? args[outIdx + 1] : 'dist');

const PLANNERS = [
  { dir: 'us', file: 'Planner_US.html' },
  { dir: 'canada', file: 'Planner_Canada.html' },
];
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

// Inlines every url(<...>fonts/<name>.woff2) of a stylesheet or page as a data: URI: the built files load nothing.
const inlineFonts = (text) =>
  text.replace(/url\((?:[\w./-]*\/)?fonts\/([\w-]+\.woff2)\)/g, (_, name) =>
    `url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src', 'shared', 'styles', 'fonts', name)).toString('base64')})`);

// A classic (non-module) IIFE so the result runs from file:// in every browser.
async function bundleJs(entry, country) {
  const { build } = require('esbuild');
  const result = await build({
    entryPoints: [entry],
    outfile: path.join(outDir, 'main.js'), // never written (write: false); esbuild wants a name
    bundle: true,
    write: false,
    format: 'iife',
    target: 'esnext',
    conditions: [country],
    charset: 'utf8',
    banner: { js: '"use strict";' },
    minify: flag('--minify'),
    sourcemap: flag('--sourcemap') ? 'inline' : false,
    logLevel: 'warning',
  });
  return result.outputFiles[0].text;
}

// The shared HTML partials (src/shared/partials/<name>.html), keyed by name.
function readPartials() {
  const dir = path.join(root, 'src', 'shared', 'partials');
  return Object.fromEntries(
    fs.readdirSync(dir).filter((f) => f.endsWith('.html')).map((f) => [f.replace(/\.html$/, ''), read(path.join(dir, f))]),
  );
}

async function buildAll() {
  fs.mkdirSync(outDir, { recursive: true });
  const css = inlineFonts(read(path.join(root, 'src', 'shared', 'styles', 'styles.css')));
  const partials = readPartials(), updated = updatedOn();
  for (const { dir, file } of PLANNERS) {
    const src = path.join(root, 'src', dir);
    const html = assembleHtml({
      shell: read(path.join(src, 'index.html')),
      css,
      partials,
      updated,
      js: await bundleJs(path.join(src, 'main.js'), dir),
    });
    fs.writeFileSync(path.join(outDir, file), html);
  }
  const landing = inlineFonts(read(path.join(root, 'index.html')));
  const example = JSON.stringify(await landingExample());
  if (landing.split('{{example}}').length !== 2) throw new Error('index.html must hold {{example}} exactly once');
  if (landing.split('{{updated}}').length !== 2) throw new Error('index.html must hold {{updated}} exactly once');
  fs.writeFileSync(path.join(outDir, 'index.html'), landing.replace('{{updated}}', updated ? `Last updated ${updated}. ` : '').replace('{{example}}', () => example));
  console.log(`built ${PLANNERS.length} planners into ${path.relative(root, outDir) || '.'}`);
}

// The help is written even when its text has a problem (a dead link, an example that no longer matches): the message says which, and
// tests/help_content.js fails on it.
async function buildHelpFile() {
  if (flag('--no-help')) return;
  const { buildHelp } = require('./lib/help');
  const { model, html } = await buildHelp();
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'Help.html'), html);
  console.log(`built Help.html${model.problems.length ? `, with ${model.problems.length} problems:\n  ${model.problems.join('\n  ')}` : ''}`);
}

if (flag('--watch')) {
  const watch = (dir, job) => {
    let timer = null;
    const run = () => job().catch((err) => console.error(err.message));
    fs.watch(path.join(root, dir), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(run, 50);
    });
    return run();
  };
  watch('src', buildAll).then(() => watch(path.join('docs', 'help'), buildHelpFile));
} else {
  buildAll().then(buildHelpFile).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
