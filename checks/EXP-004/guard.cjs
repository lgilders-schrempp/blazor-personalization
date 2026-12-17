const assert = require('node:assert/strict');
const run = require('./business.cjs');

async function mountGuardRoots(page) {
    await page.evaluate(async () => {
        const guard = await import('/_content/Sivas.Personalization.Blazor/SivasPersonalization.razor.js');
        const roots = {};
        for (const owner of ['first', 'second']) {
            const root = document.createElement('fieldset');
            root.id = 'guard-' + owner;
            root.innerHTML = '<form novalidate><input value="Original"><input type="number"><input type="date"></form>';
            document.body.append(root);
            const form = root.querySelector('form');
            const note = form.querySelector('input');
            const events = [];
            for (const name of ['beforeinput', 'input', 'change', 'submit']) {
                form.addEventListener(name, event => {
                    events.push(event.type);
                    if (event.type === 'submit') event.preventDefault();
                });
            }
            guard.watch(root);
            roots[owner] = { root, form, note, events };
        }
        const outside = document.createElement('button');
        outside.id = 'guard-outside';
        outside.textContent = 'Outside the watched forms';
        document.body.append(outside);
        window.guardFixture = { guard, roots };
    });
}

async function nativeReadiness({ page, field }) {
    await mountGuardRoots(page);
    const decide = (lease, mode, committed) => page.evaluate(({ lease, mode, committed }) => {
        const { guard, roots: { first: { root } } } = window.guardFixture;
        const acquired = guard.tryLock(root, lease, mode);
        if (acquired) guard.release(root, lease, committed);
        return acquired;
    }, { lease, mode, committed });

    const optional = await page.locator('#guard-first input[type=number], #guard-first input[type=date]')
        .evaluateAll(editors => editors.map(editor => [editor.type, editor.value, editor.validity.badInput]));
    assert.deepEqual(optional, [['number', '', false], ['date', '', false]]);
    assert.equal(await decide(1, 'clean', false), true, 'Empty optional number and date allow entry');

    const note = page.locator('#guard-first input:not([type])');
    await note.fill('Temporary draft');
    assert.equal(await decide(2, 'save', false), false, 'Save waits for a buffered edit');
    await note.fill('Original');
    await field('guard-outside').focus();
    assert.equal(await note.inputValue(), 'Original');
    const editEvents = await page.evaluate(() => window.guardFixture.roots.first.events
        .filter(type => type !== 'beforeinput'));
    assert.deepEqual(editEvents, ['input', 'input'],
        'Returning to the original value emits input but no change on native blur');
    assert.equal(await decide(3, 'clean', false), false, 'The edit stays dirty after returning to the original value');
    assert.equal(await decide(4, 'save', false), true, 'Blur settles the editor even without change');
    assert.equal(await decide(5, 'clean', false), false, 'Releasing a rejected save preserves dirty state');
    assert.equal(await decide(6, 'save', true), true);
    assert.equal(await decide(7, 'clean', false), true, 'A matching accepted save clears dirty state');

    const number = page.locator('#guard-first input[type=number]');
    await number.focus();
    await page.keyboard.type('-');
    await number.dispatchEvent('change', { bubbles: true });
    assert.deepEqual(await number.evaluate(editor => [editor.value, editor.validity.badInput]), ['', true]);
    assert.equal(await decide(8, 'save', false), false, 'Save rejects a native incomplete number even after change');
    assert.equal(await decide(9, 'discard', true), true, 'Discard can lock despite native invalid input');
    await number.fill('');
    await field('guard-outside').focus();
    assert.deepEqual(await number.evaluate(editor => [editor.value, editor.validity.badInput]), ['', false]);
    assert.equal(await decide(10, 'save', true), true, 'Save accepts the same optional number after it is cleared');

    const date = page.locator('#guard-first input[type=date]');
    await date.press('1');
    await date.dispatchEvent('change', { bubbles: true });
    assert.deepEqual(await date.evaluate(editor => [editor.value, editor.validity.badInput]), ['', true]);
    assert.equal(await decide(11, 'save', false), false, 'Save rejects a native incomplete date even after change');
    await date.fill('');
    await field('guard-outside').focus();
    assert.deepEqual(await date.evaluate(editor => [editor.value, editor.validity.badInput]), ['', false]);
    assert.equal(await decide(12, 'save', true), true, 'Save accepts the same optional date after it is cleared');

    await note.focus();
    await note.evaluate(editor => {
        editor.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        editor.dispatchEvent(new InputEvent('input', {
            bubbles: true, data: '字', inputType: 'insertCompositionText', isComposing: true
        }));
    });
    await field('guard-outside').focus();
    assert.equal(await field('guard-outside').evaluate(button => document.activeElement === button), true);
    assert.equal(await decide(13, 'save', false), false, 'Focusout does not settle an active composition');
    await note.evaluate(editor =>
        editor.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '字' })));
    assert.equal(await decide(14, 'save', true), true, 'An ended composition can be saved');
    assert.equal(await decide(15, 'clean', false), true);
}

