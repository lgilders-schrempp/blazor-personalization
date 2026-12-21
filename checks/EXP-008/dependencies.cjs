// Check the transitive runtime dependencies and the consuming host's static assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const configuration = process.argv[2] || 'Release';
assert.ok(['Debug', 'Release'].includes(configuration));
const output = path.join(process.env.BaseOutputPath || 'bin', configuration, 'net10.0');

function libraries(name) {
    const assembly = 'Sivas.Personalization.' + name;
    const manifest = path.join(root, 'src', assembly, output, assembly + '.deps.json');
    const { libraries } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    return Object.fromEntries(Object.entries(libraries).map(([key, value]) => [key.split('/')[0], value.type]));
}

for (const name of ['Core', 'Blazor', 'Configurator']) {
    assert.deepEqual(Object.keys(libraries(name)).filter(item => item.includes('Radzen')), []);
}

// The optional RCL can be built with just the shared framework and Radzen.
const adapter = libraries('Radzen');
assert.equal(adapter['Radzen.Blazor'], 'package');
assert.deepEqual(Object.keys(adapter).filter(name => adapter[name] === 'project').sort(), [
    'Sivas.Personalization.Blazor',
    'Sivas.Personalization.Core',
    'Sivas.Personalization.Radzen'
]);
assert.ok(!('Sivas.Personalization.Configurator' in adapter));

const manifest = path.join(root, 'experiments/EXP-008', output, 'EXP-008.staticwebassets.endpoints.json');
const routes = JSON.parse(fs.readFileSync(manifest, 'utf8')).Endpoints.map(e => e.Route);
assert.ok(routes.includes('_content/Sivas.Personalization.Radzen/DateInput.razor.js'));
assert.ok(!routes.some(route => /interactjs|dnd-kit/.test(route)));
console.log('Passed independent Layer 3 and configurator dependency graphs');
