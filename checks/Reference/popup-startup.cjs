const assert = require('node:assert/strict');

const isGuardModule = url => url.pathname.endsWith('/SivasPopupGuard.razor.js');

async function checkPopupStartup(page, fault) {
    const form = page.locator('[data-sivas-business]');
    const retry = page.getByRole('button', { name: 'Retry', exact: true });
    let attempts = 0;
    await page.route(url => isGuardModule(url) && url.search !== '?actual', route => {
        attempts++;
        if (fault === 'import') {
            // A failed module evaluation is cached under its original URL.
            return attempts === 1
                ? route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Unavailable");' })
                : route.continue();
        }
        return route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from './SivasPopupGuard.razor.js?actual';
            let first = true;
            export function connect(...args) {
                const connection = original(...args);
                if (first) {
                    first = false;
                    throw new Error('Dropped a successful connection reply');
                }
                return connection;
            }` });
    });
    await page.reload();
    await retry.waitFor();
    assert.equal(await form.count(), 0);
    await retry.click();
    await form.waitFor();
    assert.equal(await retry.count(), 0);
    assert.equal(attempts, fault === 'import' ? 2 : 1);
}

module.exports = { checkPopupStartup };