async function leaseIsolationAndTeardown({ page }) {
    await mountGuardRoots(page);
    const locked = await page.evaluate(() => {
        const { guard, roots: { first, second } } = window.guardFixture;
        const exercise = ({ note, form }) => {
            const accepted = ['beforeinput', 'input', 'change'].map(name =>
                note.dispatchEvent(new Event(name, { bubbles: true, cancelable: true })));
            form.requestSubmit();
            return accepted;
        };

        const acquiredFirst = guard.tryLock(first.root, 1, 'clean');
        const acquiredSecond = guard.tryLock(second.root, 1, 'clean');
        guard.release(second.root, 1, false);
        const firstProtected = first.root.inert;
        const secondReleased = !second.root.inert;
        const firstDelivery = exercise(first);
        const secondDelivery = exercise(second);
        guard.release(first.root, 1, false);
        const reacquiredFirst = guard.tryLock(first.root, 2, 'clean');
        guard.release(first.root, 1, true);
        const protectedAfterStaleRelease = first.root.inert;
        const staleDelivery = exercise(first);
        return {
            acquiredFirst, acquiredSecond, firstProtected, secondReleased, firstDelivery, secondDelivery,
            reacquiredFirst, protectedAfterStaleRelease, staleDelivery,
            firstEvents: first.events.slice(), secondEvents: second.events.slice()
        };
    });
    assert.deepEqual(locked, {
        acquiredFirst: true, acquiredSecond: true, firstProtected: true, secondReleased: true,
        firstDelivery: [false, false, false], secondDelivery: [true, true, true],
        reacquiredFirst: true, protectedAfterStaleRelease: true, staleDelivery: [false, false, false],
        firstEvents: [], secondEvents: ['beforeinput', 'input', 'change', 'submit']
    });

    await page.evaluate(() => window.guardFixture.roots.first.root.remove());
    await page.waitForFunction(() => window.guardFixture.roots.first.root.inert === false);
    const reattached = await page.evaluate(() => {
        const { guard, roots: { first, second } } = window.guardFixture;
        document.body.append(first.root);
        const detachedWatchWasRemoved = !guard.tryLock(first.root, 3, 'clean');
        first.note.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        first.form.requestSubmit();

        // The connected sibling still owns its dirty state after the observer disposes the first root.
        const siblingStillDirty = !guard.tryLock(second.root, 2, 'clean');
        const siblingCanSave = guard.tryLock(second.root, 3, 'save');
        guard.release(second.root, 3, true);

        guard.watch(first.root);
        const canWatchAgain = guard.tryLock(first.root, 4, 'clean');
        const inertAfterRewatch = first.root.inert;
        guard.dispose(first.root);
        return {
            detachedWatchWasRemoved, siblingStillDirty, siblingCanSave, canWatchAgain, inertAfterRewatch,
            firstEvents: first.events.slice(), firstReleasedByDispose: !first.root.inert
        };
    });
    assert.deepEqual(reattached, {
        detachedWatchWasRemoved: true, siblingStillDirty: true, siblingCanSave: true,
        canWatchAgain: true, inertAfterRewatch: true,
        firstEvents: ['change', 'submit'], firstReleasedByDispose: true
    });
}

