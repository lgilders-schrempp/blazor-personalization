// Check the Release graphs, source ownership and the actual files served.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const repo = path.join(__dirname, '../..');
const app = path.join(repo, 'experiments/EXP-013');
const configured = app + '.Configured';
const read = file => fs.readFileSync(file, 'utf8');
const components = path.join(app, 'Components');
const guard = read(path.join(app, 'wwwroot/popupGuard.js'));
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5315');
const full = new URL(process.env.CONFIGURED_URL || 'http://127.0.0.1:5316');
const framework = 'Sivas.Personalization.Blazor';
const editor = 'Sivas.Personalization.Configurator';

function sources(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap(item => {
        if (['obj', 'bin'].includes(item.name)) return [];
        const file = path.join(folder, item.name);
        return item.isDirectory() ? sources(file) : [file];
    });
}

async function check(dir, url, addOn) {
    const name = path.basename(dir);
    const output = path.join(dir, process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
    const manifest = suffix => JSON.parse(read(path.join(output, name + '.' + suffix + '.json')));
    const { libraries, targets, runtimeTarget } = manifest('deps');
    const projects = Object.keys(libraries).filter(key => libraries[key].type === 'project');
    const self = projects.find(key => key.startsWith(name + '/'));
    const extra = addOn ? [editor] : [];
    assert.deepEqual(projects.map(key => key.split('/')[0]).sort(),
        [name, framework, 'Sivas.Personalization.Core', ...extra].sort());
    assert.deepEqual(Object.keys(targets[runtimeTarget.name][self].dependencies).sort(),
        ['Radzen.Blazor', framework, ...extra].sort());
    const routes = manifest('staticwebassets.endpoints').Endpoints.map(e => e.Route);
    assert.ok(!routes.some(p => /Sivas\.Personalization\.Radzen|PopupActions|DateInput|EXP-009|EXP-012/i.test(p)));
    assert.equal(routes.some(p => p.includes(editor)), addOn);
    assert.deepEqual(sources(dir).filter(p => /\.(m?js|ts)$/.test(p)),
        addOn ? [] : [path.join(app, 'wwwroot/popupGuard.js')]);

    const project = read(path.join(dir, name + '.csproj'));
    for (const [source, component] of [['009', 'TrialDate'], ['009', 'TrialList'], ['011', 'TrialText']]) {
        const fixture = '../EXP-' + source + '/Components/' + component + '.razor';
        assert.ok(project.includes(fixture));
        assert.doesNotMatch(read(path.join(dir, fixture)), /PopupGuard|JSInterop|JSRuntime|LayoutReadiness|OnAfterRender/);
    }
    if (addOn) {
        for (const shared of ['PopupGuard.razor', 'GuardedOrder.razor', 'GuardedOrder.*.cs', 'popupGuard.js'])
            assert.ok(project.includes('/' + shared + '"'));
        assert.match(read(path.join(dir, 'Components/Home.razor')), /SivasConfigurator\.Default/);
    }
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
    const response = await fetch(new URL('/popupGuard.js', url), { redirect: 'error' });
    assert.ok(response.ok && response.headers.get('content-type').includes('javascript'));
    assert.equal(await response.text(), guard);
    console.log('Passed', name, 'Release graph, editor fixtures and served application module');
}

async function run() {
    const component = read(path.join(components, 'PopupGuard.razor'));
    assert.doesNotMatch(guard + component,
        /Radzen|rz-|closePopup|TrialDate|TrialList|deliveryDate|carrier|LayoutConfigurator|Configurator|IsPreviewing|ILayoutReadiness|\btryLock\b/i);
    assert.equal(read(path.join(components, 'GuardedOrder.razor')).match(/<PopupGuard\b/g)?.length, 1);
    for (const file of sources(path.join(repo, 'src')).filter(p => /\.(cs|razor|js)$/.test(p)))
        assert.doesNotMatch(read(file), /popupGuard\.js|GuardedOrder|EXP-013/);
    await check(app, host, false);
    await check(configured, full, true);
    for (const [name, content] of [['Guard', component], ['Module', guard]])
        console.log(name, content.split(/\r?\n/).filter(line => line.trim()).length, 'nonblank lines');
    console.log('Module', Buffer.byteLength(guard), 'bytes,', require('node:zlib').gzipSync(guard).length, 'gzip');
}

run();
