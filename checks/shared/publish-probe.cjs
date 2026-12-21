// Shared Windows x64 publisher for independent trimming experiments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const cache = process.env.NUGET_PACKAGES || path.join(os.homedir(), '.nuget', 'packages');

function run(command, args) {
    const result = spawnSync(command, args, {
        encoding: 'utf8', cwd: root, timeout: 240000,
        env: { ...process.env, DOTNET_CLI_UI_LANGUAGE: 'en' }
    });
    if (result.error) throw result.error;
    const lines = (result.stdout + result.stderr).split(/\r?\n/).filter(Boolean);
    if (result.status !== 0) throw new Error(lines.join('\n') || 'Unexpected exit ' + result.status);
    return lines;
}

function publish(work, project, variant, marker, extra = []) {
    const dir = path.join(work, variant);
    const output = path.join(dir, 'published');
    const trimmed = variant !== 'baseline';
    const options = ['publish', project, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true',
        '--source', cache, '--artifacts-path', path.join(dir, 'artifacts'), '-o', output,
        '--nologo', '-v:minimal', '-p:NuGetAudit=false', '-p:PublishTrimmed=' + trimmed];
    if (trimmed) options.push('-p:TrimMode=full');

    const log = run('dotnet', [...options, ...extra]);
    const warnings = log.filter(line => /\bwarning\b/i.test(line));
    for (const warning of warnings) console.log(variant, warning);

    // Check an unreachable type in the executable assembly, independently of the flag.
    const name = path.basename(project, '.csproj');
    const app = fs.readFileSync(path.join(output, name + '.dll'));
    assert.equal(app.includes(marker), !trimmed, 'Unexpected linker result for ' + variant);
    return { exe: path.join(output, name + '.exe'), warnings };
}

function withWorkspace(name, verify) {
    assert.equal(process.platform, 'win32', 'Run the published win-x64 executables on Windows');
    const parent = path.join(root, 'bin', name);
    fs.mkdirSync(parent, { recursive: true });
    const work = fs.mkdtempSync(path.join(parent, 'run-'));
    verify(work);

    // Keep failed runs for inspection. Only remove the directory created above.
    assert.equal(path.dirname(fs.realpathSync(work)), fs.realpathSync(parent));
    fs.rmSync(work, { recursive: true });
}

module.exports = { run, publish, withWorkspace };
