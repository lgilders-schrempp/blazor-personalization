// Check the compiled optional editor as well as what the browser actually loads.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const repo = path.join(__dirname, '../..');
const name = 'EXP-009.Configurator';
const folder = path.join(repo, 'experiments', name);
const output = path.join(process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const read = file => fs.readFileSync(file, 'utf8');
const readJson = file => JSON.parse(read(file));
const { libraries, targets, runtimeTarget } = readJson(path.join(folder, output, name + '.deps.json'));
const projects = Object.keys(libraries).filter(key => libraries[key].type === 'project');
const framework = ['Core', 'Blazor', 'Configurator'].map(suffix => 'Sivas.Personalization.' + suffix);
assert.deepEqual(projects.map(key => key.split('/')[0]).sort(), [...framework, name].sort());
const self = projects.find(key => key.startsWith(name + '/'));
assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies), [framework[2]]);
assert.ok(!Object.keys(libraries).some(key => /Radzen/i.test(key)));

function sources(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => {
        if (['obj', 'bin'].includes(item.name)) return [];
        const file = path.join(dir, item.name);
        return item.isDirectory() ? sources(file) :
            /\.(?:css|cs|razor|m?js|ts|csproj)$/.test(file) ? [file] : [];
    });
}

const optional = sources(folder);
const host = path.join(repo, 'experiments/EXP-009');
assert.deepEqual(optional.filter(file => file.endsWith('.js')), [path.join(folder, 'PopupActions.razor.js')]);
for (const file of optional) {
    assert.doesNotMatch(read(file),
        /Radzen|\brz-|DateInput|DatePicker|DropDown|\.closePopup|\.destroyPopup|data-sivas-business|data-sivas-unsettled|\.sivas-form-header/i);
}
for (const file of sources(host)) {
    assert.doesNotMatch(file, /\.(?:m?js|ts)$/);
    if (/Trial\w+\.razor/.test(file))
        assert.doesNotMatch(read(file), /JSInterop|JSRuntime|OnAfterRender|PopupActions|Configurator|BeginAttachment|BeginChange/);
}
for (const library of framework.slice(0, 2)) {
    for (const file of sources(path.join(repo, 'src', library)))
        assert.doesNotMatch(read(file), /PopupActions|aria-haspopup|EXP-009|\.closePopup|\.destroyPopup/i);
}

const routes = readJson(path.join(host, output, 'EXP-009.staticwebassets.endpoints.json')).Endpoints;
assert.ok(routes.some(e => e.Route === '_content/' + name + '/PopupActions.razor.js'));
console.log('Passed isolated configurator graph, asset and source boundaries');

// Count nonblank lines including comments. Transfer sizes are indicative only.
for (const [label, dir, file] of [
    ['Baseline', path.join(repo, 'experiments/Mvp01/Sivas.Personalization.Radzen'), 'DateInput.razor'],
    ['Generic', folder, 'PopupActions.razor']
]) {
    const lines = text => text.split(/\r?\n/).filter(line => line.trim()).length;
    const script = read(path.join(dir, file + '.js'));
    console.log(label, { razor: lines(read(path.join(dir, file))), js: lines(script),
        bytes: Buffer.byteLength(script), gzip: gzipSync(script).length });
}
