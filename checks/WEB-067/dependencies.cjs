// Check the compiled graphs, including assets that no browser happens to request.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const output = path.join(process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const library = name => 'Sivas.Personalization.' + name;
const core = library('Core'), blazor = library('Blazor');
const configurator = library('Configurator'), adapter = library('Radzen');
const native = library('Native'), vendor = 'Radzen.Blazor';

function checkGraph(folder, name, projects, direct) {
    const file = path.join(root, folder, name, output, name);
    const read = suffix => JSON.parse(fs.readFileSync(file + '.' + suffix + '.json', 'utf8'));
    const { libraries, targets, runtimeTarget } = read('deps');
    const names = Object.keys(libraries);
    const compiled = names.filter(key => libraries[key].type === 'project').map(key => key.split('/')[0]);
    assert.deepEqual(compiled.sort(), [name, ...projects].sort(), name + ' transitive projects');
    const hasAdapter = compiled.includes(adapter);
    assert.equal(names.some(key => key.startsWith(vendor + '/')), hasAdapter, name + ' vendor package');
    if (direct) {
        const self = names.find(key => key.startsWith(name + '/'));
        const edges = targets[runtimeTarget.name][self].dependencies || {};
        assert.deepEqual(Object.keys(edges).sort(), direct.sort(), name + ' direct dependencies');
    }
    // Older workflow fixtures intentionally share assembly names. Verify the resolved
    // project paths and the actual DLLs copied into every shipping consumer.
    const project = path.join(root, folder, name);
    const assets = JSON.parse(fs.readFileSync(path.join(project, 'obj/project.assets.json'), 'utf8'));
    for (const dependency of projects) {
        const key = names.find(item => item.startsWith(dependency + '/'));
        const source = assets.libraries[key]?.msbuildProject;
        assert.ok(source, name + ' missing project origin for ' + dependency);
        const expected = path.join(root, 'src', dependency);
        assert.equal(path.resolve(project, source), path.join(expected, dependency + '.csproj'),
            name + ' must use the shipping ' + dependency);
        const dll = dependency + '.dll';
        assert.ok(fs.readFileSync(path.join(project, output, dll)).equals(fs.readFileSync(path.join(expected, output, dll))),
            name + ' DLL mismatch for ' + dependency);
    }
    if (folder === 'src') return;

    const routes = read('staticwebassets.endpoints').Endpoints.map(endpoint => endpoint.Route);
    const hasConfigurator = compiled.includes(configurator);
    for (const [asset, expected] of [
        [blazor + '/SivasBusinessRegion.razor.js', true],
        [blazor + '/SivasPersonalization.razor.js', true],
        [configurator + '/SelectionLayer.razor.js', hasConfigurator],
        [adapter + '/DateInput.razor.js', false],
        [vendor + '/Radzen.Blazor.js', hasAdapter]
    ]) assert.equal(routes.includes('_content/' + asset), expected, name + ' ' + asset);

    if (!hasConfigurator) assert.ok(!routes.some(route => /Configurator|SelectionLayer/i.test(route)), name);
    if (!hasAdapter) assert.ok(!routes.some(route => /Radzen/i.test(route)), name);
    assert.ok(!routes.some(route => /_content\/EXP-\d+|Mvp01|PopupGuard|interactjs|dnd-kit/i.test(route)), name);
}

checkGraph('src', core, [], []);
checkGraph('src', blazor, [core], [core]);
checkGraph('src', configurator, [core, blazor], [blazor]);
checkGraph('src', adapter, [core, blazor], [blazor, vendor]);
checkGraph('src', native, [core, blazor], [blazor]);
checkGraph('src', library('PopupGuard'), [core, blazor], [blazor]);
checkGraph('checks/WEB-067', 'BlazorOnly', [core, blazor], [blazor]);
checkGraph('checks/WEB-067', 'ConfiguratorOnly', [core, blazor, configurator], [configurator]);
checkGraph('checks/WEB-067', 'NativeOnly', [core, blazor, native], [native]);
checkGraph('checks/WEB-067', 'NativeConfigured', [core, blazor, configurator, native], [configurator, native]);
checkGraph('checks/WEB-067', 'RadzenOnly', [core, blazor, adapter], [adapter]);
checkGraph('checks/WEB-067', 'Combined', [core, blazor, configurator, adapter], [configurator, adapter]);

