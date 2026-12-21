// Copy only the pinned browser graph. Rewrite bare module names for native ESM
// without requiring a second package manager, a bundler or a CDN.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const output = fileURLToPath(new URL('./wwwroot/vendor/', import.meta.url));
mkdirSync(output, { recursive: true });
const copied = new Map();

function browserModule(name, parent = import.meta.url) {
    if (copied.has(name)) return copied.get(name);
    const file = name.replace(/^@/, '').replaceAll('/', '-') + '.js';
    copied.set(name, file);
    const entry = createRequire(parent).resolve(name);
    let root = dirname(entry);
    while (!existsSync(join(root, 'package.json'))) {
        if (dirname(root) === root) throw Error('Missing package for ' + name);
        root = dirname(root);
    }
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const subpath = '.' + name.slice(pkg.name.length);
    const src = name === 'interactjs' ? 'dist/interact.min.js' :
        pkg.exports?.[subpath]?.import?.default ?? pkg.exports?.[subpath]?.import ?? pkg.module;
    if (typeof src !== 'string') throw Error('Missing browser entry for ' + name);
    const path = resolve(root, src);
    const code = readFileSync(path, 'utf8')
        .replace(/^\/\/# sourceMappingURL=.*$/gm, '')
        .replace(/(\bfrom\s+|^import\s+)(['"])([\w@][\w@/.-]*)\2/gm,
            (_, prefix, quote, dep) => prefix + quote + './' + browserModule(dep, path) + quote);
    writeFileSync(join(output, file), code);
    const license = ['LICENSE', 'LICENSE.txt', 'LICENSE.md'].find(f => existsSync(join(root, f)));
    if (!license) throw Error('Missing license for ' + name);
    writeFileSync(join(output, file + '.license.txt'), readFileSync(join(root, license)));
    console.log(file, pkg.version);
    return file;
}

browserModule('interactjs');
browserModule('@dnd-kit/dom');
