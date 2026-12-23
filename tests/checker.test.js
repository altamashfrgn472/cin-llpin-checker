/*
 * Run with: node --test tests/
 * Covers the cases that tend to break a CIN parser: case, spacing, commas,
 * the state codes that look like typos, the type codes people confuse,
 * and both LLPIN forms.
 */
const test = require('node:test');
const assert = require('node:assert');
const { checkList, checkToken, extract } = require('../assets/checker.js');

const YEAR = 2026;

function one(input) {
  const tokens = extract(input);
  assert.strictEqual(tokens.length, 1, `expected one token for "${input}"`);
  return checkToken(tokens[0], { maxYear: YEAR });
}

test('accepts a listed public company', () => {
  const r = one('L85110KA1981PLC013115');
  assert.strictEqual(r.valid, true);
  assert.strictEqual(r.kind, 'CIN');
  assert.strictEqual(r.errors.length, 0);
});

test('accepts an unlisted private company', () => {
  const r = one('U72900KA2008PTC046374');
  assert.strictEqual(r.valid, true);
});

test('accepts the Pune ROC code PN', () => {
  const r = one('U15549PN1992FTC065522');
  assert.strictEqual(r.valid, true);
  assert.strictEqual(r.fields.find(f => f.label === 'State').value, 'Maharashtra (Pune)');
});

test('accepts lowercase input', () => {
  assert.strictEqual(one('u74900dl2015ptc282029').valid, true);
});

test('accepts spaces inside a pasted CIN', () => {
  const r = one('U 74900 DL 2015 PTC 282029');
  assert.strictEqual(r.valid, true);
  assert.ok(r.notes.includes('spaces ignored'));
});

test('accepts a CIN label and surrounding commas', () => {
  assert.strictEqual(one('CIN: U74900DL2015PTC282029,').valid, true);
});

test('accepts the older hyphenated LLPIN', () => {
  const r = one('AAB-1234');
  assert.strictEqual(r.valid, true);
  assert.strictEqual(r.kind, 'LLPIN');
  assert.strictEqual(r.format, 'hyphen');
});

test('accepts the current LLPIN form', () => {
  const r = one('AAB1234');
  assert.strictEqual(r.valid, true);
  assert.strictEqual(r.format, 'plain');
});

test('accepts an LLPIN pasted with a space', () => {
  assert.strictEqual(one('AAB 1234').valid, true);
});

test('rejects PVT and points at PTC', () => {
  const r = one('U74900DL2015PVT282029');
  assert.strictEqual(r.valid, false);
  assert.match(r.errors[0].message, /not a company type code/);
  assert.match(r.errors[0].hint, /PTC/);
});

test('names the state code when it is wrong', () => {
  const r = one('U74900XX2015PTC282029');
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.errors[0].field, 'State code');
});

test('suggests the nearest state code', () => {
  const r = one('U74900KN2015PTC282029');
  assert.match(r.errors[0].hint, /KA/);
});

test('rejects a bad listing status', () => {
  const r = one('X74900DL2015PTC282029');
  assert.strictEqual(r.errors[0].field, 'Listing status');
});

test('rejects a year in the future', () => {
  const r = one('U74900DL2031PTC282029');
  assert.strictEqual(r.errors[0].field, 'Year of incorporation');
  assert.match(r.errors[0].message, /outside the possible range/);
});

test('rejects letters in the industry code', () => {
  const r = one('U74A00DL2015PTC282029');
  assert.strictEqual(r.errors[0].field, 'Industry code');
});

test('rejects a short CIN and reports the length', () => {
  const r = one('U74900DL2015PTC28202');
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.errors[0].field, 'Length');
  assert.match(r.errors[0].message, /21 characters/);
});

test('rejects an all-zero registration number', () => {
  const r = one('U74900DL2015PTC000000');
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.errors[0].field, 'Registration number');
});

test('reports several faults at once', () => {
  const r = one('U74A00DL20X5PTC2820O9');
  assert.ok(r.errors.length >= 3);
});

test('rejects plain words', () => {
  const r = one('not a cin');
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.kind, 'UNKNOWN');
  assert.match(r.errors[0].message, /three letters followed by four digits/);
});

test('ignores a trailing full stop', () => {
  assert.strictEqual(one('U74900DL2015PTC282029.').valid, true);
});

test('keeps the code and drops a name pasted beside it', () => {
  const tokens = extract('U74900DL2015PTC282029\tAcme Trading Private Limited');
  assert.strictEqual(tokens.length, 1);
  assert.strictEqual(tokens[0].display, 'U74900DL2015PTC282029');
});

test('names the entity on a CIN', () => {
  const r = one('L85110KA1981PLC013115');
  assert.strictEqual(r.fields[0].label, 'Entity');
  assert.strictEqual(r.fields[0].value, 'Company');
});

test('splits a comma separated line', () => {
  const tokens = extract('L85110KA1981PLC013115, U72900KA2008PTC046374');
  assert.strictEqual(tokens.length, 2);
});

test('splits a space separated pair of CINs', () => {
  const tokens = extract('L85110KA1981PLC013115 U72900KA2008PTC046374');
  assert.strictEqual(tokens.length, 2);
});

test('counts valid, invalid, repeats and blank lines', () => {
  const list = [
    'U74900DL2015PTC282029',
    '',
    'u74900dl2015ptc282029',
    'U74900DL2015PVT282029',
    '   ',
    'AAB-1234'
  ].join('\n');
  const r = checkList(list, { maxYear: YEAR });
  assert.strictEqual(r.total, 4);
  assert.strictEqual(r.valid, 3);
  assert.strictEqual(r.invalid, 1);
  assert.strictEqual(r.duplicates, 1);
  assert.strictEqual(r.blank, 2);
});

test('stops at the entry limit and says so', () => {
  const line = 'U74900DL2015PTC282029';
  const r = checkList(Array(10).fill(line).join('\n'), { maxYear: YEAR, maxLines: 4 });
  assert.strictEqual(r.total, 4);
  assert.ok(r.truncated > 0);
});

test('handles a few hundred lines quickly', () => {
  const lines = [];
  for (let i = 0; i < 600; i++) {
    lines.push(`U${String(74900 + i).slice(0, 5)}KA2015PTC${String(100000 + i)}`);
  }
  const started = Date.now();
  const r = checkList(lines.join('\n'), { maxYear: YEAR });
  const ms = Date.now() - started;
  assert.strictEqual(r.total, 600);
  assert.ok(ms < 400, `600 entries took ${ms}ms`);
});
