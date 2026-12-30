# Torpkassa: spec

A shared pot for the summerhouse förening. Members pay in predictable amounts, the pot pays the
bills, and any surplus is a buffer for renovations. The app answers five questions:

1. What are our standing costs per month and year?
2. Do the agreed contributions cover them, and with what margin?
3. How do the contributions balance between the three owner families?
4. What is each person expected to pay in, after what they have already paid out themselves?
5. Which numbers do we need for the tax return?

The interface and reports are in Swedish. Expected volume is about 30 documents a year.

**Out of scope:** per-bill settlement between families, year-end refunds, bank integration, filing
tax returns, and formal double-entry bookkeeping.

## Parts

| Part | Used by | Runs | Holds data |
|---|---|---|---|
| **Kvitto** | every member, mostly on a phone | static page | no |
| **Kassan** | the accountant, on a Mac | static page | yes, in a folder or zip on their computer |
| **Rapport** | every member | HTML file sent by mail | read-only copy |

There is no server, database, login or API key. Both pages are plain files on any static HTTPS host,
and the host never receives any of the förening's data.

### Kvitto (static page)

The member enters who paid, amount, date, what it was for, and optionally where it was bought and a
category, and attaches a photo or PDF. The page never uploads anything. It produces the original file plus a `.txt` file with a readable
summary and the same data as JSON.

The payer is picked from a list of names or written by hand. The names come with a link that Kassan
makes under Inställningar, `…/kvitto/#namn=Asta,Birk`. Browsers do not send the part after `#` to
the host. The page remembers the names in `localStorage`, so the plain address works after the
first visit. Without names there is only the text field. Nothing else is stored.

- **Phone:** the system share sheet (`navigator.share`) hands the files to the mail app. Zip is not
  on MDN's list of commonly shareable types, while PDF, images and text are, so files are shared
  unzipped.
- **Desktop, or when `navigator.canShare()` says no:** download a zip and attach it by hand.
  `mailto:` links cannot carry attachments.

### Kassan (static page with local files)

- **Chrome and Edge:** the accountant picks the data folder once (`showDirectoryPicker`), and the
  page reads and writes files there directly. The browser may ask for permission again on later
  visits.
- **Firefox and Safari** lack that API. The accountant opens a zip of the data folder and saves a
  new zip when done. A working copy in IndexedDB survives a reload, but browsers may clear it, so
  the zip is what counts. The page shows when there are changes since the last saved zip, and warns
  before closing.
- **Importera / Exportera** exist in every browser and use the same zip as the report export, so
  data can move between browsers and computers. They sit in a discreet menu when a folder is open,
  and are the main buttons otherwise. The exported file name has date and time.
- Importing validates the whole zip first, then replaces everything after a confirmation that shows
  the number of posts and latest change on both sides. An invalid zip changes nothing.
- New bills are added by dropping the mailed files, a zip from Kvitto, or a bare PDF. Manual entry
  always works. A dropped zip that contains `installningar.json` is a full export and goes through
  Importera instead, so it can never be mistaken for a receipt.
- The same bill imported twice is detected by file hash.
- A Content-Security-Policy with `connect-src 'self'` stops the page from sending data elsewhere.

**Månadens avgifter.** Lists everyone the plan expects something from in a month, members first and
then bruksavgift per family, each with a checkbox and the planned amount. The accountant checks
those who have paid, changes amounts that differ, and saves them all at once as ordinary payments.
Nothing is checked beforehand, and "check all" skips those who have nothing left to pay. What is already registered in the month is shown.

**Bill dialog.** Shows the bill on the left (PDF.js) and the form on the right:

- supplier and/or what it is for (at least one), date paid, total, and period (month, quarter, year,
  or own dates)
- one row by default, which takes the whole total and moms. More rows on demand, the second one
  prefilled as usage cost
- category, which starts as Övrigt
- folded away, with the current values in the summary: recurrence, who a row falls on, and tax link
- with several rows, behind a cogwheel: moms per row or as one sum that is spread proportionally
  over the rows, and whether row amounts are with or without moms

A new cost starts with a choice between picking a bill and manual entry. A date and supplier in the
file name are prefilled, as is a known supplier found in the text of the PDF.

A receipt from Kvitto that lacks nothing is shown as a summary that only has to be accepted. What
it was for is the title of the post in lists, or else the supplier is.

