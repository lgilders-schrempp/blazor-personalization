// Check the Release consumer's transitive runtime and asset graphs, including unused assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.join(__dirname, '../../experiments/EXP-006', process.env.BaseOutputPath || 'bin', 'Release/net10.0');
const manifest = name => JSON.parse(fs.readFileSync(path.join(output, 'EXP-006.' + name + '.json'), 'utf8'));

const libraries = Object.keys(manifest('deps').libraries);
const routes = manifest('staticwebassets.endpoints').Endpoints.map(endpoint => endpoint.Route);
assert.ok(libraries.some(name => name.startsWith('Sivas.Personalization.Blazor/')));
assert.ok(libraries.some(name => name.startsWith('Sivas.Personalization.Core/')));
assert.ok(routes.some(name => name.endsWith('/SivasPersonalization.razor.js')));
const extra = [...libraries, ...routes].filter(name => /Sivas\.Personalization\.Configurator|SelectionLayer|Radzen/i.test(name));
assert.deepEqual(extra, []);
console.log('Passed standalone dependencies and static assets');
