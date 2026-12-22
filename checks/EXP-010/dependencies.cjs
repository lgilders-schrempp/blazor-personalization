// Check the Release graph even when a particular page never fetches an asset.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-010');
const output = path.join(app, process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const read = file => fs.readFileSync(file, 'utf8');
const readManifest = suffix => JSON.parse(read(path.join(output, 'EXP-010.' + suffix + '.json')));
const { libraries, targets, runtimeTarget } = readManifest('deps');
const projects = Object.keys(libraries).filter(key => libraries[key].type === 'project');
const framework = 'Sivas.Personalization.Blazor';
assert.deepEqual(projects.map(key => key.split('/')[0]).sort(),
    ['EXP-010', framework, 'Sivas.Personalization.Core']);
const self = projects.find(key => key.startsWith('EXP-010/'));
assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies).sort(), ['Radzen.Blazor', framework]);
const scripts = readManifest('staticwebassets.endpoints').Endpoints.map(e => e.Route);
assert.ok(scripts.includes('_content/Radzen.Blazor/Radzen.Blazor.js'));
assert.ok(!scripts.some(p => /Configurator|Sivas\.Personalization\.Radzen|PopupActions|DateInput|EXP-009/i.test(p)));

const project = read(path.join(app, 'EXP-010.csproj'));
for (const name of ['TrialDate', 'TrialList']) {
    assert.ok(project.includes('../EXP-009/Components/' + name + '.razor'));
    assert.doesNotMatch(read(path.join(app, '../EXP-009/Components/' + name + '.razor')),
        /LayoutReadiness|JSInterop|JSRuntime|BeginChange|OnAfterRender/);
}

function sources(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(item => {
        if (['obj', 'bin'].includes(item.name)) return [];
        const file = path.join(folder, item.name);
        return item.isDirectory() ? sources(file) : [file];
    });
}
for (const file of sources(app)) {
    assert.doesNotMatch(file, /\.(m?js|ts)$/);
    if (/\.(cs|razor)$/.test(file))
        assert.doesNotMatch(read(file), /JSRuntime|JSInterop|\.closePopup|aria-haspopup|PopupActions/);
}
const blazor = path.join(repo, 'src', framework);
for (const file of sources(blazor).filter(p => /\.(cs|razor|js)$/.test(p)))
    assert.doesNotMatch(read(file), /Radzen|ReviewReadiness|ShipmentForm|TrialDate|TrialList|aria-haspopup/i);
for (const library of ['Core', 'Configurator', 'Radzen']) {
    for (const file of sources(path.join(repo, 'src/Sivas.Personalization.' + library))
        .filter(p => /\.(cs|razor|js)$/.test(p)))
        assert.doesNotMatch(read(file), /ILayoutReadiness|ReviewReadiness/);
}
console.log('Passed EXP-010 isolated host, trial editor reuse and readiness boundaries');
for (const file of ['EditorHold.razor', 'ReviewReadiness.cs', 'ILayoutReadiness.cs', 'SivasForm.Delivery.cs']) {
    const dir = /^(ILayout|Sivas)/.test(file) ? path.join(repo, 'experiments/Mvp01', framework) : path.join(app, 'Components');
    console.log(file, read(path.join(dir, file)).split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines');
}
