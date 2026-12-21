// Build the ordinary solution first. The opt-in fixture must fail for this
// exact parameter type, rather than a missing reference or Razor error.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');

const result = spawnSync('dotnet', ['build', 'experiments/EXP-016', '--no-restore', '--no-dependencies',
    '-c', 'Release', '-p:CheckInvalidWidth=true', '--nologo', '-v:q'], {
    cwd: path.join(__dirname, '../..'), encoding: 'utf8'
});
if (result.error) throw result.error;
const diagnostics = (result.stdout + result.stderr).split(/\r?\n/).filter(line => /\b(?:CS|RZ|MSB|NETSDK)\d{4}\b/.test(line));
assert.equal(result.status, 1, 'InvalidWidth.razor must fail compilation');
assert.ok(diagnostics.length && diagnostics.every(line =>
    /InvalidWidth\.razor.*CS(?:1503|0029).*DateTime.*(?:decimal|Decimal)/i.test(line)), diagnostics.join('\n'));
console.log('Passed WEB-071 native invalid WidthPercent rejected by the compiler');
