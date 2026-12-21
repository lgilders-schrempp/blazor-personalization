// Check the Release graph even when a particular page never fetches an asset.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-011');
const output = path.join(app, process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const read = file => fs.readFileSync(file, 'utf8');
const readManifest = suffix => JSON.parse(read(path.join(output, 'EXP-011.' + suffix + '.json')));
const { libraries, targets, runtimeTarget } = readManifest('deps');
const projects = Object.keys(libraries).filter(key => libraries[key].type === 'project');
const framework = 'Sivas.Personalization.Blazor';
assert.deepEqual(projects.map(key => key.split('/')[0]).sort(),
    ['EXP-011', framework, 'Sivas.Personalization.Core']);
const self = projects.find(key => key.startsWith('EXP-011/'));
assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies).sort(), ['Radzen.Blazor', framework]);
const scripts = readManifest('staticwebassets.endpoints').Endpoints.map(e => e.Route);
assert.ok(scripts.includes('_content/Radzen.Blazor/Radzen.Blazor.js'));
assert.ok(!scripts.some(p => /Configurator|Sivas\.Personalization\.Radzen|PopupActions|DateInput|EXP-009/i.test(p)));

const project = read(path.join(app, 'EXP-011.csproj'));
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
const interaction = 'Components/ContinuousForm.razor.js';
assert.deepEqual(sources(app).filter(file => /\.(m?js|ts)$/.test(file)), [path.join(app, interaction)]);
assert.ok(scripts.includes(interaction));
const script = read(path.join(app, interaction));
assert.doesNotMatch(script, /Radzen|rz-|\bclosePopup\b|deliveryDate|carrier|first-|second-/i);
const text = read(path.join(app, 'Components/TrialText.razor'));
assert.doesNotMatch(text, /LayoutReadiness|JSInterop|JSRuntime|BeginChange|OnAfterRender/);
assert.match(text, /Track\(ValueChanged\)/);
const gate = read(path.join(app, 'Components/ContinuousForm.Delivery.cs'));
assert.match(gate, /ILayoutReadiness/);
assert.doesNotMatch(gate, /Radzen|TrialDate|TrialList|TrialText|Configurator/);
const blazor = path.join(repo, 'src', framework);
for (const file of sources(blazor).filter(p => /\.(cs|razor|js)$/.test(p)))
    assert.doesNotMatch(read(file), /Radzen|ReviewReadiness|ContinuousForm|DeliveryPolicy|ShipmentForm|TrialDate|TrialList|aria-haspopup/i);
for (const library of ['Core', 'Configurator', 'Radzen']) {
    for (const file of sources(path.join(repo, 'src/Sivas.Personalization.' + library))
        .filter(p => /\.(cs|razor|js)$/.test(p)))
        assert.doesNotMatch(read(file), /ILayoutReadiness|ReviewReadiness|ContinuousForm|DeliveryPolicy/);
}
console.log('Passed EXP-011 isolated host, trial editor reuse and readiness boundaries');
for (const file of ['ContinuousForm.Delivery.cs', 'ContinuousForm.razor.js', 'TrialText.razor']) {
    const dir = path.join(app, 'Components');
    console.log(file, read(path.join(dir, file)).split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines');
}
console.log('Interaction module', Buffer.byteLength(script), 'bytes,', require('node:zlib').gzipSync(script).length, 'gzip');
