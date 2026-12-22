const { assert, local, run: runBrowserCases } = require('../shared/browser.cjs');
const host = local(process.env.EXP_URL || 'http://127.0.0.1:5310');

function run(cases) {
    return runBrowserCases(cases.map(([name, path, test]) => [name, local(path, host), async ctx => {
        const { field } = ctx;
        const date = field('#first-deliveryDate');
        const trigger = field('#first-order .rz-datepicker-trigger');
        const popup = field('body > .rz-datepicker-popup-container');
        const day = iso => popup.locator('[id$="-day-' + iso + '"]');
        const open = async () => {
            await trigger.click();
            await popup.waitFor();
            assert.equal(await popup.getAttribute('id'), await trigger.getAttribute('aria-controls'));
        };
        await field('#first-personalize:enabled').waitFor();
        await field('#first-deliveryDate:enabled').waitFor();
        await test({ ...ctx, date, trigger, popup, day, open });
    }]));
}

module.exports = { assert, run };
