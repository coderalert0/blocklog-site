// node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../tools/flighttime.js');

test('durations in the forms pilots write them', () => {
  assert.equal(T.parseDuration('1:30'), 90);
  assert.equal(T.parseDuration('0:07'), 7);
  assert.equal(T.parseDuration('1.5'), 90);
  assert.equal(T.parseDuration('.3'), 18);
  assert.equal(T.parseDuration('2.25h'), 135);
  assert.equal(T.parseDuration('45m'), 45);
  assert.equal(T.parseDuration('2h 15m'), 135);
  assert.ok(Number.isNaN(T.parseDuration('1:75')));
  assert.ok(Number.isNaN(T.parseDuration('abc')));
});

test('block time from Out and In, across midnight', () => {
  assert.equal(T.between('14:05', '16:40'), 155);
  assert.equal(T.between('2350', '0110'), 80);
  assert.equal(T.between('08:00', '08:00'), 0);
  assert.ok(Number.isNaN(T.between('25:00', '01:00')));
});

test('Hobbs and tach: 0.1 hour is 6 minutes', () => {
  assert.equal(T.meter('1234.5', '1236.2'), 102);
  assert.equal(T.meter('100.0', '100.1'), 6);
  assert.ok(Number.isNaN(T.meter('10', '9')));
});

test('display: h:mm and decimal hours', () => {
  assert.equal(T.hmm(80), '1:20');
  assert.equal(T.hmm(605), '10:05');
  assert.equal(T.decimal(80), '1.3');
  assert.equal(T.decimal(80, 2), '1.33');
  assert.equal(T.decimal(90), '1.5');
  assert.equal(T.decimal(3), '0.1', '3 minutes is 0.05 h, rounded half up');
  assert.equal(T.decimal(2), '0.0');
});

test('totals add whole minutes, so 0:20 three times is exactly 1:00', () => {
  const total = T.sum([20, 20, 20, NaN]);
  assert.equal(T.hmm(total), '1:00');
  assert.equal(T.decimal(total), '1.0');
});
