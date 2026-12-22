// Check the Release graphs, source boundaries and actual static web assets.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-015');
const shared = app + '.Shared';
const read = file => fs.readFileSync(file, 'utf8');
const framework = 'Sivas.Personalization.Blazor';
const editor = 'Sivas.Personalization.Configurator';
const guard = 'Sivas.Personalization.PopupGuard';
const library = path.join(repo, 'src', guard);
const component = read(path.join(library, 'SivasPopupGuard.razor'));
const moduleName = 'SivasPopupGuard.razor.js';
const script = read(path.join(repo, 'experiments/Mvp01', guard, moduleName));
const route = '_content/' + guard + '/' + moduleName;

const { sources, graph } = require('../shared/release-graph.cjs');
const adapter = 'Sivas.Personalization.Radzen';
const input = read(path.join(repo, 'experiments/Mvp01', adapter, 'DateInput.razor.js'));
const dateRoute = '_content/' + adapter + '/DateInput.razor.js';

async function asset(url, name, content) {
    const response = await fetch(new URL('/' + name, url), { redirect: 'error' });
    if (content == null) return assert.equal(response.status, 404);
    assert.ok(response.ok && response.headers.get('content-type').includes('javascript'));
    assert.equal(await response.text(), content);
}

async function check(suffix, origin, extras) {
    const dir = app + suffix;
    const url = new URL(origin);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    const direct = ['Radzen.Blazor', framework, adapter, ...extras];
    const vendor = ['Microsoft.Extensions.AI', 'Microsoft.Extensions.AI.Abstractions', 'System.Numerics.Tensors'];
    const routes = graph(dir, direct, [...direct, 'Sivas.Personalization.Core', ...vendor]);
    assert.ok(routes.includes(dateRoute));
    assert.equal(routes.includes(route), extras.includes(guard));
    assert.equal(routes.some(p => p.includes(editor)), extras.includes(editor));
    const home = read(path.join(dir, 'Components/Home.razor'));
    assert.equal(home.includes('<SivasPopupGuard'), extras.includes(guard));
    assert.equal(home.includes('SivasConfigurator.Default'), extras.includes(editor));
    await asset(url, dateRoute, input);
    await asset(url, route, extras.includes(guard) ? script : null);
    console.log('Passed', path.basename(dir), 'Release dependency and module isolation');
}

async function run() {
    // All four hosts exercise the actual adapter, without a fixture script
    // or a reference between optional libraries.
    for (const dir of [app, app + '.Configured', app + '.Fallback', app + '.Editor', shared])
        assert.deepEqual(sources(dir).filter(p => /\.(m?js|ts)$/.test(p)), []);
    const picker = read(path.join(shared, 'TrialDate.razor'));
    assert.match(picker, /<SivasDatePicker/);
    assert.doesNotMatch(picker, /PopupGuard|Configurator|JSInterop|JSRuntime|OnAfterRender|data-sivas-popup/);
    assert.doesNotMatch(script + component, /Radzen|DateInput|DatePicker|\.closePopup|\.destroyPopup|data-date-editor|rz-|data-sivas-unsettled/i);
    assert.doesNotMatch(input, /PopupGuard|Configurator|data-sivas-popup-guard|\.value\b|\.textContent/);
    for (const code of [input, script]) assert.ok(code.includes("Symbol.for('sivas.popup.protection.v1')"));
    for (const name of ['Core', 'Blazor', 'Configurator']) {
        for (const file of sources(path.join(repo, 'src/Sivas.Personalization.' + name)).filter(p => /\.(js|cs|razor)$/.test(p)))
            assert.doesNotMatch(read(file), /sivas\.popup\.protection|data-sivas-popup-fallback/);
    }
    await check('', process.env.EXP_URL || 'http://127.0.0.1:5321', [guard]);
    await check('.Configured', process.env.CONFIGURED_URL || 'http://127.0.0.1:5322', [guard, editor]);
    await check('.Fallback', process.env.FALLBACK_URL || 'http://127.0.0.1:5323', []);
    await check('.Editor', process.env.EDITOR_URL || 'http://127.0.0.1:5324', [editor]);
    for (const [name, code] of [['Date module', input], ['Guard module', script]]) {
        console.log(name, code.split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines,',
            Buffer.byteLength(code), 'bytes,', require('node:zlib').gzipSync(code).length, 'gzip');
    }
}

run();
