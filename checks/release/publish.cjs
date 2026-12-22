// Publish the same Core-only consumer in two modes and require the complete
// numeric matrix to succeed with reflection enabled and disabled respectively.
const assert = require('node:assert/strict');
const { run, publish, withWorkspace } = require('../shared/publish-probe.cjs');

const project = 'checks/release/Core/Numeric.csproj';
const tests = ['NumericVersion', 'ExactWidthLimits', 'ExactOrderLimits',
    'NumericRecovery', 'NumericCulture', 'NumericReplay'];

withWorkspace('PublishChecks', work => {
    for (const variant of ['baseline', 'trimmed']) {
        const { exe, warnings } = publish(work, project, variant, 'NumericUnusedMarker');
        assert.deepEqual(warnings, [], 'Unexpected Core publish warning');
        const lines = run(exe, []);
        const reflection = variant === 'baseline' ? 'True' : 'False';
        assert.deepEqual(lines, ['JSON reflection=' + reflection, ...tests.map(test => 'PASS ' + test)]);
        console.log(variant, ...lines);
    }
    // Exercise the same forwarding assertion as the ordinary native suite after linking.
    const { exe, warnings } = publish(work, 'checks/release/Native/Direct.csproj', 'direct', 'DirectUnusedMarker');
    assert.deepEqual(warnings, [], 'Unexpected native publish warning');
    assert.deepEqual(run(exe, []), ['Passed native-custom-event']);
    console.log('Passed direct forwarding in the trimmed native adapter');
});
