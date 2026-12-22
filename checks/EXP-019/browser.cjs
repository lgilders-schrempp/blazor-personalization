// Start the staged host once. Observe the actual renderer, not just wrapper GUIDs.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cases = { ...require('./identity.cjs'), ...require('./layout.cjs') };
const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(cases);
assert.ok(names.length && names.every(k => Object.hasOwn(cases, k)));
const out = path.resolve(__dirname, '../../obj/Exp019Lab');
const cwd = path.join(out, 'experiments/EXP-019');
const snapshots = path.join(out, 'screens');
fs.mkdirSync(snapshots, { recursive: true });

const host = spawn(path.join(cwd, 'bin/Release/net10.0/EXP-019.exe'),
    ['--environment', 'Development', '--urls', 'http://127.0.0.1:0'], {
        cwd, windowsHide: true, env: {
            ...process.env, Logging__LogLevel__Default: 'Warning',
            'Logging__LogLevel__Microsoft.Hosting.Lifetime': 'Information',
            'Logging__LogLevel__Microsoft.AspNetCore.Components.RenderTree.Renderer': 'Debug',
            Logging__Console__FormatterOptions__ColorBehavior: 'Disabled'
        }
    });
const events = [];
let errors = 0;
const started = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Local host unavailable')), 20000);
    host.on('error', reject);
    host.stderr.on('data', () => errors++);
    readline.createInterface({ input: host.stdout }).on('line', line => {
        const url = line.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/);
        if (url) { clearTimeout(timeout); resolve(url[1]); }
        if (/^\s*(fail|crit):/.test(line)) errors++;
        const match = line.match(/(Initializing|Disposing) component (\d+)(?: \(| of type )[\w.]*\.(InputText|InputDate|InputNumber|RadzenTextBox|RadzenDatePicker|SivasTextBox|SivasInputText|SivasDatePicker|SivasInputDate|DateInput|Stateful|ValidationMessage)\b/);
        if (match) events.push({ action: match[1], id: Number(match[2]), type: match[3] });
    });
});

async function run() {
    const url = await started;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    const results = [];
    console.log('Chrome', browser.version());
    try {
        for (const adapter of ['native', 'radzen']) {
            for (const mode of ['nested', 'flat', 'slots']) {
                for (const name of names) {
                    const page = await browser.newPage({ viewport: { width: 1280, height: 980 } });
                    page.setDefaultTimeout(9000);
                    const issues = [];
                    page.on('pageerror', e => issues.push(e.message));
                    page.on('console', e => { if (e.type() === 'error') issues.push(e.text().slice(0, 180)); });
                    const key = [adapter, mode, name].join('/');
                    const start = events.length;
                    const entry = { adapter, mode, name };
                    try {
                        await page.goto(url + '/' + mode + '/' + adapter);
                        await page.locator('#arrival:enabled').waitFor();
                        await page.locator('#memo').waitFor();
                        await page.waitForFunction(() => document.querySelector('#layout').textContent.includes('version'));
                        await page.evaluate(() => document.fonts.ready.then(() => true));
                        assert.equal(await page.locator('[data-sivas-section]').getAttribute('data-mode'),
                            mode === 'nested' ? null : mode, 'Stage EXP-019 before running');
                        const editor = adapter === 'native' ? 'InputDate' : 'RadzenDatePicker';
                        assert.ok(events.slice(start).some(e => e.type === editor && e.action === 'Initializing'),
                            'Renderer diagnostics missing');
                        entry.observations = await cases[name]({ page, events, adapter, mode, snapshots });
                        assert.deepEqual(issues, []);
                        entry.passed = true;
                        console.log('PASS', key, JSON.stringify(entry.observations ?? {}));
                    } catch (e) {
                        entry.passed = false;
                        console.error('FAIL', key, e.stack.split('\n').slice(0, 10).join('\n'), issues);
                    } finally {
                        results.push(entry);
                        await page.close();
                    }
                }
            }
        }
    } finally { await browser.close(); }
    const failed = results.filter(r => !r.passed).length;
    console.log('Passed:', results.length - failed, 'Failed:', failed, 'Host errors:', errors);
    if (!requested.length) fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
    assert.equal(results.length, 6 * names.length);
    assert.equal(failed + errors, 0);
}

run().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => host.kill());
