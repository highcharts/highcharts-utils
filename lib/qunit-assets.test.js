import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import hbs from 'hbs';
import { JSDOM } from 'jsdom';
import { qunitAssets, qunitScript } from './qunit-assets.js';

const legacyScript = new URL(
    '../public/javascripts/vendor/qunit-2.0.1.js',
    import.meta.url
);
const assertionPlugin = readFileSync(new URL(
    '../public/javascripts/qunit-plugins.js',
    import.meta.url
), 'utf8');

for (const [version, script] of [
    ['2.0.1', legacyScript],
    ['3.0.0', qunitAssets[qunitScript]]
]) {
    test(`QUnit ${version} safely parses query parameter names`, async () => {
        const dom = new JSDOM('<div id="qunit-fixture"></div>', {
            runScripts: 'outside-only',
            url: 'http://localhost/?%5F%5Fproto%5F%5F=first&__proto__=second&' +
                'constructor=literal&toString=text&empty=&empty=second&' +
                'repeat=one&repeat=two&flag&greeting=hello+world%21'
        });
        const { window } = dom;
        try {
            window.scrollTo = () => {};
            window.eval(readFileSync(script, 'utf8'));
            const { QUnit } = window;
            QUnit.config.autostart = false;

            assert.equal(QUnit.version, version);
            assert.equal(Object.getPrototypeOf(QUnit.urlParams), null);
            assert.deepEqual(JSON.parse(JSON.stringify(QUnit.urlParams)), {
                ['__proto__']: ['first', 'second'],
                constructor: 'literal',
                toString: 'text',
                empty: ['', 'second'],
                repeat: ['one', 'two'],
                flag: true,
                greeting: 'hello world!'
            });
            assert.deepEqual(Object.keys(window.Object.prototype), []);

            const finished = new Promise(resolve => QUnit.done(resolve));
            QUnit.test('ordinary assertions still run', assert => assert.ok(true));
            QUnit.start();
            const { passed, failed } = await finished;
            assert.deepEqual({ passed, failed }, { passed: 1, failed: 0 });
        } finally {
            window.close();
        }
    });

    test(`QUnit ${version} reports custom assertion source lines`, async () => {
        const dom = new JSDOM('', { runScripts: 'outside-only' });
        const { window } = dom;
        try {
            window.scrollTo = () => {};
            window.eval(readFileSync(script, 'utf8'));
            const { QUnit } = window;
            QUnit.config.autostart = false;
            window.eval(assertionPlugin);
            await new Promise(resolve => {
                window.document.addEventListener('DOMContentLoaded', resolve);
            });

            const sources = [];
            QUnit.log(({ source }) => sources.push(source?.split('\n')[0]));
            window.eval([
                `QUnit.test('custom assertions', assert => {`,
                '    assert.close(1, 3, 0.1);',
                '    assert.lessThan(3, 2);',
                '    assert.greaterThan(1, 2);',
                '});',
                '//# sourceURL=custom-assertions-sample.js'
            ].join('\n'));
            const done = new Promise(resolve => QUnit.done(resolve));
            QUnit.start();
            assert.equal((await done).failed, 3);
            assert.equal(sources.length, 3);
            for (const [index, source] of sources.entries()) {
                assert.match(source, new RegExp(
                    `custom-assertions-sample\\.js:${index + 2}:\\d+`
                ));
            }
        } finally {
            window.close();
        }
    });
}

const renderComparison = hbs.compile(readFileSync(new URL(
    '../views/samples/compare-iframe.hbs', import.meta.url
), 'utf8'));
const comparisonScript = readFileSync(new URL(
    '../public/javascripts/compare-iframe.js', import.meta.url
), 'utf8');
const qunitSource = readFileSync(qunitAssets[qunitScript], 'utf8');

async function runComparison(url, reports, setup = '', save) {
    const errors = [];
    const dom = new JSDOM(renderComparison({
        html: '<div id="qunit"></div><div id="qunit-fixture"></div>',
        js: `
            QUnit.test('passes', assert => assert.ok(true));
            QUnit.test('fails', assert => assert.ok(false));
            ${setup}
        `
    }), { runScripts: 'outside-only', url });
    const { window } = dom;
    try {
        window.scrollTo = () => {};
        window.Highcharts = {
            version: 'test', setOptions() {}, wrap() {}, Chart: class {}
        };
        window.controller = {
            getQueryParameters: win => Object.fromEntries(
                new URL(win.location.href).searchParams
            ),
            fetch() {}
        };
        window.onDifferent = result => {
            reports.push(result);
            return save?.();
        };
        window.onIdentical = () => reports.push(0);
        window.console.error = (...args) => errors.push(args.at(-1).message);
        window.eval(qunitSource);
        window.QUnit.config.autostart = false;
        window.eval(comparisonScript);
        for (const inline of window.document.scripts) {
            window.eval(inline.textContent);
        }
        const done = new Promise(resolve => window.QUnit.done(resolve));
        window.QUnit.start();
        const { total } = await done;
        await new Promise(resolve => window.setTimeout(resolve, 0));
        const rerun = window.document.querySelector('#qunit-testresult-display a');
        return { total, errors, url: rerun?.href };
    } finally {
        window.close();
    }
}

