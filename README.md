# Real Estate CRM & Lead Management Lab

**[Try the interactive demo](https://allergien.github.io/CRM/)** · [Scoring model](lead-scoring/scoring-model.json) · [MIT license](LICENSE)

How should a real estate team handle five enquiries when only two advisers have room for more work? Lead Router scores each enquiry, selects a follow-up queue and recommends an available adviser. Every decision lists the signals behind its score.

The [interactive demo](docs/index.html) works in English and Turkish, with fictional advisers and sample enquiries. Open `docs/index.html` directly from a local copy with `lead-router.js` beside it. You can change the signals, take advisers offline and download the resulting decision as JSON. The demo runs in the browser without sending lead data to a server.

## Try three cases

| Example | Signals | Points | Queue |
| --- | --- | ---: | --- |
| First contact | Property details, email opened | 25 | Nurture |
| Price enquiry | Property details, price request, WhatsApp reply | 45 | Follow-up |
| Appointment | Meeting request, property details, confirmed budget, purchase in under 90 days | 70 | Priority |

For the appointment example, Ece has four open enquiries out of ten slots. Deniz has six out of eight. The router suggests Ece at 40% load. Uncheck Ece to switch to Deniz. Uncheck both and the lead stays unassigned because Arda is already at capacity.

## Use the routing module

No package installation is required. From the repository root, run `node` and paste the example below.

```js
const { route, routeBatch } = require("./docs/lead-router.js");
const team = [
  { id: "A", open: 3, capacity: 4, available: true },
  { id: "B", open: 4, capacity: 8, available: true }
];
const signals = [
  "requested_property_details",
  "requested_price_or_payment_plan",
  "requested_appointment"
];
const decision = route(signals, team);
console.log(decision.points, decision.queue, decision.owner);
// 60 priority B
console.log(decision.reasons);

// The first adviser has a single free slot. The higher score gets it.
const batch = routeBatch([["opened_email"], signals], [team[0]]);
console.log(batch.map(item => item.owner));
// [null, "A"]
```

- **Scoring.** Each distinct signal counts once. Unknown signal names raise an error. The default ranges are cold 0–29, warm 30–59 and hot 60–110. Scores are points. Calibrate the weights against your own outcomes before relying on them.
- **Assignment.** Available advisers with spare capacity are ranked by open enquiries divided by capacity. Input order breaks ties. A null owner means the enquiry needs manual follow-up.
- **Batch processing.** Higher scores get first choice. The router reserves slots within the batch and returns decisions in the original order. It leaves the input roster unchanged.
- **Integration.** These are recommendations. A shared CRM should reserve capacity transactionally, handle retries and persist assignments itself. The module never contacts a customer.

### Customize and test

Pass a copy of [the scoring model](lead-scoring/scoring-model.json) to `compile(model)` to create a separate router. If you change the repository defaults, update the offline snapshot in [lead-router.js](docs/lead-router.js) as well. The tests compare both copies and check all 256 signal combinations, duplicate events, thresholds, assignment ties and overflow.

```sh
node --test docs/lead-router.test.js
```

Use Node.js 22 or later. Contributions are welcome. Please include a small reproducible example, the expected routing decision and a regression test. Use fictional data and remove customer identifiers.

## Python CRM prototype

The original [Flask app](app.py) is a separate local example that stores lead names, phone numbers, sources, follow-up dates and notes in SQLite. The routing demo runs independently. It never reads or changes this database.

```sh
python -m venv .venv
# Activate the environment with source .venv/bin/activate on macOS or Linux
# or .venv\Scripts\Activate.ps1 in Windows PowerShell.
python -m pip install -r requirements.txt
python -m flask --app app run --host 127.0.0.1
```

Open <http://127.0.0.1:5000/>. Use fictional records only. This prototype has no sign-in or access controls. Keep it local.

## More resources

- [Real estate pipeline](crm-pipeline/) for tracking sales stages
- [Lead nurturing](lead-nurturing/) for follow-up examples
- [Lead scoring](lead-scoring/) for the underlying weights and ranges

Created by [Koray Yalçın](https://www.korayyalcin.org) · Real estate CRM, lead management and marketing automation.

Distributed under the [MIT License](LICENSE).
