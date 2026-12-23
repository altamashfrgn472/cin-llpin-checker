/*
 * Page wiring: read the list, run the checker, render the result cards.
 * The rules themselves live in checker.js.
 */
(function () {
  'use strict';

  var CHECKER = window.CINChecker;
  var MAX_ENTRIES = 5000;
  var MAX_CARDS = 300;
  var BATCH = 40;

  var els = {
    form: document.getElementById('check-form'),
    input: document.getElementById('list-input'),
    run: document.getElementById('run'),
    clear: document.getElementById('clear'),
    copy: document.getElementById('copy'),
    summary: document.getElementById('summary'),
    empty: document.getElementById('empty'),
    results: document.getElementById('results'),
    note: document.getElementById('results-note'),
    samples: document.getElementById('samples')
  };

  var state = {
    result: null,
    timer: null
  };

  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  var kbd = els.run.querySelector('.kbd');
  if (kbd) kbd.textContent = isMac ? '⌘↵' : 'Ctrl ↵';

  function esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  /* ---------- rendering ---------- */

  function cardHtml(entry) {
    var classes = ['result', entry.valid ? 'is-valid' : 'is-invalid'];
    var tags = [];
    tags.push('<span class="tag ' + (entry.valid ? 'tag-ok' : 'tag-bad') + '">' +
      (entry.valid ? 'Valid' : 'Invalid') + '</span>');
    if (entry.kind !== 'UNKNOWN') {
      tags.push('<span class="tag tag-kind">' + entry.kind + '</span>');
    }
    if (entry.duplicateOf) {
      tags.push('<span class="tag tag-dup">Repeat of line ' + entry.duplicateOf + '</span>');
    }

    var fields = '';
    if (entry.fields.length) {
      fields = '<dl class="result-fields">' + entry.fields.map(function (f) {
        return '<div><dt>' + esc(f.label) + '</dt><dd>' + esc(f.value) +
          (f.sub ? '<span class="sub">' + esc(f.sub) + '</span>' : '') + '</dd></div>';
      }).join('') + '</dl>';
    }

    var errors = '';
    if (entry.errors.length) {
      errors = '<div class="result-errors">' +
        '<p class="errors-title">' + (entry.errors.length === 1 ? 'What is wrong' : 'What is wrong') + '</p>' +
        '<ul>' + entry.errors.map(function (err) {
          return '<li>' +
            '<span class="err-field">' + esc(err.field) + '</span>' +
            '<span class="err-span">' + esc(err.span) + '</span>' +
            '<p class="err-message">' + esc(err.message) + '</p>' +
            (err.hint ? '<p class="err-hint">' + esc(err.hint) + '</p>' : '') +
            '</li>';
        }).join('') + '</ul></div>';
    }

    var foot = ['Line ' + entry.line];
    if (entry.industry) foot.push('industry ' + entry.industry);
    if (entry.notes && entry.notes.length) foot = foot.concat(entry.notes);
    if (entry.kind === 'LLPIN' && entry.valid) {
      foot.push(entry.format === 'hyphen' ? 'older hyphenated form' : 'current form');
    }

    var extra = '';
    if (entry.kind === 'LLPIN') {
      extra = '<p class="result-extra">An LLPIN does not carry state, year or listing status. ' +
        'Those come from the LLP master data on MCA.</p>';
    }

    return '<li class="' + classes.join(' ') + '">' +
      '<div class="result-head">' +
        '<code class="result-code">' + esc(entry.code) + '</code>' +
        '<div class="result-tags">' + tags.join('') + '</div>' +
      '</div>' +
      fields + errors + extra +
      '<p class="result-foot">' + esc(foot.join(' · ')) + '</p>' +
      '</li>';
  }

  function renderEntries(entries) {
    var shown = entries.slice(0, MAX_CARDS);
    var index = 0;

    els.results.innerHTML = '';

    function step() {
      var html = '';
      var end = Math.min(index + BATCH, shown.length);
      for (; index < end; index++) html += cardHtml(shown[index]);
      els.results.insertAdjacentHTML('beforeend', html);
      if (index < shown.length) {
        window.requestAnimationFrame(step);
      } else if (entries.length > shown.length) {
        els.results.insertAdjacentHTML('beforeend',
          '<li class="result result-more">' +
          esc(plural(entries.length - shown.length, 'more entry was', 'more entries were') + ' checked. ') +
          'The summary and the copied report include them; only the first ' + shown.length + ' are listed here.' +
          '</li>');
      }
    }

    if (shown.length <= BATCH) {
      index = shown.length;
      els.results.innerHTML = shown.map(cardHtml).join('');
      if (entries.length > shown.length) {
        els.results.insertAdjacentHTML('beforeend',
          '<li class="result result-more">' +
          esc(plural(entries.length - shown.length, 'more entry was', 'more entries were') + ' checked. ') +
          'The summary and the copied report include them; only the first ' + shown.length + ' are listed here.' +
          '</li>');
      }
      return;
    }

    window.requestAnimationFrame(step);
  }

  function summaryHtml(result, ms) {
    var bits = [];
    bits.push('<span class="sum-item"><strong>' + result.total + '</strong> ' + (result.total === 1 ? 'entry' : 'entries') + '</span>');
    bits.push('<span class="sum-ok"><strong>' + result.valid + '</strong> valid</span>');
    if (result.invalid) {
      bits.push('<span class="sum-bad"><strong>' + result.invalid + '</strong> invalid</span>');
    }
    if (result.duplicates) {
      bits.push('<span class="sum-dup"><strong>' + result.duplicates + '</strong> ' +
        (result.duplicates === 1 ? 'repeat' : 'repeats') + '</span>');
    }
    if (result.blank) {
      bits.push('<span class="sum-muted">' + plural(result.blank, 'blank line', 'blank lines') + ' ignored</span>');
    }
    if (result.truncated) {
      bits.push('<span class="sum-bad">' + result.truncated + ' beyond the ' + MAX_ENTRIES + '-entry limit not checked</span>');
    }
    bits.push('<span class="sum-time">checked in ' + (ms < 1 ? 'under 1' : Math.round(ms)) + ' ms</span>');
    return bits.join(' <span class="sum-dot" aria-hidden="true">·</span> ');
  }

  function showEmpty(message) {
    els.results.innerHTML = '';
    els.note.hidden = true;
    els.copy.disabled = true;
    els.empty.hidden = false;
    els.summary.innerHTML = '';
    els.summary.hidden = true;
    state.result = null;
  }

  /* ---------- the run ---------- */

  function run() {
    var text = els.input.value;

    if (!text.trim()) {
      showEmpty('Nothing to check yet. Paste a CIN or LLPIN, or click a sample.');
      return;
    }

    var started = performance.now();
    var result = CHECKER.checkList(text, { maxLines: MAX_ENTRIES });
    var ms = performance.now() - started;

    state.result = result;

    if (!result.total) {
      showEmpty('No codes found in that text. Paste one CIN or LLPIN per line.');
      return;
    }

    els.empty.hidden = true;
    els.summary.hidden = false;
    els.note.hidden = false;
    els.copy.disabled = false;
    els.summary.innerHTML = summaryHtml(result, ms);
    renderEntries(result.entries);
  }

  function runSoon(delay) {
    window.clearTimeout(state.timer);
    state.timer = window.setTimeout(run, delay || 0);
  }

  /* ---------- copy report ---------- */

  function reportText(result) {
    var rows = [['Line', 'Input', 'Kind', 'Status', 'Listing', 'State', 'Year', 'Type', 'Industry', 'Registration', 'Issues']];
    result.entries.forEach(function (entry) {
      var byLabel = {};
      entry.fields.forEach(function (f) { byLabel[f.label] = f.value; });
      rows.push([
        entry.line,
        entry.code,
        entry.kind,
        entry.valid ? 'Valid' : 'Invalid',
        byLabel.Listing || '',
        byLabel.State || '',
        byLabel.Incorporated || '',
        byLabel.Type || '',
        entry.industry || '',
        byLabel['Registration no.'] || byLabel['LLPIN number'] || '',
        entry.errors.map(function (err) { return err.field + ': ' + err.message + (err.hint ? ' ' + err.hint : ''); }).join(' | ')
      ]);
    });
    return rows.map(function (row) {
      return row.map(function (cell) {
        var value = String(cell).replace(/\t/g, ' ');
        return /[\t\n"]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
      }).join('\t');
    }).join('\n');
  }

  function copyReport() {
    if (!state.result) return;
    var text = reportText(state.result);
    var done = function () {
      var label = els.copy.textContent;
      els.copy.textContent = 'Copied';
      els.copy.classList.add('is-done');
      window.setTimeout(function () {
        els.copy.textContent = label;
        els.copy.classList.remove('is-done');
      }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'offscreen';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (err) { /* leave it to the user */ }
    document.body.removeChild(area);
  }

  /* ---------- code tables ---------- */

  function fillTables() {
    var typeBody = document.querySelector('#type-table tbody');
    if (typeBody) {
      typeBody.innerHTML = Object.keys(CHECKER.TYPES).sort().map(function (code) {
        var type = CHECKER.TYPES[code];
        return '<tr><td><code>' + esc(code) + '</code></td><td>' + esc(type.name) +
          '<span class="cell-note">' + esc(type.note) + '</span></td></tr>';
      }).join('');
    }

    var stateBody = document.querySelector('#state-table tbody');
    if (stateBody) {
      stateBody.innerHTML = Object.keys(CHECKER.STATES).sort().map(function (code) {
        var st = CHECKER.STATES[code];
        return '<tr><td><code>' + esc(code) + '</code></td><td>' + esc(st.name) + '</td><td>' + esc(st.roc) + '</td></tr>';
      }).join('');
    }
  }

  /* ---------- events ---------- */

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    run();
  });

  els.input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      run();
    }
  });

  els.input.addEventListener('paste', function () {
    window.requestAnimationFrame(function () { runSoon(60); });
  });

  els.clear.addEventListener('click', function () {
    els.input.value = '';
    showEmpty('Nothing checked yet.');
    els.input.focus();
  });

  els.copy.addEventListener('click', copyReport);

  els.samples.addEventListener('click', function (event) {
    var chip = event.target.closest('[data-sample]');
    if (!chip) return;
    var code = chip.getAttribute('data-sample');
    var current = els.input.value.replace(/\s+$/, '');
    els.input.value = current ? current + '\n' + code : code;
    run();
    els.input.focus();
  });

  fillTables();
  showEmpty('Nothing checked yet.');
})();
