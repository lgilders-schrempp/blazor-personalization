// Check the Release graph even when a particular page never fetches an asset.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-012');
const output = path.join(app, process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const read = file => fs.readFileSync(file, 'utf8');
const readManifest = suffix => JSON.parse(read(path.join(output, 'EXP-012.' + suffix + '.json')));
const { libraries, targets, runtimeTarget } = readManifest('deps');
const projects = Object.keys(libraries).filter(key => libraries[key].type === 'project');
const framework = 'Sivas.Personalization.Blazor';
assert.deepEqual(projects.map(key => key.split('/')[0]).sort(),
    ['EXP-012', framework, 'Sivas.Personalization.Core']);
const self = projects.find(key => key.startsWith('EXP-012/'));
assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies).sort(), ['Radzen.Blazor', framework]);
const scripts = readManifest('staticwebassets.endpoints').Endpoints.map(e => e.Route);
assert.ok(scripts.includes('_content/Radzen.Blazor/Radzen.Blazor.js'));
assert.ok(!scripts.some(p => /Configurator|Sivas\.Personalization\.Radzen|PopupActions|DateInput|EXP-009/i.test(p)));

const project = read(path.join(app, 'EXP-012.csproj'));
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
const modulePath = 'Components/BusinessForm.razor.js';
assert.deepEqual(sources(app).filter(file => /\.(m?js|ts)$/.test(file)), [path.join(app, modulePath)]);
assert.ok(scripts.includes(modulePath));
const script = read(path.join(app, modulePath));
assert.doesNotMatch(script, /Radzen|rz-|\bclosePopup\b|deliveryDate|carrier|first-|second-/i);
assert.ok(project.includes('../EXP-011/Components/TrialText.razor'));
const text = read(path.join(app, '../EXP-011/Components/TrialText.razor'));
assert.doesNotMatch(text, /LayoutReadiness|JSInterop|JSRuntime|BeginChange|OnAfterRender/);
assert.match(text, /Track\(ValueChanged\)/);
const gate = read(path.join(app, 'Components/BusinessForm.Delivery.cs'));
assert.match(gate, /ILayoutReadiness/);
assert.doesNotMatch(gate, /Radzen|TrialDate|TrialList|TrialText|Configurator/);
const actions = read(path.join(app, 'Components/BusinessForm.razor.cs'));
assert.doesNotMatch(actions, /Radzen|Configurator|closePopup|\.tryLock/);
assert.ok(!scripts.some(p => /EXP-011|ContinuousForm|Configurator/i.test(p)));
const blazor = path.join(repo, 'src', framework);
for (const file of sources(blazor).filter(p => /\.(cs|razor|js)$/.test(p)))
    assert.doesNotMatch(read(file), /Radzen|ReviewReadiness|BusinessForm|PopupPolicy|ShipmentForm|TrialDate|TrialList|aria-haspopup/i);
for (const library of ['Core', 'Configurator', 'Radzen']) {
    for (const file of sources(path.join(repo, 'src/Sivas.Personalization.' + library))
        .filter(p => /\.(cs|razor|js)$/.test(p)))
        assert.doesNotMatch(read(file), /ILayoutReadiness|ReviewReadiness|BusinessForm|PopupPolicy/);
}
console.log('Passed EXP-012 isolated host, trial editors and business policy boundaries');
for (const file of ['BusinessForm.Delivery.cs', 'BusinessForm.razor.js', 'BusinessForm.razor.cs', 'BusinessForm.razor']) {
    const dir = path.join(app, 'Components');
    console.log(file, read(path.join(dir, file)).split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines');
}
console.log('Application module', Buffer.byteLength(script), 'bytes,', require('node:zlib').gzipSync(script).length, 'gzip');
