// Compare the native package and four independent Release consumer graphs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { sources, graph } = require('../shared/release-graph.cjs');
const repo = path.join(__dirname, '../..');
const name = 'Sivas.Personalization.Native';
const core = 'Sivas.Personalization.Core';
const blazor = 'Sivas.Personalization.Blazor';
const tools = 'Sivas.Personalization.Configurator';
const radzen = 'Sivas.Personalization.Radzen';
const library = path.join(repo, 'src', name);
const host = path.join(repo, 'experiments/EXP-016');
const read = file => fs.readFileSync(file, 'utf8');
const code = dir => sources(dir).filter(p => /\.(cs|csproj|razor|m?js|ts)$/.test(p)).map(read).join('\n');

graph(library, [blazor], [blazor, core]);
assert.doesNotMatch(code(library),
    /Radzen|Configurator|PopupGuard|JSInterop|JSRuntime|BeginAttachment|BeginChange|RunEditorChangeAsync|OnAfterRender|OnInitialized|OnParametersSet|IAsyncDisposable|DateTime\.TryParse|\.Validate\(|data-sivas-|EXP-\d+/);
assert.deepEqual(sources(library).filter(p => /\.(m?js|ts)$/.test(p)), []);
for (const project of [core, blazor, tools, radzen, 'Sivas.Personalization.PopupGuard'])
    assert.doesNotMatch(code(path.join(repo, 'src', project)), /Sivas\.Personalization\.Native|SivasInputText|SivasInputDate/);
for (const file of ['SivasInputText.razor', 'SivasInputDate.razor']) {
    const source = read(path.join(repo, 'experiments/Mvp01', name, file));
    assert.equal(source.match(/<SivasLayoutItem Reservation="Reservation">/g)?.length, 1);
    assert.match(source, /ValueChanged="Track\(ValueChanged\)"/);
    assert.match(source, /ValueExpression="ValueExpression"/);
}
console.log('Passed native Layer 3 and reverse dependency boundaries');

for (const [suffix, editor, vendor] of [
    ['', false, false], ['.Configured', true, false], ['.Exchange', false, true], ['.Combined', true, true]
]) {
    const direct = [name, ...editor ? [tools] : [], ...vendor ? [radzen] : []];
    const dependencies = vendor ? ['Radzen.Blazor', 'Microsoft.Extensions.AI', 'Microsoft.Extensions.AI.Abstractions',
        'System.Numerics.Tensors'] : [];
    const routes = graph(host + suffix, direct, [...direct, blazor, core, ...dependencies]);
    assert.equal(routes.some(p => p.includes(tools)), editor);
    assert.equal(routes.some(p => p.includes('Radzen.Blazor')), vendor);
    assert.equal(routes.some(p => p.includes('DateInput.razor.js')), vendor);
    assert.ok(!routes.some(p => /PopupGuard|Personalization\.Native.*\.js/.test(p)));
    if (!vendor) assert.doesNotMatch(code(host + suffix), /Radzen|DateInput/);
    console.log('Passed', 'EXP-016' + suffix, 'Release graph and assets');
}

const lines = text => text.split(/\r?\n/).filter(s => s.trim()).length;
const sample = read(host + '.Shared/OrderForm.razor');
const manual = sample.match(/<SivasLayoutItem Id="customer"[\s\S]*?<\/SivasLayoutItem>\s*<SivasLayoutItem Id="deliveryDate"[\s\S]*?<\/SivasLayoutItem>/)[0];
const adapters = sample.match(/<SivasInput(?:Date|Text)\b[\s\S]*?\/>/g);
assert.equal(adapters.length, 2);
assert.equal(manual.match(/RunEditorChangeAsync/g).length, 2);
assert.doesNotMatch(adapters.join(''), /RunEditorChangeAsync|SivasLayoutItem|EditorReadiness/);
console.log('Two declarations, nonblank lines', { manual: lines(manual), adapters: lines(adapters.join('\n')) });
for (const p of sources(library).filter(p => /\.(cs|razor)$/.test(p))) console.log(path.basename(p), lines(read(p)));
