# CIN and LLPIN checker

A single page that takes a pasted list of Corporate Identification Numbers and LLPINs and, for
each line, says whether it is well formed, which part is wrong when it is not, and what the
number itself tells you: company or LLP, listed or unlisted, state, year of incorporation and
company type.

Live: <https://altamashfrgn472.github.io/cin-llpin-checker/>

![The checker with a mixed list of results](docs/screenshot.png)

## What it does

- Paste any number of CINs and LLPINs, one per line, and get one result card per entry.
- A valid entry is decoded field by field. An invalid entry names the field, the character
  positions and a plain sentence about what is wrong, and suggests a correction when a near
  miss is likely (`KN` for `KA`, `PVT` for `PTC`).
- The summary counts valid, invalid and repeated entries, and says how long the check took.
- Empty input gets a prompt and clickable samples. Long input is checked in one pass and
  rendered in batches, so the page never locks up.
- `Copy report` puts the whole list on the clipboard as tab separated rows, ready for Excel.
- The page works on a phone first and on a laptop second, and follows the system dark mode.

## The CIN, part by part

A CIN is 21 characters in six parts:

| Part | Positions | What it holds |
| --- | --- | --- |
| Listing status | 1 | `L` listed, `U` unlisted, as at the date of issue |
| Industry code | 2 to 6 | Five digits from the NIC code declared at incorporation |
| State code | 7 and 8 | Two letters for the state and ROC of the registered office |
| Year | 9 to 12 | Calendar year of incorporation |
| Company type | 13 to 15 | `PLC`, `PTC`, `OPC` and the rest |
| Registration number | 16 to 21 | Six digit serial at the ROC |

`L85110KA1981PLC013115` reads as a listed public company, industry 85110, registered in
Karnataka in 1981, ROC registration number 013115.

## The LLPIN

An LLP gets an LLPIN, not a CIN. It is three letters and four digits, printed with a hyphen
in older numbers (`AAB-1234`) and without one in newer ones (`AAB1234`). Both are accepted, and
the result says which form was pasted. An LLPIN does not encode state, year or listing status,
and the page does not invent them.

## What is checked

- Length, and the shape of each segment (digits where digits belong, letters where letters do).
- Listing status is `L` or `U`.
- State code against the list of state and ROC codes, including the states that carry more
  than one: `MH` and `PN` for Maharashtra, `TN` and `TZ` for Tamil Nadu, `TG` and `TS` for
  Telangana, `UK`, `UR` and `UT` for Uttarakhand, `OR` and `OD` for Odisha.
- Year between 1850 and the current year.
- Company type against the twelve MCA ownership codes, with a specific correction for `PVT`
  (private companies carry `PTC`) and for `LLP` (an LLP has an LLPIN).
- Registration number is numeric and not all zeros.
- Repeats across the list, so a pasted duplicate is visible instead of silently counted twice.

Input is treated the way a spreadsheet pastes it: lower case is fine, spaces inside a number
are ignored, commas and semicolons separate entries, bullets and `1.` numbering are stripped,
a leading `CIN:` or `LLPIN:` label is dropped, a trailing full stop is ignored, and a company
name pasted beside the number is left out.

## What is not checked

- **Whether the company exists.** The page is static and does not query MCA, so `Valid` means
  "well formed", not "this company is registered". The page says so under the results.
- **Current status.** Listing status is what the CIN recorded when it was issued. Companies
  list, delist and convert; `PLC` can become `PTC` on conversion.
- **The industry code against NIC tables.** Any five digits are accepted. The code follows
  whichever NIC edition applied at incorporation, and it describes the declared activity at
  that time, not what the company does now.

## Run it

No build step, no dependencies. Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8080
```

## Tests

The rules live in `assets/checker.js` with no DOM in them, so they run under Node:

```bash
node --test tests/*.test.js
```

27 tests cover the cases that usually break a CIN parser: lower case, spaces inside a number,
comma separated lists, a name pasted beside the code, the near miss state code, `PVT` against
`PTC`, a future year, a short number, an all zero registration number, several faults at once,
both LLPIN forms, duplicate counting and a 600 line list.

## Design decisions

**Plain HTML, CSS and JavaScript, no framework.** The whole page is about 40 KB and loads on a
phone with no build step and nothing to keep in step. A CIN checker is a form and a list; a
framework would add weight without removing any work.

**Errors point at a field, not at the number.** "Invalid CIN" makes the user compare 21
characters by eye. Naming the field and the positions ("characters 7 and 8") turns the page into
something a CA can act on, and a suggestion (`KN` to `KA`) usually fixes the typo in one click
of the eye.

**Tolerant input, strict output.** The real input is a column copied out of Excel, so the parser
takes the mess (case, spaces, commas, labels, bullets, table rows) and then applies strict rules
to what is left. Tolerance is in the reading, never in the verdict.

**Valid means well formed, and the page says so.** A checker that quietly implies it has
confirmed a company exists is worse than no checker. The footnote under the results is part of
the design, not small print.

**Long lists are a first class case.** Checking is one pass over the lines; rendering is batched
with `requestAnimationFrame` in chunks of 40 cards, and past 300 entries the page lists the
first 300 while the summary and the copied report still cover every line. A 5,000 entry paste
is checked in a few milliseconds.

**One accent per state, monospace for codes.** Warm paper, ink text, green for a pass and red
for a problem, nothing else competing. Codes are set in a monospace face with tabular figures so
21 characters can be compared down a column, and the six parts of a CIN are colour coded once,
in the explainer, where they teach rather than decorate.

**Accessible by default.** A real label on the textarea, `Ctrl`/`Cmd` + `Enter` to run, visible
focus rings, a live summary for screen readers, native `<details>` for the reference tables,
and contrast that holds in both colour schemes.

## Files

```
index.html          the page
assets/site.css     tokens, layout, components
assets/checker.js   the rules: parsing, CIN and LLPIN validation
assets/app.js       page wiring: rendering, summary, report copy
tests/              Node tests for the rules
```

## Sources

- CIN structure: Ministry of Statistics and Programme Implementation, ASI return instructions
  (CIN field definition), <https://mospi.gov.in/sites/default/files/publication_reports/Instruction.pdf>
- State and ROC codes: <https://learn.cspratik.com/docs/other-resources/state-codes-cin-format/>
- Company type codes: <https://taxguru.in/company-law/cin-corporate-identification-number/>