async function orderScreenIsolation({ page, click }) {
    const first = page.locator('[data-owner="first"]');
    const second = page.locator('[data-owner="second"]');
    const waitForText = (owner, id, expected) => page.waitForFunction(([owner, id, expected]) =>
        document.querySelector('[data-owner="' + owner + '"] #' + id)?.innerText === expected,
        [owner, owner === 'second' ? 'second-' + id : id, expected]);
    const waitForMode = (owner, mode) => waitForText(owner, 'mode', mode);
    const waitUntilEditable = owner => page.waitForFunction(owner => {
        const region = document.querySelector('[data-owner="' + owner + '"] .business');
        return region && !region.inert && !region.disabled && !region.matches(':disabled');
    }, owner);

    await waitUntilEditable('first');
    await waitUntilEditable('second');
    await first.locator('#carrier').fill('Uncommitted first carrier');
    await page.keyboard.press('Alt+5');
    await waitForMode('first', 'Unsaved changes');
    assert.equal(await first.locator('#model-carrier').innerText(), 'Nord Cargo');
    assert.equal(await first.locator('#carrier').inputValue(), 'Uncommitted first carrier');
    assert.equal(await second.locator('#second-mode').innerText(), 'Editing');

    await second.locator('#second-personalize').click();
    await waitForMode('second', 'Preview');
    await click('toggle-first');
    await first.locator('fieldset[aria-label="Order fields"]').waitFor({ state: 'detached' });
    assert.equal(await second.locator('#second-mode').innerText(), 'Preview');
    await second.locator('#second-cancel-layout').click();
    await waitForMode('second', 'Editing');
    await waitUntilEditable('second');

    await click('toggle-first');
    await waitForMode('first', 'Editing');
    await waitUntilEditable('first');
    assert.equal(await first.locator('#carrier').inputValue(), 'Nord Cargo');
    await first.locator('#personalize').click();
    await waitForMode('first', 'Preview');
    await waitUntilEditable('second');
    assert.equal(await second.locator('#second-mode').innerText(), 'Editing');
    await second.locator('#second-carrier').fill('Second order still editable');
    await second.locator('#second-carrier').press('Tab');
    await waitForText('second', 'model-carrier', 'Second order still editable');
    assert.equal(await first.locator('#mode').innerText(), 'Preview');
}

// Hold only the reply to the real browser lock. Blazor has not rendered disabled
// controls yet, so the guard must already prevent a programmatic submission.
async function delayedLock({ page, click, wait, field }) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import * as guard from './SivasPersonalization.razor.js?original';
            export { watch, release, dispose } from './SivasPersonalization.razor.js?original';
            export async function tryLock(...args) {
                if (window.holdBefore) await new Promise(resolve => window.resumeBefore = resolve);
                const result = guard.tryLock(...args);
                if (window.holdAfter) await new Promise(resolve => window.resumeAfter = resolve);
                return result;
            }` }));
    await page.reload();
    await wait('resolutions', '1');
    await page.evaluate(() => window.holdBefore = true);
    await click('personalize');
    await page.waitForFunction(() => !!window.resumeBefore);
    await field('carrier').fill('Arrived during entry');
    await page.evaluate(() => { window.holdBefore = false; window.resumeBefore(); });
    await wait('mode', 'Unsaved changes');
    assert.equal(await field('carrier').inputValue(), 'Arrived during entry');
    await click('discard');
    await wait('mode', 'Preview');
    await click('cancel-layout');
    await page.waitForFunction(() => !document.querySelector('.business').inert);
    await page.evaluate(() => window.holdAfter = true);
    await click('personalize');
    await page.waitForFunction(() => !!window.resumeAfter);
    const protectedBeforeRender = await page.evaluate(() => {
        const root = document.querySelector('.business');
        root.querySelector('form').requestSubmit();
        const editor = root.querySelector('#carrier');
        editor.dispatchEvent(new Event('change', { bubbles: true }));
        window.resumeAfter();
        return [root.inert, root.disabled];
    });
    assert.deepEqual(protectedBeforeRender, [true, false]);
    await wait('mode', 'Preview');
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('changes').innerText(), '0 / 0');
}

run([
    ['Input and submission during lock acquisition', '/', delayedLock],
    ['Native optional input and buffered edit readiness', '/checklist', nativeReadiness],
    ['Guard lease isolation and DOM teardown', '/checklist', leaseIsolationAndTeardown],
    ['Order screen isolation across disposal and remount', '/isolation', orderScreenIsolation]
]);
