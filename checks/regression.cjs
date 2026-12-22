const { execFile, spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const root = path.resolve(__dirname, '..');
const windows = process.platform === 'win32';
const active = new Set();
const [mode = 'all', ...names] = process.argv.slice(2);
const standalone = ['checks/Configurator/Host', 'CONFIGURATOR_URL', 'STANDALONE_URL'];
const guardOnly = ['checks/WEB-067/GuardOnly', 'GUARD_ONLY_URL'];
const configuratorOnly = ['checks/WEB-067/ConfiguratorOnly', 'CONFIGURATOR_ONLY_URL'];
const consumers = [configuratorOnly,
    ['checks/WEB-067/RadzenOnly', 'RADZEN_ONLY_URL'],
    ['checks/WEB-067/BlazorOnly', 'BLAZOR_ONLY_URL'],
    ['checks/WEB-067/Combined', 'CURRENT_COMBINED_URL'],
    ['checks/WEB-067/NativeOnly', 'NATIVE_ONLY_URL'],
    ['checks/WEB-067/NativeConfigured', 'NATIVE_CONFIGURED_URL'],
    standalone
];
const reference = ['samples/Sivas.Personalization.Reference', 'REFERENCE_URL'];

let interrupt;
let interrupted = false;
const interruption = new Promise(resolve => { interrupt = resolve; });
for (const [signal, status] of [['SIGINT', 130], ['SIGTERM', 143], ...(windows ? [['SIGBREAK', 131]] : [])]) {
    process.on(signal, () => {
        interrupted = true;
        process.exitCode = status;
        interrupt(new Error(`Interrupted by ${signal}.`));
    });
}

function launch(label, command, args, options = {}) {
    const child = spawn(command, args, {
        cwd: root, windowsHide: true, detached: true, stdio: 'inherit', ...options
    });
    active.add(child);
    const done = new Promise(resolve => {
        child.once('error', error => resolve({ error: new Error(`${label} could not start (${error.code}).`) }));
        child.once('exit', (code, signal) => {
            resolve({ error: code === 0 ? undefined : new Error(`${label} exited with ${signal || code}.`) });
        });
        child.once('close', () => active.delete(child));
    });
    return { child, done };
}

// Every child starts in its own process group. On Windows, include descendants
// such as Chromium and MSBuild workers when an interrupted check is stopped.
async function stop(child) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    const closed = new Promise(resolve => child.once('close', resolve));
    if (windows) {
        const killed = await new Promise(resolve => {
            execFile('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true },
                error => resolve(!error));
        });
        if (!killed) child.kill();
    } else {
        try { process.kill(-child.pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    await closed;
}

async function run(label, command, args, overrides) {
    console.log(`Running ${label}`);
    const { done } = launch(label, command, args, { env: { ...process.env, ...overrides } });
    const error = await Promise.race([done.then(result => result.error), interruption]);
    if (error) throw error;
}

function assembly(project) {
    const dll = path.join(root, project, 'bin', 'Release', 'net10.0', `${path.basename(project)}.dll`);
    if (!existsSync(dll)) throw new Error(`Missing ${path.relative(root, dll)}. Build Release first.`);
    return dll;
}

// Let Kestrel bind an unused loopback port atomically. An explicit URL still
// has to be opened by our own process, even if a different host is already up.
function endpoint(variable, alias) {
    const value = process.env[variable] || (alias && process.env[alias]) || 'http://127.0.0.1:0';
    const url = new URL(value);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error(`${variable} must be a loopback HTTP address.`);
    }
    if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
    return url;
}

async function waitForHost({ child, done }, project, url) {
    // Read the owning process's startup message so a bind race cannot point
    // this run at a different server. Keep other host output out of the report.
    const lines = readline.createInterface({ input: child.stdout });
    let timer;
    const listening = new Promise(resolve => {
        timer = setTimeout(() => resolve(new Error(`${project} did not start listening on ${url}.`)), 30000);
        lines.on('line', line => {
            const match = line.trim().match(/^Now listening on: (http:\/\/\S+)$/);
            if (!match) return;
            const bound = new URL(match[1]);
            if (bound.hostname === url.hostname && (url.port === '0' || bound.port === url.port))
                resolve(bound.origin);
        });
    });
    try {
        const result = await Promise.race([listening, interruption,
            done.then(result => result.error || new Error(`${project} stopped before startup.`))]);
        if (result instanceof Error) throw result;
        return result;
    } finally {
        clearTimeout(timer);
        lines.close();
        child.stdout.resume();
    }
}

async function withHosts(configurations, check) {
    const overrides = {};
    const hosts = [];
    try {
        for (const [project, variable, alias] of configurations) {
            const dll = assembly(project);
            const target = endpoint(variable, alias);
            const host = launch(project, 'dotnet', [dll, '--environment', 'Development', '--urls', target.origin,
                '--Logging:LogLevel:Microsoft.Hosting.Lifetime=Information',
                '--Logging:Console:FormatterName=simple', '--Logging:Console:FormatterOptions:ColorBehavior=Disabled'],
            { cwd: path.join(root, project), stdio: ['ignore', 'pipe', 'ignore'] });
            hosts.push(host);
            const url = await waitForHost(host, project, target);
            overrides[variable] = url;
            if (alias) overrides[alias] = url;
        }
        const stopped = hosts.map(({ done }) => done.then(({ error }) => {
            throw error || new Error('A browser check host stopped unexpectedly.');
        }));
        await Promise.race([check(overrides), ...stopped]);
    } finally {
        await Promise.all(hosts.map(({ child }) => stop(child)));
    }
}

function script(file, args = [], overrides) {
    return run(file, process.execPath, [file, ...args], overrides);
}

async function main() {
    const focused = ['configurator', 'lifecycle', 'reference', 'guard'];
    if (![...focused, 'all', 'consumers'].includes(mode) || (names.length && !focused.includes(mode))) {
        throw new Error('Usage: node checks/regression.cjs [all | consumers | (configurator | lifecycle | reference | guard) [case names...]]');
    }
    if (mode === 'guard') {
        return withHosts([guardOnly], env => script('checks/WEB-067/guard.cjs', names, env));
    }
    if (mode === 'configurator') {
        return withHosts([standalone], env => script('checks/Configurator/browser.cjs', names, env));
    }
    if (mode === 'lifecycle') {
        return withHosts([configuratorOnly],
            env => script('checks/Reference/lifecycle.cjs', names, env));
    }
    if (mode === 'reference') {
        return withHosts([reference], env => script('checks/Reference/browser.cjs', names, env));
    }
    if (mode === 'all') {
        for (const library of ['Core', 'Native', 'Radzen']) {
            const project = `checks/Sivas.Personalization.${library}.Checks`;
            await run(project, 'dotnet', [assembly(project)]);
        }
        await script('checks/WEB-067/dependencies.cjs');
        await script('checks/WEB-067/typed-layout.cjs');
        // Run the long gesture matrix before starting the other hosts.
        await withHosts([standalone], env => script('checks/Configurator/browser.cjs', [], env));
    }
    await withHosts([guardOnly], env => script('checks/WEB-067/guard.cjs', [], env));
    await withHosts(consumers, async env => {
        await script('checks/WEB-067/browser.cjs', [], env);
        await script('checks/Reference/lifecycle.cjs', [], env);
    });
    if (mode === 'all') {
        await withHosts([reference], env => script('checks/Reference/browser.cjs', [], env));
    }
}

main().catch(error => {
    console.error(error.message);
    if (!interrupted) process.exitCode = 1;
}).finally(() => Promise.all([...active].map(stop))).catch(error => {
    console.error(`Child cleanup failed (${error.code}).`);
    process.exitCode = 1;
});
