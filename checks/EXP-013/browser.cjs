const assert = require('node:assert/strict');
const { popupWorkflows } = require('../shared/popup-workflows.cjs');

const standalone = new URL(process.env.EXP_URL || 'http://127.0.0.1:5315');
const configured = new URL(process.env.CONFIGURED_URL || 'http://127.0.0.1:5316');

const { run } = popupWorkflows({
    standalone, configured, modulePath: '/popupGuard.js',
    async startup(page, f, origin) {
        await f.field('[data-retry]').waitFor();
        assert.equal(await f.input.isEnabled(), false);
        await f.call('[data-api]');
        await f.call('[data-layout]');
        if (origin === configured) await f.call('#first-personalize');
        await f.queued();
        await f.width(50);
        await f.wait('[data-attempts]', 0);
        assert.equal(await f.field('[data-select-item]').count(), 0);
        await f.click('[data-retry]');
        await f.applied(40);
    },
    async duplicate(page, f) {
        const refused = await f.field('[data-surface]').evaluate(async el => {
            const module = await import('/popupGuard.js');
            try { module.connect(el).dispose(); }
            catch (error) { return error.message === 'Business fields already protected.'; }
            return false;
        });
        assert.ok(refused);
    }
});

run();