The active field is highlighted. Clicking or selecting an amount, a date or a supplier in the bill
copies it to the form and moves on to the next field. Every field can be edited by hand. Swedish formats are understood:
`1 234,50 kr`, `1.234,50`, and non-breaking spaces. Photos and scanned PDFs have no selectable
text, so there the amounts are typed while looking at the bill.

Category, who a row falls on, recurrence and tax link are prefilled from the previous bill from the
same supplier; amounts never are. The dialog shows the difference between the rows and the total,
and saves only when it is zero.

**AI chat by copy and paste.** The dialog can copy a question with the text of the bill, for the
accountant to paste into an AI chat of their choice, and fills in the form from the JSON answer.
Scans and photos have to be attached in the chat. The page itself sends nothing. The answer goes
through the same checks as manual entry and is never saved without review.

### Rapport

One self-contained HTML file with these pages: Översikt, Familjer, Inbetalningar, Kostnader,
Kassan, and Skatt. Översikt keeps to the main figures: what is left to pay is on Inbetalningar, and
things to check come last. The zip export contains the same report with working links to every original bill.

## Data folder

Lives outside this repo.

```
torp-data/
  README.md              how to read the folder and how sums are computed
  installningar.json     members, families, contribution plan, categories, opening balance
  poster/*.json          one file per cost, income or contribution
  underlag/*             original bills and photos
  resultat/<year>.json   computed numbers
  resultat/<year>.html   report
```

`poster/` and `installningar.json` are the source of truth. `resultat/` can always be regenerated.
Amounts are stored as integer öre.

## Model

### Cost

A cost has a supplier, a period it covers, a payer (the pot or a member), and one or more **parts**.
Each part has an amount, moms, a category and:

- **who it falls on:** `alla` (the pot, for everyone) or `brukare` (named families)
- **recurrence:** `löpande` (standing) or `engång` (repair, investment)
- **tax link:** `medlemsverksamhet`, `skog` or `oklart`

Costs are spread over the period they cover when showing monthly figures.

**Example, garbage bill.** 600 yearly fee + 400 usage + 300 moms = 1,300 kr. Moms follows the
parts proportionally:

| Part | Falls on | Before moms | Moms | Total |
|---|---|---|---|---|
| Yearly fee | alla | 600 | 180 | 780 |
| Usage | the two families staying in the main house | 400 | 120 | 520 (260 each) |

The family next door shares the yearly fee as an owner, but not the usage. (25% moms on 1,000 is
250 rather than 300, so the check on sub-amounts would flag these napkin figures.)

### Contribution plan

The families decide the amounts; the app never proposes who should pay what. Each member has a
monthly amount, valid from a month, and changes apply forward only.

Usage parts become a separate **bruksavgift** for the families concerned. It is a fixed monthly
amount, so it stays predictable. The app shows last year's usage ÷ 12 as a reference when setting it.

    expected    = monthly amounts for the period (bruksavgift is per family)
    left to pay = expected − paid in − own outlays

