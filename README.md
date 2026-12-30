# budgetapp
Dunollie Budget

## Import credit card transactions

On the Log Transaction page, choose a CSV, select the date, description and amount
columns, date format, purchase sign and default category, then preview.
The supplied card-export layout with an account summary above the transaction
table is supported. Transactions default to Uncategorized; choose another
default or review and change individual categories. Invalid rows cannot be imported. Credits, possible
duplicates and descriptions repaired from unquoted commas are unchecked for
review. Refunds can be imported as negative expenses; leave card payments
unchecked. Duplicate matching is approximate, so check the sheet as well.

Selected rows are sent individually to the existing Google Sheets endpoint.
Its cross-origin response does not confirm whether saves succeeded. Check the
sheet before retrying, particularly if an import stops partway through. The
file itself is read locally; only selected transaction fields are sent.

## Google Sheets updates

Replace the existing Apps Script code with `apps-script.js`, set
`SPREADSHEET_ID` to your existing spreadsheet ID, and deploy a new version of
the existing web app. Keep the existing web app URL and access settings. Back up
the sheet and script first. The web app's access settings determine who can read
and edit its transactions; do not make it public unless that is intended.

Use Edit in the transaction log to change an item, category, amount, date, or
type. The app checks that the original row still matches before updating it and
reads the sheet back to verify the result. If confirmation fails, check the
sheet before retrying. Older edits stored in this browser remain local until you
open each transaction and save it again. The script lock coordinates requests
through this web app, not simultaneous manual spreadsheet edits.
