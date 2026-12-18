/* FAA recent-experience (currency) calculator for 14 CFR 61.57(a), (b), (c) and (d): the logic behind
   faa-currency-calculator.html, kept apart so tests can run it (node --test tests/). Browser: window.Currency.

   Readings this calculator makes, all stated on the page:
   - "Within the preceding 90 days": takeoffs and landings on day X count through day X + 90.
   - Instrument: tasks count toward the 6 calendar months preceding the month of the flight. Like Blocklog, this also
     counts tasks logged earlier in the month of the flight (the rule's text doesn't mention them).
   - An IPC, or passing the instrument rating practical test, starts the six calendar months again (FAA Chief Counsel
     letter to Wynne, 2008).
   - 61.57(d): failing to meet (c) for more than six calendar months means only an IPC re-establishes currency. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Currency = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MS_PER_DAY = 86400000;

  /** 'YYYY-MM-DD' to a whole day number (days since 1970-01-01, UTC), or NaN. */
  function day(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return NaN;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var back = new Date(t);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN;
    return t / MS_PER_DAY;
  }

  function iso(dayNumber) {
    var d = new Date(dayNumber * MS_PER_DAY);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  /** Months since year 0 (January 2026 = 2026 * 12 + 0). */
  function monthOf(dayNumber) { var d = new Date(dayNumber * MS_PER_DAY); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
  function lastDayOfMonth(monthIndex) { return Date.UTC(Math.floor(monthIndex / 12), monthIndex % 12 + 1, 0) / MS_PER_DAY; }
  function firstDayOfMonth(monthIndex) { return Date.UTC(Math.floor(monthIndex / 12), monthIndex % 12, 1) / MS_PER_DAY; }

  function n(v) { v = +v; return isFinite(v) && v > 0 ? Math.floor(v) : 0; }

  /** Flights as entered, cleaned: [{day, takeoffs, landings, fullStop, nightTakeoffs, nightFullStop, approaches, hold, track, ipc}]. */
  function clean(flights) {
    return (flights || []).map(function (f) {
      return {
        day: day(f.date), takeoffs: n(f.takeoffs), landings: n(f.landings), fullStop: n(f.fullStop),
        nightTakeoffs: n(f.nightTakeoffs), nightFullStop: n(f.nightFullStop), approaches: n(f.approaches),
        hold: !!f.hold, track: !!f.track, ipc: !!f.ipc
      };
    }).filter(function (f) { return !isNaN(f.day); });
  }

  /** Entries that don't add up (night full stops more than full stops, and so on), for a warning. */
  function problems(flights) {
    var out = [];
    (flights || []).forEach(function (f, i) {
      var label = 'Flight ' + (i + 1);
      if (String(f.date || '').trim() && isNaN(day(f.date))) out.push(label + ': the date isn\'t a real date.');
      if (n(f.fullStop) > n(f.landings)) out.push(label + ': more full-stop landings than landings.');
      if (n(f.nightFullStop) > n(f.fullStop) && n(f.fullStop) > 0) out.push(label + ': more night full-stop landings than full-stop landings.');
      if (n(f.nightFullStop) > n(f.landings)) out.push(label + ': more night full-stop landings than landings.');
      if (n(f.nightTakeoffs) > n(f.takeoffs) && n(f.takeoffs) > 0) out.push(label + ': more night takeoffs than takeoffs.');
    });
    return out;
  }

  /** Last day the `need`-th most recent unit still counts (its day + 90), or null. */
  function ninetyDayThrough(flights, need, count) {
    var left = need;
    var sorted = flights.slice().sort(function (a, b) { return b.day - a.day; });
    for (var i = 0; i < sorted.length; i++) {
      left -= count(sorted[i]);
      if (left <= 0) return sorted[i].day + 90;
    }
    return null;
  }

  function ninetyDay(flights, asOf, takeoffCount, landingCount) {
    var past = flights.filter(function (f) { return f.day <= asOf; });
    var t = ninetyDayThrough(past, 3, takeoffCount);
    var l = ninetyDayThrough(past, 3, landingCount);
    var through = t !== null && l !== null ? Math.min(t, l) : null;
    var recent = past.filter(function (f) { return f.day >= asOf - 90; });
    var haveT = recent.reduce(function (s, f) { return s + takeoffCount(f); }, 0);
    var haveL = recent.reduce(function (s, f) { return s + landingCount(f); }, 0);
    return {
      current: through !== null && asOf <= through,
      through: through === null ? null : iso(through),
      takeoffs: haveT, landings: haveL
    };
  }

  /** 61.57(a)(1): passengers, any time of day. Tailwheel: the landings must be to a full stop. */
  function passengers(flights, asOfDate, opts) {
    var tail = !!(opts && opts.tailwheel);
    var r = ninetyDay(clean(flights), day(asOfDate), function (f) { return f.takeoffs; },
      function (f) { return tail ? f.fullStop : f.landings; });
    r.rule = '61.57(a)(1)';
    return r;
  }

  /** 61.57(b)(1): passengers from 1 hour after sunset to 1 hour before sunrise; full-stop landings in that period. */
  function night(flights, asOfDate) {
    var r = ninetyDay(clean(flights), day(asOfDate), function (f) { return f.nightTakeoffs; }, function (f) { return f.nightFullStop; });
    r.rule = '61.57(b)(1)';
    return r;
  }

  /**
   * 61.57(c)(1) and (d): instrument currency. Returns {state: 'current'|'regain'|'ipc'|'none', through, regainBy,
   * lastIpc, window: {approaches, hold, track, from, to}} where `through` is the last day current, `regainBy` the last
   * day the (c) tasks alone can restore currency, and `window` what the 6 calendar months before asOf's month (and
   * asOf's month so far) hold.
   */
  function instrument(flights, asOfDate) {
    var asOf = day(asOfDate);
    var past = clean(flights).filter(function (f) { return f.day <= asOf; });
    var byMonth = {};
    past.forEach(function (f) {
      var m = monthOf(f.day);
      var b = byMonth[m] || (byMonth[m] = { approaches: 0, hold: false, track: false });
      b.approaches += f.approaches;
      b.hold = b.hold || f.hold;
      b.track = b.track || f.track;
    });
    function windowOf(F) {
      var w = { approaches: 0, hold: false, track: false };
      for (var m = F - 6; m <= F; m++) {
        var b = byMonth[m];
        if (b) { w.approaches += b.approaches; w.hold = w.hold || b.hold; w.track = w.track || b.track; }
      }
      return w;
    }
    function meets(w) { return w.approaches >= 6 && w.hold && w.track; }
    var months = Object.keys(byMonth).map(Number);
    var lastMonth = null;
    if (months.length) {
      var latest = Math.max.apply(null, months), earliest = Math.min.apply(null, months);
      for (var F = latest + 6; F >= earliest; F--) { if (meets(windowOf(F))) { lastMonth = F; break; } }
    }
    var through = lastMonth === null ? null : lastDayOfMonth(lastMonth);
    var ipcs = past.filter(function (f) { return f.ipc; }).map(function (f) { return f.day; });
    var lastIpc = ipcs.length ? Math.max.apply(null, ipcs) : null;
    if (lastIpc !== null) {
      var ipcThrough = lastDayOfMonth(monthOf(lastIpc) + 6);
      if (through === null || ipcThrough > through) through = ipcThrough;
    }
    var nowMonth = monthOf(asOf);
    var w = windowOf(nowMonth);
    var result = {
      through: through === null ? null : iso(through),
      regainBy: through === null ? null : iso(lastDayOfMonth(monthOf(through) + 6)),
      lastIpc: lastIpc === null ? null : iso(lastIpc),
      window: { approaches: w.approaches, hold: w.hold, track: w.track, from: iso(firstDayOfMonth(nowMonth - 6)), to: iso(asOf) },
      rule: '61.57(c)(1), (d)'
    };
    if (through === null) result.state = 'none';
    else if (asOf <= through) result.state = 'current';
    else if (asOf <= lastDayOfMonth(monthOf(through) + 6)) result.state = 'regain';
    else result.state = 'ipc';
    return result;
  }

  return { day: day, iso: iso, monthOf: monthOf, lastDayOfMonth: lastDayOfMonth, clean: clean, problems: problems,
    passengers: passengers, night: night, instrument: instrument };
});