**Own outlays** (petrol, a house insurance bundled with someone's car insurance) count at the
amount the member states. In the books they are recorded gross, as a contribution and a cost, so
the pot's totals and the tax figures stay complete. If outlays exceed what is expected, the excess
carries forward as a credit.

### Planning view

Monthly amounts can be changed per person with immediate feedback on total coverage, coverage per
family, and yearly buffer growth. Changes are a draft until saved as the plan.

    coverage = yearly contributions ÷ yearly standing costs that fall on alla

Bruksavgifter are compared with usage costs separately. One-off costs and forest income affect the
pot's balance but not the coverage, so a felling year does not hide that contributions are too low.
The view also shows how many months of standing costs the buffer would last.

Before a full year of bills exists, costs can be entered as estimates (`uppskattad`). They count
towards the guideline, never towards the pot's balance or the tax page, and are marked in the report.

### Balance between families

The property has three owner families, with equal shares unless changed in the settings.

    family's cost share = share × standing costs on alla + its part of usage costs
    family's plan       = its members' amounts + its bruksavgift

The report shows cost share, plan, and what has actually been paid (including own outlays) per
family and year. One-off costs are shown per family by share on a separate line. This is
information for discussion: it creates no debts between families.

**Example with invented figures**, also used as a test fixture. Standing costs are 48,000 kr a year
on alla and 6,000 kr of usage split between A and B. A and B each have three members at 200 kr and
one at 1,500 kr a month; C has three at 200 kr. A and B each pay a bruksavgift of 250 kr a month.

| Family | Share of alla | Usage | Cost share | Plan per year | Plan ÷ cost share |
|---|---|---|---|---|---|
| A | 16,000 | 3,000 | 19,000 | 28,200 | 148% |
| B | 16,000 | 3,000 | 19,000 | 28,200 | 148% |
| C | 16,000 | 0 | 16,000 | 7,200 | 45% |
| Total | 48,000 | 6,000 | 54,000 | 63,600 | 118% |

Coverage of the costs on alla is 57,600 ÷ 48,000 = 120%, so the pot is healthy while the balance
between families is not. The report must make both visible.

### Invariants (tested)

- Parts of a cost add up to its total, to the öre.
- Splitting an amount never creates or loses an öre.
- Closing balance = opening balance + cash in − cash out. Own outlays do not move cash.
- The families' cost shares add up to the total standing costs.
- Estimates never change the pot's balance or the tax page.
- Recomputing from the same files gives identical results.

## Tax page

The page collects numbers and links each one to its posts and bills. It is a guide for whoever
files, not tax advice. It shows the same numbers whatever the type of förening:

- contributions by type (medlemsavgift, bruksavgift, insats) and own outlays
- costs by category and tax link, before moms, moms, and total
- forest and other income, before moms, moms, and total
- property fee or tax paid (category `fastighetsavgift`)
- opening and closing balance

The table below is shown as help text for finding the right box, for both types.

| | Ideell förening | Ekonomisk förening |
|---|---|---|
| Form | Inkomstdeklaration 3 with INK3R and INK3S [1][2] | Inkomstdeklaration 2 with INK2R and INK2S, every year [3] |
| Medlemsavgifter | tax-free, INK3R 6.1 [2] | tax-free where they cover administration: INK2R 3.4, removed at INK2S 4.5c [3] |
| Costs those fees cover | not deductible [2] | not deductible, added back at INK2S 4.3c [3] |
| Insatser | not covered by the pages read | tax-free, restricted equity [3] |

For an ideell förening that is not allmännyttig, income from property and business is taxable at
20.6%, and costs connected to that income are deductible [1]. A financial year ending in
September–December 2026 is due 2 August 2027 [1].

What this means for the data:

- **Tax link on every cost part.** Costs connected to taxable income are treated differently from
  costs covered by member fees.
- **Contribution types kept apart:** medlemsavgift, bruksavgift and insats. Skatteverket says to
  separate member fees from other fees, and treats fees for things like water and roads as
  taxable in an ideell förening [1]. A bruksavgift could fall in that group.
- **Moms stored per part.** Businesses with turnover up to 120,000 kr a year can be exempt from
  moms, and then normally cannot deduct moms on purchases [4]. The page warns when taxable sales
  approach the limit, which a felling year might.
- **`oklart` is listed first** on the tax page, so undecided posts are visible.

To confirm with Skatteverket: how felling income is reported, whether bruksavgifter are taxable,
whether the moms exemption applies to this förening, and how fastighetsavgift is reported.

Sources, read 2026-12-29:
[1] [Deklarera och betala skatt i en ideell förening](https://www.skatteverket.se/foreningar/deklarera/deklareraochbetalaskattienideellforeningelleretttrossamfund.4.1927c51b15e7ee438721ff8.html)
[2] [Så fyller du i Inkomstdeklaration 3](https://www.skatteverket.se/foreningar/deklarera/safyllerduiinkomstdeklaration3.4.1927c51b15e7ee43872276b.html)
[3] [Deklarera åt en ekonomisk förening](https://www.skatteverket.se/foreningar/deklarera/deklareraatenekonomiskforening.4.7eada0316ed67d7282c9fa.html)
[4] [När du inte behöver momsregistrera](https://www.skatteverket.se/foretag/moms/momsregistrering/ivissafallbehoverduinteregistreradittforetagformoms.4.3152d9ac158968eb8fd1efe.html)

## Data types

JSON keys are Swedish without å, ä and ö, and the TypeScript types mirror them. Dates are
`YYYY-MM-DD` and months `YYYY-MM`. Zod schemas in the core are the single definition; types are
inferred from them.

```ts
type Ore = number;   // integer
type Date = string;  // YYYY-MM-DD
type Month = string; // YYYY-MM

type Installningar = {
  familjer: { id: string; namn: string; andel: number }[]; // integer weight, default 1
  medlemmar: { id: string; namn: string; familj: string }[];
  plan: { medlem: string; manadsbelopp: Ore; from: Month }[];
  bruksavgifter: { familj: string; manadsbelopp: Ore; from: Month }[];
  kategorier: { id: string; namn: string }[]; // must include id "fastighetsavgift"
  ingaendeSaldo: { datum: Date; belopp: Ore };
};

type Skattekoppling = "medlemsverksamhet" | "skog" | "oklart";

type Kostnad = {
  typ: "kostnad"; id: string; leverantor: string;
  notering?: string;                  // what it was for; required when leverantor is empty
  datum: Date;                        // paid
  period: { from: Date; tom: Date };  // inclusive
  betaldAv: "kassan" | { medlem: string };
  uppskattad: boolean;
  total: Ore;                         // as stated on the bill, including moms
  underlag: { fil: string; sha256: string }[];
  delar: {
    belopp: Ore;                      // including moms
    moms: Ore;
    kategori: string;
    fallerPa: "alla" | { brukare: string[] }; // family ids, split equally
    lopande: boolean;                 // false = one-off
    skattekoppling: Skattekoppling;
  }[];
};

type Inbetalning = {
  typ: "inbetalning"; id: string; datum: Date; medlem: string; belopp: Ore;
  slag: "medlemsavgift" | "bruksavgift" | "insats";
};

type Intakt = {
  typ: "intakt"; id: string; datum: Date; beskrivning: string;
  betaldAv?: string;                  // who paid it, free text
  belopp: Ore; moms: Ore;             // belopp including moms
  skattekoppling: Skattekoppling;
};
```

## Calculation rules

- **Splitting:** largest remainder, ties broken by list order. Used for families, usage, moms and
  periods alike.
- **Periods:** a cost is spread evenly over the months of its inclusive period. A month that is only
  partly covered counts by its share of days.
- **Two views of a year:** the guideline and family balance use the spread amounts. The pot's
  balance and the tax page use the full amount on the date paid.
- **Plan:** for each member and month, the latest row with `from` at or before that month applies.
  No row means 0.
- **Expected in the current year:** shown both up to and including the current month and for the
  whole year. "Left to pay" uses the former.
- **Left to pay** runs from the first month in the plan, so credits and unpaid amounts carry across
  years. It is shown per member for monthly amounts and per family for bruksavgift.
- **What counts as paid:** `medlemsavgift` and own outlays count towards the member's monthly
  amount, `bruksavgift` towards the family's bruksavgift. `insats` counts towards neither.
- **Moms check:** warn when a part's moms is not within 1 kr of 0, 6, 12 or 25% of its amount before
  moms. A warning never blocks saving; `delar` not adding up to `total` does.
- **Own outlays:** derived from costs where `betaldAv` is a member. They are never stored as an
  `inbetalning` too.

## Project layout

One pnpm package, with strict TypeScript, Vitest and Vite.

```
src/core/      schemas, calculation; pure, no I/O, runs in Node and browser
src/rapport/   turns core results into one HTML string; no framework
src/kassan/    Svelte page; folder access, import, bill dialog, planning view
src/kvitto/    Svelte page; imports only core
```

Vite builds `kassan` and `kvitto` as two pages of one static site. `fflate` handles zip files and
`pdfjs-dist` shows bills, with its worker served from the same site.

## Build order

Each step is a separate, reviewable change, and is done when its criteria hold and
`pnpm test` and `pnpm typecheck` pass.

1. **Core.** Every invariant has a test. The garbage bill and the family table above are fixtures
   and give exactly the figures shown. Also tested: a period across New Year, a leap year, a plan
   change mid-year, and outlays larger than the expected amount.
2. **Rapport.** A script turns an invented data folder into HTML and a zip. The HTML opens from
   disk with no network requests, and works on a phone. Every total links to the posts behind it.
3. **Kassan.** Create, edit and delete posts; edit members and settings; planning view; import of
   Kvitto files, zip and bare PDF; duplicate warning. An interrupted save never leaves a
   half-written file. Export followed by import gives identical data, bills included. Tried in
   Chrome with a folder, and in Firefox and Safari with a zip.
4. **Bill dialog.** The garbage bill can be entered by clicking amounts in a PDF, and gives exactly
   the fixture's figures. Amount parsing has unit tests. Tried on real bills, which stay outside
   the repo.
5. **Kvitto.** Files it produces import into Kassan without edits. Sharing has a download
   fallback. Needs a manual test on a real iPhone and Android phone, including HEIC photos.

Ask before adding features, dependencies or data fields that are not in this spec.
