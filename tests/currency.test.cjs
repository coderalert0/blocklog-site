// node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../tools/currency.js');

const f = (date, x = {}) => ({ date, ...x });

test('dates: real calendar dates only', () => {
  assert.equal(C.iso(C.day('2026-02-28')), '2026-02-28');
  assert.ok(Number.isNaN(C.day('2026-02-30')));
  assert.ok(Number.isNaN(C.day('12/18/2026')));
  assert.equal(C.iso(C.lastDayOfMonth(C.monthOf(C.day('2028-02-10')))), '2028-02-29', 'leap year');
});

test('61.57(a)(1): three takeoffs and landings count through the 90th day after', () => {
  const flights = [f('2026-01-01', { takeoffs: 3, landings: 3 })];
  const r = C.passengers(flights, '2026-04-01');
  assert.equal(r.through, '2026-04-01');          // January 1 + 90 days
  assert.equal(r.current, true);
  assert.equal(C.passengers(flights, '2026-04-02').current, false);
});

test('61.57(a)(1): the third most recent of each counts, and takeoffs and landings both matter', () => {
  const flights = [
    f('2026-03-01', { takeoffs: 1, landings: 1 }),
    f('2026-03-10', { takeoffs: 1, landings: 2 }),
    f('2026-03-20', { takeoffs: 1, landings: 1 }),
  ];
  // Landings: 3rd most recent is on March 10 (1 + 2). Takeoffs: 3rd most recent is March 1.
  const r = C.passengers(flights, '2026-04-01');
  assert.equal(r.through, C.iso(C.day('2026-03-01') + 90));
  assert.equal(r.takeoffs, 3);
  assert.equal(r.landings, 4);
});

test('61.57(a)(1)(ii): in a tailwheel airplane only full-stop landings count', () => {
  const flights = [f('2026-05-01', { takeoffs: 3, landings: 3, fullStop: 1 })];
  assert.equal(C.passengers(flights, '2026-05-02').current, true);
  assert.equal(C.passengers(flights, '2026-05-02', { tailwheel: true }).current, false);
  const tw = [f('2026-05-01', { takeoffs: 3, landings: 3, fullStop: 3 })];
  assert.equal(C.passengers(tw, '2026-05-02', { tailwheel: true }).current, true);
});

test('61.57(b)(1): night needs night takeoffs and night full-stop landings', () => {
  const flights = [f('2026-06-10', { takeoffs: 3, landings: 3, fullStop: 3, nightTakeoffs: 3, nightFullStop: 2 })];
  assert.equal(C.night(flights, '2026-06-11').current, false);
  flights.push(f('2026-06-20', { takeoffs: 1, landings: 1, fullStop: 1, nightTakeoffs: 1, nightFullStop: 1 }));
  const r = C.night(flights, '2026-06-21');
  assert.equal(r.current, true);
  assert.equal(r.through, C.iso(C.day('2026-06-10') + 90));
});

test('flights after the as-of date are ignored', () => {
  const flights = [f('2026-07-01', { takeoffs: 3, landings: 3 })];
  assert.equal(C.passengers(flights, '2026-06-30').current, false);
});

test('61.57(c)(1): six approaches, holding and tracking keep you current to the end of the sixth month after', () => {
  const flights = [f('2026-01-15', { approaches: 6, hold: true, track: true })];
  const r = C.instrument(flights, '2026-07-31');
  assert.equal(r.state, 'current');
  assert.equal(r.through, '2026-07-31');
  assert.equal(C.instrument(flights, '2026-08-01').state, 'regain');
});

test('61.57(c)(1): tasks spread over the window add up', () => {
  const flights = [
    f('2026-01-05', { approaches: 2, hold: true }),
    f('2026-03-05', { approaches: 2, track: true }),
    f('2026-05-05', { approaches: 2 }),
  ];
  // All three fall in a 7-month window ending in July (January to July), so current through July 31.
  assert.equal(C.instrument(flights, '2026-06-01').through, '2026-07-31');
  // Without January's holding the window has no hold.
  const noHold = flights.map((x, i) => (i === 0 ? { ...x, hold: false } : x));
  assert.equal(C.instrument(noHold, '2026-06-01').state, 'none');
});

test('61.57(d): more than six calendar months after lapsing, only an IPC', () => {
  const flights = [f('2026-01-15', { approaches: 6, hold: true, track: true })];
  const lapsed = C.instrument(flights, '2026-12-15');
  assert.equal(lapsed.state, 'regain');
  assert.equal(lapsed.regainBy, '2027-01-31');
  assert.equal(C.instrument(flights, '2027-02-01').state, 'ipc');
});

test('an IPC (or the instrument practical test) starts the six calendar months again', () => {
  const flights = [f('2025-01-10', { approaches: 6, hold: true, track: true }), f('2026-03-20', { ipc: true })];
  const r = C.instrument(flights, '2026-04-01');
  assert.equal(r.state, 'current');
  assert.equal(r.through, '2026-09-30');
  assert.equal(r.lastIpc, '2026-03-20');
});

test('the window shows what the last 6 calendar months and this month hold', () => {
  const flights = [f('2026-06-02', { approaches: 4, hold: true }), f('2025-11-30', { approaches: 5, track: true })];
  const r = C.instrument(flights, '2026-06-15');
  assert.deepEqual(r.window, { approaches: 4, hold: true, track: false, from: '2025-12-01', to: '2026-06-15' });
});

test('entries that do not add up are reported', () => {
  const p = C.problems([{ date: '2026-02-30' }, { date: '2026-01-01', landings: 1, fullStop: 2 }, { date: '2026-01-02', landings: 2, fullStop: 2, nightFullStop: 3 }]);
  assert.equal(p.length, 4);
  assert.match(p[0], /real date/);
});
