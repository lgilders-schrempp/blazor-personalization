// Check the Release graphs, source boundaries and actual static web assets.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-014');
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

async function check(suffix, origin, extras) {
    const dir = app + suffix;
    const url = new URL(origin);
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    const direct = ['Radzen.Blazor', framework, ...extras];
    const vendorDependencies = ['Microsoft.Extensions.AI', 'Microsoft.Extensions.AI.Abstractions', 'System.Numerics.Tensors'];
    const routes = graph(dir, direct, [...direct, 'Sivas.Personalization.Core', ...vendorDependencies]);
    for (const addon of [guard, editor])
        assert.equal(routes.some(p => p.includes(addon)), extras.includes(addon));
    assert.equal(routes.includes(route), extras.includes(guard));
    assert.ok(!routes.some(p => /Sivas\.Personalization\.Radzen|PopupActions|DateInput|EXP-009|popupGuard\.js/i.test(p)));
    const home = read(path.join(dir, 'Components/Home.razor'));
    assert.equal(home.includes('<SivasPopupGuard'), extras.includes(guard));
    assert.equal(home.includes('SivasConfigurator.Default'), extras.includes(editor));
    assert.deepEqual(sources(dir).filter(p => /\.(m?js|ts)$/.test(p)), []);
    const response = await fetch(new URL('/' + route, url), { redirect: 'error' });
    if (extras.includes(guard)) {
        assert.ok(response.ok && response.headers.get('content-type').includes('javascript'));
        assert.equal(await response.text(), script);
    } else {
        assert.equal(response.status, 404);
    }
    console.log('Passed', path.basename(dir), 'Release graph and served assets');
}

async function run() {
    graph(library, [framework], [framework, 'Sivas.Personalization.Core']);
    assert.deepEqual(sources(library).filter(p => /\.(m?js|ts)$/.test(p)), [path.join(library, moduleName)]);
    const code = sources(library).filter(p => /\.(cs|razor|js|csproj)$/.test(p)).map(read).join('\n');
    assert.doesNotMatch(code, /Radzen|rz-|TrialDate|TrialList|Configurator|ILayoutReadiness|IsPreviewing|EXP-\d+|GuardedOrder|OnSave|OnDiscard|OnSubmit|EditContext|data-sivas-unsettled/i);
    assert.doesNotMatch(script, /\.value\b|valueAs|textContent|innerText|['"]value['"]|checkValidity|Date\.parse|closePopup/);
    for (const file of sources(path.join(repo, 'src')).filter(p => !p.startsWith(library + path.sep) && /\.(cs|razor|js|csproj)$/.test(p)))
        assert.doesNotMatch(read(file), /Sivas\.Personalization\.PopupGuard|SivasPopupGuard|data-sivas-popup-guard/i);
    const props = read(path.join(shared, 'Fixtures.props'));
    for (const [source, control] of [['009', 'TrialDate'], ['009', 'TrialList'], ['011', 'TrialText']]) {
        const fixture = '../EXP-' + source + '/Components/' + control + '.razor';
        assert.ok(props.includes(fixture));
        assert.doesNotMatch(read(path.join(shared, fixture)), /PopupGuard|JSInterop|JSRuntime|LayoutReadiness|OnAfterRender/);
    }
    const form = read(path.join(shared, 'GuardedOrder.razor'));
    assert.doesNotMatch(form + read(path.join(shared, 'GuardedOrder.razor.cs')), /SivasPopupGuard|SivasConfigurator|JSInterop|PopupGuard\.razor\.js/);
    assert.match(form, /<shipment-search-rule/);
    assert.match(form, /<OrderDateRule/);
    console.log('Passed independent guard, shared form, application policy and editor boundaries');
    await check('.Foundation', process.env.FOUNDATION_URL || 'http://127.0.0.1:5319', []);
    await check('', process.env.EXP_URL || 'http://127.0.0.1:5317', [guard]);
    await check('.Editor', process.env.EDITOR_URL || 'http://127.0.0.1:5320', [editor]);
    await check('.Configured', process.env.CONFIGURED_URL || 'http://127.0.0.1:5318', [guard, editor]);
    const search = read(path.join(shared, 'shipmentSearch.js'));
    for (const [name, code] of [['Component', component], ['Module', script], ['Application search', search]]) {
        console.log(name, code.split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines');
        if (code !== component)
            console.log(name, Buffer.byteLength(code), 'bytes,', require('node:zlib').gzipSync(code).length, 'gzip');
    }
}

run();
