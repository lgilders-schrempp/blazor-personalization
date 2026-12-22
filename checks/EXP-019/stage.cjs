// Make a private build tree. No source edits, public seams or package substitutions.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const lab = path.join(root, 'experiments/EXP-019');
const out = path.join(root, 'obj/Exp019Lab');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const write = (file, value) => fs.writeFileSync(file, value.replace(/\r?\n/g, '\r\n'));
// Exclude unrelated files and build outputs from all imported projects.
const projects = ['Core', 'Blazor', 'Native', 'Radzen', 'PopupGuard', 'Configurator'];
for (const project of [...projects.map(n => 'src/Sivas.Personalization.' + n), 'experiments/EXP-019']) {
    fs.cpSync(path.join(root, project), path.join(out, project), {
        recursive: true,
        filter: file => fs.statSync(file).isDirectory()
            ? !['bin', 'obj', '.vs'].includes(path.basename(file))
            : /\.(csproj|cs|razor|js|css|md)$/.test(file)
    });
}

// Overlay only the historical lifecycle sources used by the original comparison.
// The renderer variants are still applied to the common section outlet below.
for (const project of projects.slice(1)) {
    const name = 'Sivas.Personalization.' + project;
    const fixture = path.join(root, 'experiments/Mvp01', name);
    for (const file of fs.readdirSync(fixture).filter(f => /\.(cs|razor|js|css)$/.test(f)))
        fs.copyFileSync(path.join(fixture, file), path.join(out, 'src', name, file));
}
const host = path.join(out, 'experiments/EXP-019/EXP-019.csproj');
write(host, read(host).replaceAll('../Mvp01/', '../../src/'));
fs.rmSync(path.join(out, 'src/Sivas.Personalization.Radzen/SivasDatePicker.razor.css'), { force: true });

// Retire old generated copies after the Layer 4 migration. Otherwise an
// incremental comparison would still compile the old workflow partial.
for (const name of ['SivasPersonalization.Workflow.cs', 'SivasPersonalization.Delivery.cs', 'RecordOperation.cs', 'DirtyResolution.cs']) {
    const file = path.join('src/Sivas.Personalization.Blazor', name);
    if (!fs.existsSync(path.join(root, file))) fs.rmSync(path.join(out, file), { force: true });
}

// Share the actual registry, pruning, lifecycle and the original nested markup.
const outlet = path.join(out, 'src/Sivas.Personalization.Blazor/SectionOutlet.razor');
const nested = read(outlet);
assert.ok(nested.startsWith('@if (_layout') && nested.includes('@code {'));
write(outlet, read(path.join(lab, 'Projection/Outlet.txt')).trimEnd() +
    '\nelse ' + nested.slice(1).replace('@code {',
        '@code {\n    [CascadingParameter(Name = "Exp019")] public string? Exp019 { get; set; }'));

// Adapt only DOM discovery. Retain the shipped pointer, keyboard, hit-test and placement code.
const layer = path.join(out, 'src/Sivas.Personalization.Configurator/SelectionLayer.razor.js');
let js = read(layer);
for (const [from, to, count] of [
    ["gesture.item.closest('[data-sivas-fields]')", 'expFields(gesture.item)', 1],
    ["item?.closest('[data-sivas-fields]')", 'expFields(item)', 1],
    ["item.closest('[data-sivas-group]')", 'expGroup(item)', 2],
    ['Array.from(container?.children ?? [])', 'expMembers(container)', 1],
    ['group.getBoundingClientRect()', 'expBounds(group)', 1]
]) {
    assert.equal(js.split(from).length - 1, count, 'Review changed configurator hook: ' + from);
    js = js.replaceAll(from, to);
}
write(layer, read(path.join(lab, 'Projection/Geometry.js')) + '\n' + js);
console.log('Staged EXP-019 in', out);
