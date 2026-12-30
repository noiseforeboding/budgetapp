# budgetapp
Dunollie Budget

## Import credit card transactions

On the Log Transaction page, choose a CSV, select the date, description and amount
columns, date format, purchase sign and default category, then preview.
The supplied card-export layout with an account summary above the transaction
table is supported. Transactions default to Uncategorized; choose another
default or review and change individual categories. Invalid rows cannot be
imported. Credits and descriptions repaired from unquoted commas are unchecked for review. Refunds
can be imported as negative expenses; leave card payments unchecked.
Select all includes credits and repaired rows; duplicates remain unselectable.
Transactions with the same calendar date, note (ignoring case and surrounding
whitespace), and amount are skipped even if their categories differ. The sheet
API does not expose a time of day. Distinct purchases sharing those three fields
will also be skipped; changing a note can prevent a match.

Selected rows are sent individually to the existing Google Sheets endpoint.
Duplicate checks are repeated on the server under a lock, so the latest
`apps-script.js` must be deployed before importing. The app reads the sheet
back after sending and reports any transactions it cannot find. Cross-origin
responses cannot confirm individual saves; if a save cannot be verified or an
import stops partway through, check the sheet before retrying. The file itself
is read locally; only selected transaction fields are sent.

## Google Sheets updates

Replace the existing Apps Script code with `apps-script.js`, set
`SPREADSHEET_ID` to your existing spreadsheet ID, and deploy a new version of
the existing web app (Deploy > Manage deployments > Edit > New version >
Deploy). Keep the existing web app URL and access settings. Back up
the sheet and script first. The web app's access settings determine who can read
and edit its transactions; do not make it public unless that is intended.

Use Edit in the transaction log to change an item, category, amount, date, or
type. The app checks that the original row still matches before updating it and
reads the sheet back to verify the result. If confirmation fails, check the
sheet before retrying. Older edits stored in this browser remain local until you
open each transaction and save it again. The script lock coordinates requests
through this web app, not simultaneous manual spreadsheet edits.