// A selector, script import or friend assembly can bypass a clean project graph.
function inspect(folder, banned, extensions = /\.(cs|csproj|razor|m?js|ts|css)$/, checkFile) {
    for (const file of fs.readdirSync(folder, { withFileTypes: true })) {
        const full = path.join(folder, file.name);
        if (file.isDirectory()) {
            if (!['bin', 'obj'].includes(file.name)) inspect(full, banned, extensions, checkFile);
        } else if (extensions.test(file.name)) {
            checkFile?.(full);
            const source = fs.readFileSync(full, 'utf8');
            for (const pattern of banned) assert.doesNotMatch(source, pattern, path.relative(root, full) + ' ' + pattern);
        }
    }
}

const vendorHooks = /Radzen|\brz-|data-date-editor|SivasDatePicker|SivasTextBox/i;
const editorHooks = /Sivas\.Personalization\.Configurator|SelectionLayer|SivasConfigurator\b/i;
const common = [/InternalsVisibleTo|[\\/]experiments[\\/]|_content\/EXP-\d+/i];
inspect(path.join(root, 'src', core), [...common, vendorHooks, editorHooks, /Microsoft\.AspNetCore|Microsoft\.NET\.Sdk\.Razor|FrameworkReference/i]);
// The renderer and preview owner never inspect business tasks or schedule delivery.
inspect(path.join(root, 'src', blazor), [...common, vendorHooks, editorHooks,
    /\b(?:EditorReadiness|ILayoutReadiness|RunEditorChangeAsync|ConnectedEditorInput|TryReserve|TrackAttributes|RetryDeferredAsync|Deferred|ReceiveAsync|MakeGenericMethod)\b/,
    /\b(?:MvpFixtures|DocumentHost|RecordOperation|DirtyResolution|TryRebindRecordAsync|RequestChangeAsync|OnResolveDirty)\b/,
    /\.(?:IsModified|MarkAsUnmodified|GetValidationMessages|Validate)\s*\(|\.validity\b/
]);
inspect(path.join(root, 'samples/Sivas.Personalization.Reference'), [
    /\bMvpFixtures\b|[\\/]experiments[\\/]|documentGuard\.js/
]);
inspect(path.join(root, 'src', configurator), [...common, vendorHooks, /EditorReadiness|data-sivas-unsettled|data-sivas-business/i]);
// WEB-070–074. Thin adapters forward callbacks without a lifecycle service or scripts.
for (const name of [adapter, native]) {
    inspect(path.join(root, 'src', name), [...common, editorHooks,
        /\b(?:OnAfterRender(?:Async)?|OnInitialized(?:Async)?|IJSRuntime|IJSObjectReference|BeginChange|BeginAttachment|Track|TrackAttributes|EditorReadiness|IsPersonalizing|PopupGuard)\b/
    ], undefined, file => assert.doesNotMatch(file, /\.(?:m?js|ts)$/, 'Unexpected adapter script'));
}
inspect(path.join(root, 'src'), [
    /\b(?:OrderDateRule|setCustomValidity|data-date-error|order-date-rule)\b/i,
    /\b(?:DateTime(?:Offset)?|DateOnly|Date)\.(?:Try)?Parse(?:Exact)?\s*\(|\bnew Date\s*\(/
], /\.(cs|js|razor)$/);
assert.doesNotMatch(fs.readFileSync(path.join(root, 'experiments/EXP-008/wwwroot/orderDate.js'), 'utf8'),
    /aria-controls|gridcell|-day-|data-sivas|SivasPersonalization/i);
inspect(path.join(root, 'experiments/EXP-008'), [vendorHooks], /\.(css|js)$/);
console.log('Passed WEB-067 library boundaries, six shipping consumer graphs, DLL provenance and asset ownership');
console.log('Passed WEB-070–074 script-free adapters, host lifecycle and application input boundaries');
