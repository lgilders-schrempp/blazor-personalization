// Check the compiled graphs, including assets that no browser happens to request.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const output = path.join(process.env.BaseOutputPath || 'bin', 'Release', 'net10.0');
const library = name => 'Sivas.Personalization.' + name;
const core = library('Core'), blazor = library('Blazor');
const configurator = library('Configurator'), adapter = library('Radzen');
const vendor = 'Radzen.Blazor';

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
    if (folder === 'src') return;

    const routes = read('staticwebassets.endpoints').Endpoints.map(endpoint => endpoint.Route);
    const hasConfigurator = compiled.includes(configurator);
    for (const [asset, expected] of [
        [blazor + '/SivasPersonalization.razor.js', true],
        [configurator + '/SelectionLayer.razor.js', hasConfigurator],
        [adapter + '/DateInput.razor.js', hasAdapter],
        [vendor + '/Radzen.Blazor.js', hasAdapter]
    ]) assert.equal(routes.includes('_content/' + asset), expected, name + ' ' + asset);

    if (!hasConfigurator) assert.ok(!routes.some(route => /Configurator|SelectionLayer/i.test(route)), name);
    if (!hasAdapter) assert.ok(!routes.some(route => /Radzen/i.test(route)), name);
    assert.ok(!routes.some(route => /_content\/EXP-\d+|interactjs|dnd-kit/i.test(route)), name);
}

checkGraph('src', core, [], []);
checkGraph('src', blazor, [core], [core]);
checkGraph('src', configurator, [core, blazor], [blazor]);
checkGraph('src', adapter, [core, blazor], [blazor, vendor]);
checkGraph('experiments', 'EXP-006', [core, blazor]);
checkGraph('checks/WEB-067', 'ConfiguratorOnly', [core, blazor, configurator], [configurator]);
checkGraph('checks/WEB-067', 'RadzenOnly', [core, blazor, adapter], [adapter]);
checkGraph('experiments', 'EXP-008', [core, blazor, configurator, adapter]);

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
inspect(path.join(root, 'src', blazor), [...common, vendorHooks, editorHooks]);
inspect(path.join(root, 'src', configurator), [...common, vendorHooks, /EditorReadiness|data-sivas-unsettled|data-sivas-business/i]);
// WEB-070–074. Only the portal needs vendor JS. Attachment and task
// coordination belong to Blazor. The order owns the strict input rule.
const layer3 = path.join(root, 'src', adapter);
const popup = path.join(layer3, 'DateInput.razor.js');
inspect(layer3, [...common, editorHooks,
    /\b(?:OnAfterRender(?:Async)?|OnInitialized(?:Async)?|IJSRuntime|IJSObjectReference|BeginChange|BeginAttachment)\b/
], undefined, file => {
    if (/\.(?:m?js|ts)$/.test(file)) assert.equal(file, popup, 'Undocumented adapter script ' + file);
});
inspect(path.join(root, 'src'), [
    /\b(?:OrderDateRule|setCustomValidity|data-date-error|order-date-rule)\b/i,
    /\b(?:DateTime(?:Offset)?|DateOnly|Date)\.(?:Try)?Parse(?:Exact)?\s*\(|\bnew Date\s*\(/
], /\.(cs|js|razor)$/);
assert.doesNotMatch(fs.readFileSync(popup, 'utf8'), /\b(?:input|target)\??\.value\b|aria-selected|-day-/);
assert.doesNotMatch(fs.readFileSync(path.join(root, 'experiments/EXP-008/wwwroot/orderDate.js'), 'utf8'),
    /aria-controls|gridcell|-day-|data-sivas|SivasPersonalization/i);
inspect(path.join(root, 'experiments/EXP-008'), [vendorHooks], /\.(css|js)$/);
console.log('Passed WEB-067 library boundaries, four consumer graphs and asset ownership');
console.log('Passed WEB-070–074 adapter scripts, shared lifecycle and application input boundaries');
