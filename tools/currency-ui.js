/* The currency calculator page: flights in, 61.57 status out, using tools/currency.js. Nothing is sent anywhere. */
(function () {
  'use strict';
  var C = window.Currency;
  if (!C) return;
  var $ = function (id) { return document.getElementById(id); };
  var list = $('flights'), out = $('result');
  var FIELDS = [
    ['date', 'Date', 'date'], ['takeoffs', 'Takeoffs', 'number'], ['landings', 'Landings', 'number'],
    ['fullStop', 'Full-stop landings', 'number'], ['nightTakeoffs', 'Night takeoffs', 'number'],
    ['nightFullStop', 'Night full-stop landings', 'number'], ['approaches', 'Instrument approaches', 'number']
  ];
  var CHECKS = [['hold', 'Holding'], ['track', 'Intercepting and tracking'], ['ipc', 'IPC or instrument checkride']];
  var serial = 0;

  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function long(isoDate) {
    if (!isoDate) return '';
    var p = isoDate.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }

  function addFlight(values) {
    serial++;
    var id = 'f' + serial;
    var fs = document.createElement('fieldset');
    fs.className = 'flight';
    fs.dataset.flight = id;
    var legend = document.createElement('legend');
    fs.appendChild(legend);
    var grid = document.createElement('div');
    grid.className = 'tool-grid';
    FIELDS.forEach(function (f) {
      var wrap = document.createElement('div');
      var label = document.createElement('label');
      label.htmlFor = id + '-' + f[0];
      label.textContent = f[1];
      var input = document.createElement('input');
      input.type = f[2];
      input.id = id + '-' + f[0];
      input.dataset.key = f[0];
      if (f[2] === 'number') { input.min = '0'; input.step = '1'; input.inputMode = 'numeric'; }
      if (values && values[f[0]] !== undefined) input.value = values[f[0]];
      wrap.appendChild(label); wrap.appendChild(input); grid.appendChild(wrap);
    });
    CHECKS.forEach(function (c) {
      var wrap = document.createElement('div');
      var label = document.createElement('label');
      label.className = 'check';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.id = id + '-' + c[0];
      input.dataset.key = c[0];
      if (values && values[c[0]]) input.checked = true;
      label.htmlFor = input.id;
      label.appendChild(input);
      label.appendChild(document.createTextNode(' ' + c[1]));
      wrap.appendChild(label); grid.appendChild(wrap);
    });
    fs.appendChild(grid);
    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-small';
    remove.textContent = 'Remove this flight';
    remove.addEventListener('click', function () { fs.remove(); renumber(); update(); });
    fs.appendChild(remove);
    list.appendChild(fs);
    renumber();
  }

  function renumber() {
    Array.prototype.forEach.call(list.querySelectorAll('fieldset.flight'), function (fs, i) {
      fs.querySelector('legend').textContent = 'Flight ' + (i + 1);
      fs.querySelector('button').textContent = 'Remove flight ' + (i + 1);
    });
  }

  function read() {
    return Array.prototype.map.call(list.querySelectorAll('fieldset.flight'), function (fs) {
      var f = {};
      fs.querySelectorAll('input').forEach(function (el) { f[el.dataset.key] = el.type === 'checkbox' ? el.checked : el.value; });
      return f;
    });
  }

  function item(cls, title, detail) {
    return '<li class="' + cls + '"><strong>' + title + '</strong>' + detail + '</li>';
  }

  function update() {
    var asOf = $('asof').value;
    if (isNaN(C.day(asOf))) { out.textContent = 'Choose the date to check.'; return; }
    var flights = read().filter(function (f) { return String(f.date || '').trim(); });
    var warn = C.problems(read());
    if (!flights.length) { out.innerHTML = 'Add a flight with a date to see your currency on ' + long(asOf) + '.'; return; }
    var tail = $('tailwheel').checked;
    var day = C.passengers(flights, asOf, { tailwheel: tail });
    var night = C.night(flights, asOf);
    var ifr = C.instrument(flights, asOf);
    var rows = [];
    var landWord = tail ? 'full-stop landings' : 'landings';
    rows.push(day.current
      ? item('ok', 'Passengers, day: current through ' + long(day.through), '61.57(a): ' + day.takeoffs + ' takeoffs and ' + day.landings + ' ' + landWord + ' in the 90 days before.')
      : item('bad', 'Passengers, day: not current', '61.57(a) needs 3 takeoffs and 3 ' + landWord + ' in the preceding 90 days; you have ' + day.takeoffs + ' and ' + day.landings + '.' + (day.through ? ' It ran out after ' + long(day.through) + '.' : '')));
    rows.push(night.current
      ? item('ok', 'Passengers at night: current through ' + long(night.through), '61.57(b): ' + night.takeoffs + ' takeoffs and ' + night.landings + ' full-stop landings from 1 hour after sunset to 1 hour before sunrise, in the 90 days before.')
      : item('bad', 'Passengers at night: not current', '61.57(b) needs 3 takeoffs and 3 full-stop landings in that period within the preceding 90 days; you have ' + night.takeoffs + ' and ' + night.landings + '.' + (night.through ? ' It ran out after ' + long(night.through) + '.' : '')));
    var w = ifr.window;
    var tally = ' In ' + long(w.from) + ' to ' + long(w.to) + ': ' + w.approaches + ' approaches, holding ' + (w.hold ? 'yes' : 'no') + ', intercepting and tracking ' + (w.track ? 'yes' : 'no') + '.';
    if (ifr.state === 'current') {
      rows.push(item('ok', 'Instrument (IFR): current through ' + long(ifr.through), '61.57(c)' + (ifr.lastIpc ? '; last IPC or checkride ' + long(ifr.lastIpc) : '') + '.' + tally));
    } else if (ifr.state === 'regain') {
      rows.push(item('warn', 'Instrument (IFR): not current since ' + long(ifr.through), 'You can\'t act as pilot in command under IFR. Until ' + long(ifr.regainBy) + ' you can restore currency by logging the 61.57(c) tasks (6 approaches, holding, intercepting and tracking); after that, 61.57(d) requires an instrument proficiency check.' + tally));
    } else if (ifr.state === 'ipc') {
      rows.push(item('bad', 'Instrument (IFR): instrument proficiency check needed', 'Not current since ' + long(ifr.through) + ', more than six calendar months, so 61.57(d) requires an IPC.' + tally));
    } else {
      rows.push(item('bad', 'Instrument (IFR): not current', 'The flights entered don\'t include 6 approaches, holding, and intercepting and tracking within the window, or an IPC. If you were last current more than six calendar months ago, 61.57(d) requires an IPC.' + tally));
    }
    out.innerHTML = '<p>On ' + long(asOf) + (tail ? ', tailwheel airplane' : '') + ':</p><ul class="status">' + rows.join('') + '</ul>' +
      (warn.length ? '<p class="hint">Check these entries: ' + warn.join(' ') + '</p>' : '');
  }

  function iso(daysAgo) { return C.iso(C.day($('asof').value || today()) - daysAgo); }

  $('asof').value = today();
  $('add').addEventListener('click', function () { addFlight(); var inputs = list.querySelectorAll('fieldset.flight:last-child input'); if (inputs[0]) inputs[0].focus(); });
  $('reset').addEventListener('click', function () { list.innerHTML = ''; addFlight(); update(); });
  $('example').addEventListener('click', function () {
    list.innerHTML = '';
    addFlight({ date: iso(150), approaches: 4, hold: true, track: true });
    addFlight({ date: iso(60), takeoffs: 2, landings: 4, fullStop: 2, nightTakeoffs: 2, nightFullStop: 2, approaches: 2 });
    addFlight({ date: iso(20), takeoffs: 3, landings: 3, fullStop: 3, nightTakeoffs: 1, nightFullStop: 1 });
    update();
  });
  document.getElementById('calc').addEventListener('input', update);
  document.getElementById('calc').addEventListener('change', update);
  addFlight(); addFlight();
  update();
})();
