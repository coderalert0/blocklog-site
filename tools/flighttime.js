/* Flight time calculator: the logic behind flight-time-calculator.html (node --test tests/). Browser: window.FlightTime.
   Times are whole minutes; nothing is rounded until it's shown. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FlightTime = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** "1:30", "1.5", "1.5h", "90m", "0:07" or "2h 15m" to minutes (rounded to the nearest minute), or NaN. */
  function parseDuration(text) {
    var s = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!s) return NaN;
    var m;
    if ((m = /^(\d+):([0-5]\d)$/.exec(s))) return +m[1] * 60 + +m[2];
    if ((m = /^(\d+(?:\.\d+)?|\.\d+)\s*h?$/.exec(s))) return Math.round(parseFloat(m[1]) * 60);
    if ((m = /^(\d+)\s*m(?:in)?$/.exec(s))) return +m[1];
    if ((m = /^(\d+)\s*h\s*(\d+)\s*m(?:in)?$/.exec(s))) return +m[1] * 60 + +m[2];
    return NaN;
  }

  /** "HH:MM" or "HHMM" (24-hour clock) to minutes after midnight, or NaN. */
  function parseClock(text) {
    var m = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(String(text || '').trim());
    return m ? +m[1] * 60 + +m[2] : NaN;
  }

  /** Minutes from one clock time to another; an end before the start is taken as the next day. */
  function between(startClock, endClock) {
    var a = parseClock(startClock), b = parseClock(endClock);
    if (isNaN(a) || isNaN(b)) return NaN;
    return b >= a ? b - a : b + 1440 - a;
  }

  /** Hobbs or tach readings (decimal hours) to minutes. */
  function meter(start, end) {
    var a = parseFloat(start), b = parseFloat(end);
    if (!isFinite(a) || !isFinite(b) || b < a) return NaN;
    return Math.round((b - a) * 600) / 10;   // keep tenths of a minute: 0.1 h is exactly 6 minutes
  }

  function hmm(minutes) {
    if (!isFinite(minutes)) return '';
    var total = Math.round(minutes);
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  /** Decimal hours to `places` decimals (half up), as a string. */
  function decimal(minutes, places) {
    if (!isFinite(minutes)) return '';
    var p = places === undefined ? 1 : places;
    var f = Math.pow(10, p);
    return (Math.round(minutes / 60 * f + 1e-9) / f).toFixed(p);
  }

  function sum(list) { return list.reduce(function (a, b) { return a + (isFinite(b) ? b : 0); }, 0); }

  return { parseDuration: parseDuration, parseClock: parseClock, between: between, meter: meter, hmm: hmm, decimal: decimal, sum: sum };
});
