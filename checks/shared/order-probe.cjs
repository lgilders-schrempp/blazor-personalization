// Wrap the real module only in this test page. Count JS invocations, including redundant
// reads that produce no resolution. A test can also delay a reply after the DOM was read.
async function observeReads(page) {
    await page.route(url => url.pathname.endsWith('/SivasScreen.razor.js') && !url.searchParams.has('original'),
        route => route.fulfill({
            contentType: 'text/javascript',
            body: `
                import { createReader as create } from './SivasScreen.razor.js?original';
                const probe = globalThis.orderProbe = { form: 0, other: 0 };
                export function createReader(registry) {
                    const reader = create(registry);
                    const read = reader.read.bind(reader);
                    reader.read = (markers, ...args) => {
                        probe[markers[0]?.closest('form') ? 'form' : 'other']++;
                        const result = read(markers, ...args);
                        if (!probe.hold) return result;
                        probe.hold = false;
                        return new Promise(resolve => {
                            probe.release = () => { delete probe.release; resolve(result); };
                        });
                    };
                    return reader;
                }
            `
        }));
}

module.exports = { observeReads };
