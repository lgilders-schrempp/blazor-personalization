// Publish the same Core-only consumer in two modes and require the complete
// numeric matrix to succeed with reflection enabled and disabled respectively.
const assert = require('node:assert/strict');
const { run, publish, withWorkspace } = require('../shared/publish-probe.cjs');

const project = 'experiments/EXP-018/EXP-018.csproj';
const tests = ['NumericVersion', 'ExactWidthLimits', 'ExactOrderLimits',
    'NumericRecovery', 'NumericCulture', 'NumericReplay'];

withWorkspace('Exp018', work => {
    for (const variant of ['baseline', 'trimmed']) {
        const { exe, warnings } = publish(work, project, variant, 'Exp018UnusedMarker');
        assert.deepEqual(warnings, [], 'Unexpected Core publish warning');
        const lines = run(exe, []);
        const reflection = variant === 'baseline' ? 'True' : 'False';
        assert.deepEqual(lines, ['JSON reflection=' + reflection, ...tests.map(test => 'PASS ' + test)]);
        console.log(variant, ...lines);
    }
});
