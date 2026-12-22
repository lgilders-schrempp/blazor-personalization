// Count the whole first-party configurator for each variant, once per build.
// The comparison host, tests, generated files and third-party code are separate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const addon = path.join(root, 'src/Sivas.Personalization.Configurator');
const lab = path.join(root, 'experiments/EXP-007');
const source = fs.readdirSync(addon, { recursive: true })
    .filter(p => !/^(obj|bin)[\\/]/.test(p) && /\.(css|js|cs|razor)$/.test(p));
const active = p => fs.readFileSync(p, 'utf8').split(/\r?\n/)
    .filter(line => line.trim() && !line.trim().startsWith('//'));
const shared = source.filter(p => !p.endsWith('.js')).map(p => path.join(addon, p));
const candidates = ['preview.js', 'interact.js'].map(p => path.join(lab, 'wwwroot', p));
const scripts = variant => variant === 'baseline' ? [path.join(addon, 'SelectionLayer.razor.js')] :
    [...candidates, path.join(lab, 'wwwroot', variant, 'driver.js')];

for (const variant of ['baseline', 'a', 'b']) {
    const totals = {};
    for (const p of [...shared, ...scripts(variant)]) {
        const ext = path.extname(p).slice(1);
        totals[ext] = (totals[ext] || 0) + active(p).length;
    }
    const functions = scripts(variant).flatMap(active)
        .filter(line => /^(export )?(async )?function \w+/.test(line.trim())).length;
    console.log(variant, JSON.stringify(totals), 'named JS functions', functions);
}
console.log('Shared between A and B', candidates.flatMap(active).length, 'JS lines');
console.log('Preparation', active(path.join(lab, 'prepare.mjs')).length, 'JS lines');

// A production build of any earlier host must not contain the experimental modules.
const hosts = ['checks/Configurator/Host', 'experiments/EXP-004', 'experiments/EXP-005',
    'experiments/EXP-006', 'experiments/EXP-007'];
for (const host of hosts) {
    const id = path.basename(host);
    const file = path.join(root, host, process.env.BaseOutputPath || 'bin', 'Release/net10.0', id + '.staticwebassets.endpoints.json');
    const routes = JSON.parse(fs.readFileSync(file, 'utf8')).Endpoints.map(e => e.Route);
    for (const dependency of ['interactjs', 'dnd-kit-dom']) {
        assert.equal(routes.includes('vendor/' + dependency + '.js'), id === 'EXP-007', id + ' ' + dependency);
    }
}
console.log('Passed Release host dependency isolation');

// Count the complete maintained alternative, replacing the control JS once.
// Keep test fixtures, comparison navigation, vendoring and tools separate.
const project = path.join(lab, 'wwwroot/projected.js');
const layer1 = active(path.join(root, 'checks/Sivas.Personalization.Core.Checks/InsertionProjection.cs')).length;
const wrapper = ['ComparisonTools', 'SivasConfigurator'].reduce((sum, name) =>
    sum + active(path.join(lab, 'Components', name + '.razor')).length, 0);
const common = active(project).length;
const control = active(scripts('baseline')[0]).length;
for (const variant of ['native', 'zones', 'virtual']) {
    const driver = active(path.join(lab, 'wwwroot', variant, 'driver.js')).length;
    console.log(variant, { layer1, wrapper, common, driver, delta: layer1 + wrapper + common + driver - control });
}
