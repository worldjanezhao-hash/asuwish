import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, join, posix} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');
// Explicit allowlist keeps local scripts, exports and backups out of releases.
const files = [
  'index.html', 'arrival.js', 'home.js', 'home.css', 'wishes.js', 'local-experience.js', 'connection.js', 'keepsake.js',
  'gateway.js', 'players.js', 'monitor.html', 'monitor.js', 'cd-preview.webp', 'star-sticker.svg', 'pink-charm.png',
  'listening.css', 'cd.html', 'cd/boot.js', 'cd/main.js', 'cd/scene.js', 'cd/materials.js',
  'cd/model.js', 'cd/controls.js', 'cd/animation.js',
  'mp3.html', 'mp3-preview.webp', 'mp3/model.js', 'mp3/display.js', 'mp3/sleeve.js', 'mp3/red-rabbit.jpg',
  'vendor/three.module.min.js', 'vendor/three.LICENSE.txt'
];

// Browsers do not inherit the entry script's query string on nested imports.
// Hash dependencies first so a changed model also refreshes main.js and boot.js.
const built = new Map();
function build(file) {
  if (built.has(file)) return built.get(file);
  if (!files.includes(file)) throw new Error('资源未列入同步清单 ' + file);
  let source = readFileSync(join(root, file === 'wishes.js' ? 'wish-extension' : 'wish-site', file));
  const page = file === 'index.html' || file === 'players.js' || file === 'monitor.html';
  if (page || /^(cd|mp3)\/.*\.js$/.test(file)) {
    const refs = page
      ? /(\b(?:src|href)=["'])([\w./-]+\.(?:js|css|webp|svg|png|jpg))(?:\?v=[\w.-]+)?(?=["'])/g
      : /((?:\bfrom\s+|\b(?:import|new URL)\s*\(\s*)["'])(\.{1,2}\/[\w./-]+\.(?:js|jpg|svg))(?:\?v=[\w.-]+)?(?=["'])/g;
    source = Buffer.from(source.toString().replace(refs, (_, prefix, path) => {
      const dependency = build(posix.join(posix.dirname(file), path));
      return prefix + path + '?v=' + dependency.version;
    }));
  }
  const version = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const result = {source, version};
  built.set(file, result);
  return result;
}

for (const file of files) {
  // All public entry URLs must boot the same document, without a redirect.
  const alias = file === 'cd.html' || file === 'mp3.html';
  const {source} = build(alias ? 'index.html' : file);
  for (const dir of ['wish-site','docs','wish-extension']) {
    const target = join(root, dir, file);
    if (existsSync(target) && readFileSync(target).equals(source)) continue;
    if (check) {
      console.error('页面未同步', dir, file);
      process.exitCode = 1;
      continue;
    }
    mkdirSync(dirname(target), {recursive:true});
    writeFileSync(target, source);
  }
}
if (!process.exitCode) console.log(check ? '三个入口资源一致' : '已生成 docs 和扩展内置页面');