const comparisonUrl = 'http://localhost/samples/compare-iframe?which=right&path=unit-tests/test';

test('a filtered QUnit rerun preserves the full sample comparison', async () => {
    const reports = [];
    const full = await runComparison(comparisonUrl, reports);
    assert.equal(full.total, 2);
    assert.deepEqual(reports, ['1/2']);
    assert.ok(new URL(full.url).searchParams.has('testId'));
    assert.equal((await runComparison(full.url, reports)).total, 1);
    assert.deepEqual(reports, ['1/2']);
});

test('a filtered QUnit setup error preserves the saved comparison', async () => {
    const reports = [];
    const full = await runComparison(comparisonUrl, reports);
    const filtered = await runComparison(
        full.url, reports, 'throw new Error("Sample setup failed");'
    );
    // The filtered assertion and global setup error are both reported by QUnit.
    assert.equal(filtered.total, 2);
    assert.deepEqual(filtered.errors, ['Sample setup failed']);
    assert.deepEqual(reports, ['1/2']);
});

test('a report save failure leaves the QUnit result intact', async () => {
    const reports = [];
    const { errors } = await runComparison(comparisonUrl, reports, '', async () => {
        throw new Error('Save failed');
    });
    assert.deepEqual(errors, ['Save failed']);
    assert.deepEqual(reports, ['1/2']);
});

const compareViewScript = readFileSync(new URL(
    '../public/javascripts/compare-view.js', import.meta.url
), 'utf8');

for (const afterFirstReport of [false, true]) {
    const timing = afterFirstReport ? 'after the first report' : 'before the first report';
    test(`a late QUnit error ${timing} saves a failure and advances once`, async () => {
        const dom = new JSDOM('<iframe></iframe>', {
            runScripts: 'outside-only', url: comparisonUrl
        });
        const { window } = dom;
        try {
            await new Promise(resolve => window.addEventListener('load', resolve));
            const view = window.frames[0];
            view.eval(compareViewScript);
            const reports = [];
            let advances = 0;
            let finishSave;
            const firstSave = new Promise(resolve => { finishSave = resolve; });
            view.sample = {
                setDiff(diff) {
                    reports.push(diff);
                    return firstSave;
                }
            };
            const firstReport = new Promise(resolve => {
                view.proceed = () => {
                    advances++;
                    resolve();
                };
            });
            view.controller = { getQueryParameters: () => ({ which: 'right' }) };

            const frame = view.document.body.appendChild(view.document.createElement('iframe'));
            const candidate = frame.contentWindow;
            candidate.scrollTo = () => {};
            candidate.Highcharts = { version: 'test' };
            candidate.QUnit = { config: { autostart: false } };
            candidate.eval(qunitSource);
            candidate.eval(comparisonScript);
            candidate.compareHTML();

            const { QUnit } = candidate;
            QUnit.test('passes', assert => assert.ok(true));
            const done = new Promise(resolve => QUnit.done(resolve));
            QUnit.start();
            const { passed, failed, total } = await done;
            assert.deepEqual({ passed, failed, total }, { passed: 1, failed: 0, total: 1 });
            if (afterFirstReport) {
                await firstReport;
                assert.deepEqual(reports, [0]);
            }

            const uncaught = new Promise(resolve => {
                candidate.addEventListener('error', event => {
                    event.preventDefault();
                    resolve(event.error);
                }, { once: true });
            });
            candidate.queueMicrotask(() => { throw new candidate.Error('Late sample error'); });
            assert.equal((await uncaught).message, 'Late sample error');
            if (afterFirstReport) {
                // The correction must wait for the earlier write.
                assert.deepEqual(reports, [0]);
            }
            finishSave();
            await firstReport;
            await new Promise(resolve => setImmediate(resolve));
            assert.deepEqual(reports, afterFirstReport ? [0, 'Err'] : ['Err']);
            assert.equal(advances, 1);
        } finally {
            window.close();
        }
    });
}
