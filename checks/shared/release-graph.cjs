const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(file, 'utf8');

function sources(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(item => {
        if (['obj', 'bin'].includes(item.name)) return [];
        const file = path.join(folder, item.name);
        return item.isDirectory() ? sources(file) : [file];
    });
}

function graph(dir, dependencies, projects) {
    const name = path.basename(dir);
    const output = path.join(dir, process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
    const manifest = suffix => JSON.parse(read(path.join(output, name + '.' + suffix + '.json')));
    const { libraries, targets, runtimeTarget } = manifest('deps');
    const self = Object.keys(libraries).find(key => key.startsWith(name + '/'));
    assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies).sort(), dependencies.sort());
    assert.deepEqual(Object.keys(libraries).map(key => key.split('/')[0]).sort(), [name, ...projects].sort());
    return manifest('staticwebassets.endpoints').Endpoints.map(e => e.Route);
}

module.exports = { sources, graph };
