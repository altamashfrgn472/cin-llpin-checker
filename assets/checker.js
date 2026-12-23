/*
 * CIN / LLPIN structural checker.
 *
 * A CIN is 21 characters: 1 listing status, 5 industry digits, 2 state letters,
 * 4 year digits, 3 type letters, 6 registration digits.
 * An LLPIN is 3 letters and 4 digits, printed with or without a hyphen.
 *
 * Everything here is pure: no DOM, so the rules can be tested on their own.
 */
(function (root) {
  'use strict';

  var STATES = {
    AN: { name: 'Andaman and Nicobar Islands', roc: 'Andaman & Nicobar' },
    AP: { name: 'Andhra Pradesh', roc: 'Hyderabad' },
    AR: { name: 'Arunachal Pradesh', roc: 'Shillong' },
    AS: { name: 'Assam', roc: 'Guwahati' },
    BR: { name: 'Bihar', roc: 'Patna' },
    CG: { name: 'Chhattisgarh', roc: 'Bilaspur' },
    CH: { name: 'Chandigarh', roc: 'Chandigarh' },
    DD: { name: 'Daman and Diu', roc: 'Ahmedabad' },
    DL: { name: 'Delhi', roc: 'Delhi' },
    DN: { name: 'Dadra and Nagar Haveli', roc: 'Ahmedabad' },
    GA: { name: 'Goa', roc: 'Goa' },
    GJ: { name: 'Gujarat', roc: 'Ahmedabad' },
    HP: { name: 'Himachal Pradesh', roc: 'Shimla' },
    HR: { name: 'Haryana', roc: 'Chandigarh' },
    JH: { name: 'Jharkhand', roc: 'Ranchi' },
    JK: { name: 'Jammu and Kashmir', roc: 'Jammu' },
    KA: { name: 'Karnataka', roc: 'Bengaluru' },
    KL: { name: 'Kerala', roc: 'Ernakulam' },
    LD: { name: 'Lakshadweep', roc: 'Ernakulam' },
    MH: { name: 'Maharashtra', roc: 'Mumbai' },
    ML: { name: 'Meghalaya', roc: 'Shillong' },
    MN: { name: 'Manipur', roc: 'Shillong' },
    MP: { name: 'Madhya Pradesh', roc: 'Gwalior' },
    MZ: { name: 'Mizoram', roc: 'Shillong' },
    NL: { name: 'Nagaland', roc: 'Shillong' },
    OD: { name: 'Odisha', roc: 'Cuttack' },
    OR: { name: 'Odisha', roc: 'Cuttack' },
    PB: { name: 'Punjab', roc: 'Chandigarh' },
    PN: { name: 'Maharashtra (Pune)', roc: 'Pune' },
    PY: { name: 'Puducherry', roc: 'Chennai' },
    RJ: { name: 'Rajasthan', roc: 'Jaipur' },
    SK: { name: 'Sikkim', roc: 'Shillong' },
    TG: { name: 'Telangana', roc: 'Hyderabad' },
    TN: { name: 'Tamil Nadu', roc: 'Chennai' },
    TR: { name: 'Tripura', roc: 'Shillong' },
    TS: { name: 'Telangana', roc: 'Hyderabad' },
    TZ: { name: 'Tamil Nadu (Coimbatore)', roc: 'Coimbatore' },
    UK: { name: 'Uttarakhand', roc: 'Kanpur' },
    UP: { name: 'Uttar Pradesh', roc: 'Kanpur' },
    UR: { name: 'Uttarakhand', roc: 'Kanpur' },
    UT: { name: 'Uttarakhand', roc: 'Kanpur' },
    WB: { name: 'West Bengal', roc: 'Kolkata' }
  };

  var TYPES = {
    PLC: { name: 'Public limited company', note: 'Indian company, shares open to the public' },
    PTC: { name: 'Private limited company', note: 'Indian company, shares privately held' },
    OPC: { name: 'One person company', note: 'A private company with a single member' },
    NPL: { name: 'Not-for-profit company', note: 'Licensed under Section 8 (earlier Section 25)' },
    FLC: { name: 'Public foreign subsidiary', note: 'Subsidiary of a foreign company, public' },
    FTC: { name: 'Private foreign subsidiary', note: 'Subsidiary of a foreign company, private' },
    GOI: { name: 'Government of India company', note: 'Owned by the Central Government' },
    SGC: { name: 'State government company', note: 'Owned by a State Government' },
    GAP: { name: 'Public guarantee company', note: 'Limited by guarantee, public' },
    GAT: { name: 'Private guarantee company', note: 'Limited by guarantee, private' },
    ULL: { name: 'Public unlimited company', note: 'Unlimited liability, public' },
    ULT: { name: 'Private unlimited company', note: 'Unlimited liability, private' }
  };

  var FIRST_YEAR = 1850;

  function currentYear() {
    return new Date().getFullYear();
  }

  function isDigits(s) {
    return /^[0-9]+$/.test(s);
  }

  function isLetters(s) {
    return /^[A-Z]+$/.test(s);
  }

  // Edit distance, used to suggest a state code for a near miss.
  function distance(a, b) {
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
        );
      }
      prev = cur.slice();
    }
    return prev[n];
  }

  function nearestState(code) {
    var best = null, bestScore = 99, key, score, d;
    for (key in STATES) {
      if (!Object.prototype.hasOwnProperty.call(STATES, key)) continue;
      d = distance(code, key);
      // Same first letter is a stronger signal than raw edit distance.
      score = d * 2 - (code.charAt(0) === key.charAt(0) ? 1 : 0);
      if (score < bestScore) { bestScore = score; best = key; }
    }
    return bestScore <= 3 ? best : null;
  }

  function nearestType(code) {
    var best = null, bestScore = 99, key, d;
    for (key in TYPES) {
      if (!Object.prototype.hasOwnProperty.call(TYPES, key)) continue;
      d = distance(code, key);
      if (d < bestScore) { bestScore = d; best = key; }
    }
    return bestScore <= 2 ? best : null;
  }

  /**
   * Turn one pasted line into candidate codes.
   * Handles bullets, numbering, a "CIN:" label, commas and stray spaces.
   */
  function extract(line) {
    var text = String(line == null ? '' : line).trim();
    if (!text) return [];

    text = text
      .replace(/^[-\u2022*\u00b7\u2013\u2014>]+\s*/, '')
      .replace(/^\d+[.)]\s+/, '')
      .replace(/^(cin|llpin|llp\s*in)\s*[:=–-]?\s*/i, '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .trim();

    if (!text) return [];

    var squeezed = text.replace(/\s+/g, '').toUpperCase();

    // A whole line that looks like one code, even with spaces inside it.
    if (squeezed.length === 21 || /^[A-Z]{3}-?[0-9]{1,4}$/.test(squeezed)) {
      return [makeToken(text)];
    }

    var parts = text
      .split(/[\s,;|]+/)
      .filter(function (part) { return part.length > 0; });

    // "hello world" is one wrong entry, not two.
    if (parts.length > 1 && parts.every(function (part) {
      return part.length < 7 && !/[0-9]/.test(part);
    })) {
      return [makeToken(text)];
    }

    // A pasted table row: keep the codes, drop the company name beside them.
    var hasCode = parts.some(function (part) {
      return /^[A-Z0-9-]{6,25}$/.test(part.toUpperCase()) && /[0-9]/.test(part);
    });
    if (hasCode) {
      parts = parts.filter(function (part) { return /[0-9]/.test(part); });
    }

    return parts.map(makeToken);
  }

  function makeToken(text) {
    var display = text.toUpperCase().replace(/\s+/g, '').replace(/^[.,;:]+|[.,;:]+$/g, '');
    var notes = [];
    if (/\s/.test(text)) notes.push('spaces ignored');
    return { raw: text, display: display, notes: notes };
  }

  function error(field, span, message, hint) {
    return { field: field, span: span, message: message, hint: hint || null };
  }

  function field(label, value, sub) {
    return { label: label, value: value, sub: sub || null };
  }

  function checkCIN(token, maxYear) {
    var code = token.display.replace(/-/g, '');
    var errors = [];
    var fields = [];
    var upper = maxYear || currentYear();

    if (code.length !== 21) {
      errors.push(error(
        'Length', 'whole number',
        'A CIN is 21 characters. This one has ' + code.length + '.',
        code.length === 7 ? 'Seven characters looks like an LLPIN.' : null
      ));
      return {
        kind: 'CIN', code: token.display, valid: false, fields: [], errors: errors, notes: token.notes
      };
    }

    fields.push(field('Entity', 'Company', 'Companies Act'));

    var listing = code.slice(0, 1);
    var industry = code.slice(1, 6);
    var industryValue = null;
    var state = code.slice(6, 8);
    var yearPart = code.slice(8, 12);
    var type = code.slice(12, 15);
    var regNo = code.slice(15, 21);

    // 1. Listing status
    if (!/^[LU]$/.test(listing)) {
      errors.push(error(
        'Listing status', 'character 1',
        'Character 1 is "' + listing + '". A CIN starts with L for a listed company or U for an unlisted one.'
      ));
    } else {
      fields.push(field('Listing', listing === 'L' ? 'Listed' : 'Unlisted',
        listing === 'L' ? 'Listed on a recognised exchange' : 'Not listed'));
    }

    // 2. Industry code
    if (!isDigits(industry)) {
      errors.push(error(
        'Industry code', 'characters 2 to 6',
        'Characters 2 to 6 should be the five-digit industry code, but this one is "' + industry + '".'
      ));
    }

    if (isDigits(industry)) industryValue = industry;

    // 3. State code
    if (!isLetters(state)) {
      errors.push(error(
        'State code', 'characters 7 and 8',
        'Characters 7 and 8 should be the two-letter state code, but this one is "' + state + '".'
      ));
    } else if (!STATES[state]) {
      var near = nearestState(state);
      errors.push(error(
        'State code', 'characters 7 and 8',
        '"' + state + '" is not a state or ROC code.',
        near ? 'Did you mean ' + near + ' (' + STATES[near].name + ')?' : null
      ));
    } else {
      fields.push(field('State', STATES[state].name, state + ' · ROC ' + STATES[state].roc));
    }

    // 4. Year of incorporation
    if (!isDigits(yearPart)) {
      errors.push(error(
        'Year of incorporation', 'characters 9 to 12',
        'Characters 9 to 12 should be the four-digit year of incorporation, but this one is "' + yearPart + '".'
      ));
    } else {
      var y = parseInt(yearPart, 10);
      if (y < FIRST_YEAR || y > upper) {
        errors.push(error(
          'Year of incorporation', 'characters 9 to 12',
          y + ' is outside the possible range for an Indian company, ' + FIRST_YEAR + ' to ' + upper + '.',
          y > upper ? 'The year cannot be in the future.' : null
        ));
      } else {
        fields.push(field('Incorporated', yearPart, (upper - y) + (upper - y === 1 ? ' year ago' : ' years ago')));
      }
    }

    // 5. Company type code
    if (!isLetters(type)) {
      errors.push(error(
        'Company type', 'characters 13 to 15',
        'Characters 13 to 15 should be the three-letter company type, but this one is "' + type + '".'
      ));
    } else if (!TYPES[type]) {
      var hint = null;
      if (type === 'PVT') {
        hint = 'PVT is not used in a CIN. Private limited companies carry PTC.';
      } else if (type === 'LLP') {
        hint = 'An LLP has an LLPIN, not a CIN.';
      } else {
        var nearType = nearestType(type);
        if (nearType) hint = 'Did you mean ' + nearType + ' (' + TYPES[nearType].name + ')?';
      }
      errors.push(error(
        'Company type', 'characters 13 to 15',
        '"' + type + '" is not a company type code.', hint
      ));
    } else {
      fields.push(field('Type', TYPES[type].name, type));
    }

    // 6. Registration number
    if (!isDigits(regNo)) {
      errors.push(error(
        'Registration number', 'characters 16 to 21',
        'Characters 16 to 21 should be the six-digit ROC registration number, but this one is "' + regNo + '".'
      ));
    } else if (/^0+$/.test(regNo)) {
      errors.push(error(
        'Registration number', 'characters 16 to 21',
        '000000 is not a registration number the ROC issues.'
      ));
    } else {
      fields.push(field('Registration no.', regNo, 'Serial at the ROC'));
    }

    return {
      kind: 'CIN',
      code: token.display,
      valid: errors.length === 0,
      fields: orderFields(fields),
      errors: errors,
      notes: token.notes,
      industry: industryValue
    };
  }

  function orderFields(fields) {
    var order = ['Entity', 'Listing', 'State', 'Incorporated', 'Type', 'Industry code', 'Registration no.'];
    return fields.slice().sort(function (a, b) {
      return order.indexOf(a.label) - order.indexOf(b.label);
    });
  }

  function checkLLPIN(token, format) {
    var code = token.display.replace(/-/g, '');
    var errors = [];
    var fields = [];
    var isHyphenated = format === 'hyphen';

    if (code.length !== 7) {
      errors.push(error(
        'Length', 'whole number',
        'An LLPIN is seven characters, three letters and four digits. This one has ' + code.length + '.',
        code.length === 21 ? 'Twenty-one characters looks like a CIN.' : null
      ));
      return { kind: 'LLPIN', code: token.display, valid: false, fields: [], errors: errors, notes: token.notes, format: format };
    }

    var series = code.slice(0, 3);
    var serial = code.slice(3, 7);

    if (!isLetters(series)) {
      errors.push(error(
        'LLPIN series', 'characters 1 to 3',
        'The first three characters should be letters, but this one is "' + series + '".'
      ));
    } else {
      fields.push(field('LLPIN series', series, 'Alphabetic series'));
    }

    if (!isDigits(serial)) {
      errors.push(error(
        'LLPIN number', 'characters 4 to 7',
        'The last four characters should be digits, but this one is "' + serial + '".'
      ));
    } else if (/^0+$/.test(serial)) {
      errors.push(error(
        'LLPIN number', 'characters 4 to 7',
        '0000 is not a valid LLPIN number.'
      ));
    } else {
      fields.push(field('LLPIN number', serial, 'Serial number'));
    }

    fields.unshift(field('Entity', 'LLP', 'Limited liability partnership'));

    return {
      kind: 'LLPIN',
      code: token.display,
      valid: errors.length === 0,
      fields: fields,
      errors: errors,
      notes: token.notes,
      format: format
    };
  }

  /**
   * Check one pasted token. Returns a result object the UI can render as is.
   */
  function checkToken(token, options) {
    var opts = options || {};
    var code = token.display;
    var bare = code.replace(/-/g, '');
    var result;

    var llpinFormat = code.indexOf('-') > -1 ? 'hyphen' : 'plain';

    if (/^[A-Z]{3}-[0-9]{4}$/.test(code)) {
      result = checkLLPIN(token, 'hyphen');
    } else if (/^[A-Z]{3}[0-9]{4}$/.test(code)) {
      result = checkLLPIN(token, 'plain');
    } else if (bare.length === 21 || bare.length >= 12) {
      // Long enough to be a CIN attempt; a wrong length is reported as such.
      result = checkCIN(token, opts.maxYear);
    } else if (/^[A-Z]{3}[0-9]/.test(bare)) {
      // Three letters and digits, but the wrong length for an LLPIN.
      result = checkLLPIN(token, llpinFormat);
    } else if (bare.length === 0) {
      result = null;
    } else {
      result = {
        kind: 'UNKNOWN',
        code: code,
        valid: false,
        fields: [],
        errors: [error(
          'Not a CIN or LLPIN', 'whole entry',
          bare.length === 7 || bare.length === 8
            ? 'Seven characters is right for an LLPIN, but an LLPIN is three letters followed by four digits.'
            : 'This is ' + bare.length + ' characters. A CIN is 21 and an LLPIN is 7.',
          /[^A-Z0-9-]/.test(bare) ? 'It also contains characters that never appear in either number.' : null
        )],
        notes: token.notes
      };
    }

    if (result) {
      result.input = token.raw;
      result.hyphenated = result.kind === 'LLPIN' && result.format === 'hyphen';
    }
    return result;
  }

  /**
   * Check a whole pasted list.
   * Returns { entries, total, valid, invalid, duplicates, blank, truncated }
   */
  function checkList(text, options) {
    var opts = options || {};
    var maxLines = opts.maxLines || 5000;
    var lines = String(text == null ? '' : text).replace(/\s+$/, '').split(/\r\n|\r|\n/);
    var entries = [];
    var seen = Object.create(null);
    var blank = 0;
    var duplicates = 0;
    var truncated = 0;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) { blank++; continue; }
      var tokens = extract(line);
      if (!tokens.length) { blank++; continue; }

      for (var t = 0; t < tokens.length; t++) {
        if (entries.length >= maxLines) { truncated++; continue; }
        var result = checkToken(tokens[t], opts);
        if (!result) { blank++; continue; }
        result.line = i + 1;
        if (seen[result.code]) {
          result.duplicateOf = seen[result.code];
          duplicates++;
        } else {
          seen[result.code] = result.line;
        }
        entries.push(result);
      }
    }

    var valid = 0;
    for (var e = 0; e < entries.length; e++) if (entries[e].valid) valid++;

    return {
      entries: entries,
      total: entries.length,
      valid: valid,
      invalid: entries.length - valid,
      duplicates: duplicates,
      blank: blank,
      truncated: truncated
    };
  }

  var api = {
    STATES: STATES,
    TYPES: TYPES,
    FIRST_YEAR: FIRST_YEAR,
    currentYear: currentYear,
    extract: extract,
    checkToken: checkToken,
    checkList: checkList
  };

  root.CINChecker = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
