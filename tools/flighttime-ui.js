/* The flight time calculator page, using tools/flighttime.js. Nothing is sent anywhere. */
(function () {
  'use strict';
  var T = window.FlightTime;
  if (!T) return;
  var $ = function (id) { return document.getElementById(id); };
  var rows = $('rows'), serial = 0;

  function addRow() {
    serial++;
    var id = 'r' + serial;
    var fs = document.createElement('fieldset');
    fs.className = 'flight';
    fs.innerHTML = '<legend></legend><div class="tool-grid">' +
      '<div><label for="' + id + '-out">Out (24-hour)</label><input id="' + id + '-out" data-k="out" type="text" inputmode="numeric" autocomplete="off" placeholder="14:05"></div>' +
      '<div><label for="' + id + '-in">In (24-hour)</label><input id="' + id + '-in" data-k="in" type="text" inputmode="numeric" autocomplete="off" placeholder="16:40"></div>' +
      '<div><label for="' + id + '-dur">Or the time</label><input id="' + id + '-dur" data-k="dur" type="text" inputmode="decimal" autocomplete="off" placeholder="2:35 or 2.6"></div>' +
      '<div><output class="hint" data-k="each"></output></div></div>' +
      '<button type="button" class="btn-small">Remove this flight</button>';
    fs.querySelector('button').addEventListener('click', function () { fs.remove(); renumber(); total(); });
    rows.appendChild(fs);
    renumber();
  }

  function renumber() {
    Array.prototype.forEach.call(rows.querySelectorAll('fieldset'), function (fs, i) {
      fs.querySelector('legend').textContent = 'Flight ' + (i + 1);
      fs.querySelector('button').textContent = 'Remove flight ' + (i + 1);
    });
  }

  function minutesOf(fs) {
    var get = function (k) { return fs.querySelector('[data-k="' + k + '"]').value.trim(); };
    if (get('out') || get('in')) return T.between(get('out'), get('in'));
    return get('dur') ? T.parseDuration(get('dur')) : NaN;
  }

  function total() {
    var list = Array.prototype.map.call(rows.querySelectorAll('fieldset'), function (fs) {
      var m = minutesOf(fs), each = fs.querySelector('[data-k="each"]');
      var touched = Array.prototype.some.call(fs.querySelectorAll('input'), function (el) { return el.value.trim(); });
      each.textContent = isNaN(m) ? (touched ? 'Check this flight\'s times.' : '') : T.hmm(m) + ' (' + T.decimal(m, 2) + ' h)';
      return m;
    });
    var counted = list.filter(function (m) { return !isNaN(m); });
    var sum = T.sum(counted);
    $('total').innerHTML = counted.length
      ? '<strong>Total ' + T.hmm(sum) + '</strong> · ' + T.decimal(sum, 1) + ' hours (' + T.decimal(sum, 2) + ' exact) from ' + counted.length + (counted.length === 1 ? ' flight' : ' flights')
      : 'Enter Out and In times, or a time, for each flight.';
  }

  function meter() {
    var a = $('m-start').value, b = $('m-end').value, out = $('meter-result');
    if (a === '' || b === '') { out.textContent = ''; return; }
    var m = T.meter(a, b);
    out.innerHTML = isNaN(m) ? 'The end reading has to be at least the start reading.' : '<strong>' + T.decimal(m, 1) + ' hours</strong> = ' + T.hmm(m);
  }

  function convert() {
    var v = $('c-in').value, out = $('convert-result');
    if (!v.trim()) { out.textContent = ''; return; }
    var m = T.parseDuration(v);
    out.innerHTML = isNaN(m) ? 'Type a time like 1:20, 1.33 or 80m.' : '<strong>' + T.hmm(m) + '</strong> = ' + T.decimal(m, 2) + ' hours (' + T.decimal(m, 1) + ' to the nearest tenth) = ' + m + ' minutes';
  }

  var html = '';
  for (var i = 1; i <= 60; i++) html += '<tr><td>' + i + '</td><td>' + (i / 60).toFixed(3) + '</td><td>' + T.decimal(i, 1) + '</td></tr>';
  $('tenths').innerHTML = html;

  $('add-row').addEventListener('click', function () { addRow(); rows.querySelector('fieldset:last-child input').focus(); });
  $('clear-rows').addEventListener('click', function () { rows.innerHTML = ''; addRow(); addRow(); total(); });
  $('legs').addEventListener('input', total);
  $('meters').addEventListener('input', meter);
  $('c-in').addEventListener('input', convert);
  addRow(); addRow(); addRow();
  total();
})();
