// Compare end-to-end delay on two local Interactive Server hosts. The
// observation interval models user time. It is not a delivery deadline.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const current = new URL(process.env.EXP_URL || 'http://127.0.0.1:5313');
const review = new URL(process.env.REVIEW_URL || 'http://127.0.0.1:5312');
for (const url of [current, review])
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const scenarios = { review, business: current, interaction: new URL('/interaction', current),
    explicit: new URL('/explicit', current) };
const interval = 600;

async function measure(browser, policy, active) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
    try {
        await page.goto(scenarios[policy].href);
        const first = page.locator('#first-order');
        const reference = first.locator('#first-reference');
        await first.locator('[data-sivas-content]:not([disabled]):not([inert])').waitFor();
        await reference.waitFor();
        if (active) await reference.fill('In progress');

        // Sample actual group, width and both guards at frame boundaries.
        // Fire the incoming revision without moving focus out of the editor.
        const waiting = await first.evaluate(async (root, interval) => {
            const field = s => root.querySelector(s);
            const sample = window.sample = { start: performance.now() };
            for (const selector of ['[data-submit]', '[data-apply]']) {
                root.addEventListener('click', event => {
                    if (event.target.closest(selector)) sample.action = performance.now();
                }, true);
            }
            field('[data-v1]').click();
            const check = () => {
                if (field('[data-group=dispatch] [data-item=deliveryDate][data-width="40"]') &&
                    field('[data-sivas-content]:not([disabled]):not([inert])') &&
                    !field('[data-surface][inert]') && field('[data-usage]').textContent.trim() === '1/1') {
                    sample.done = performance.now();
                } else requestAnimationFrame(check);
            };
            requestAnimationFrame(check);
            await new Promise(resolve => setTimeout(resolve, interval));
            return !sample.done;
        }, interval);

        const automatic = policy === 'interaction' && !active;
        if (!automatic) assert.ok(waiting, 'Unexpected delivery during the observation interval');
        if (active) {
            assert.equal(await reference.inputValue(), 'In progress');
            assert.ok(await reference.evaluate(el => document.activeElement === el));
        }
        if (active || policy === 'business' || policy === 'review') {
            await first.locator('[data-submit]').click();
            await page.waitForFunction(() => document.querySelector('[data-saves]').textContent.trim() === '1');
        }
        if (policy === 'explicit') {
            await first.locator('[data-sivas-content]:not([disabled]):not([inert])').waitFor();
            await first.locator('[data-apply]').click();
        }
        await page.waitForFunction(() => !!window.sample.done);
        if (active) {
            // EXP-010 displays the reference in Review, outside its saved date/carrier summary.
            const value = policy === 'review' ? '[data-item=reference] .review-value' : '[data-saved]';
            assert.match(await first.locator(value).innerText(), /In progress/);
        }
        const { start, action, done } = await page.evaluate(() => window.sample);
        assert.ok(automatic || (action && action <= done));
        assert.deepEqual(errors, []);
        return { waiting, total: Math.round(done - start), after: Math.round(done - (action ?? start)) };
    } finally { await page.close(); }
}

async function run() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    const data = {};
    try {
        for (let round = 1; round <= 3; round++) {
            for (const policy of Object.keys(scenarios)) {
                for (const active of [false, true]) {
                    const key = policy + (active ? ' editing' : ' idle');
                    const result = await measure(browser, policy, active);
                    (data[key] ??= []).push(result);
                    console.log('Round', round, key, result);
                }
            }
        }
        for (const [key, samples] of Object.entries(data)) {
            const median = property => samples.map(s => s[property]).sort((a, b) => a - b)[1];
            console.log(key, 'pending', samples.filter(s => s.waiting).length, 'of 3 at', interval,
                'ms, median total', median('total'), 'ms, from final action', median('after'), 'ms');
        }
    } finally { await browser.close(); }
}

run();
