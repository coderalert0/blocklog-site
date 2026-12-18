// Pages for tests/browser_check.mjs. Paths are relative to the site's prefix.
export const PREFIX = '/blocklog-site/';

const setValue = (sel, v) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(String(v))};
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })()`;
const check = (sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()`;
const text = (sel) => `document.querySelector(${JSON.stringify(sel)}).textContent`;

export const PAGES = [
  { path: '', async run({ evaluate, expect }) {
      expect(!(await evaluate('document.documentElement.innerHTML.includes("apps.apple.com")')), 'no App Store link while Blocklog is not on the App Store');
      expect(/Coming soon/.test(await evaluate(text('#get'))), 'the hero says Coming soon');
    } },
  { path: 'faa-currency-calculator.html', async run({ evaluate, expect }) {
      await evaluate(setValue('#asof', '2026-04-01'));
      await evaluate(setValue('#f1-date', '2026-01-01'));
      await evaluate(setValue('#f1-takeoffs', 3)); await evaluate(setValue('#f1-landings', 3));
      expect(/Passengers, day: current through April 1, 2026/.test(await evaluate(text('#result'))), 'three landings on Jan 1 count through April 1: ' + await evaluate(text('#result')));
      expect(/Passengers at night: not current/.test(await evaluate(text('#result'))), 'no night landings: not current at night');
      await evaluate(setValue('#f2-date', '2026-01-15')); await evaluate(setValue('#f2-approaches', 6));
      await evaluate(check('#f2-hold')); await evaluate(check('#f2-track'));
      expect(/Instrument \(IFR\): current through July 31, 2026/.test(await evaluate(text('#result'))), '6 approaches, hold and track in January: current through July 31');
      await evaluate(setValue('#asof', '2026-12-15'));
      expect(/can restore currency/.test(await evaluate(text('#result'))) && /January 31, 2027/.test(await evaluate(text('#result'))), 'lapsed: regain window to Jan 31, 2027');
      await evaluate(setValue('#asof', '2027-02-01'));
      expect(/instrument proficiency check needed/.test(await evaluate(text('#result'))), 'after the window: IPC needed');
      await evaluate(`document.getElementById('add').click()`);
      expect((await evaluate('document.querySelectorAll("fieldset.flight").length')) === 3, 'Add a flight adds one');
      await evaluate(`document.getElementById('example').click()`);
      expect(/Passengers, day: current/.test(await evaluate(text('#result'))), 'the example fills in a current pilot');
    } },
  { path: 'faa-currency-calculator.html', width: 390 },
  { path: 'flight-time-calculator.html', async run({ evaluate, expect }) {
      await evaluate(setValue('#r1-out', '23:50')); await evaluate(setValue('#r1-in', '01:10'));
      await evaluate(setValue('#r2-dur', '1:20')); await evaluate(setValue('#r3-dur', '0.5'));
      expect(/Total 3:10/.test(await evaluate(text('#total'))), '1:20 + 1:20 + 0:30 = 3:10: ' + await evaluate(text('#total')));
      await evaluate(setValue('#m-start', '1234.5')); await evaluate(setValue('#m-end', '1236.2'));
      expect(/1\.7 hours/.test(await evaluate(text('#meter-result'))), 'Hobbs 1234.5 to 1236.2 is 1.7 hours');
      await evaluate(setValue('#c-in', '1:20'));
      expect(/1\.33 hours/.test(await evaluate(text('#convert-result'))), '1:20 is 1.33 hours');
      expect((await evaluate('document.querySelectorAll("#tenths tr").length')) === 60, 'minutes-to-tenths table has 60 rows');
    } },
  { path: 'flight-time-calculator.html', width: 390 },
  { path: 'logten-alternative.html' },
  { path: 'foreflight-logbook-alternative.html' },
  { path: 'support.html' },
];
