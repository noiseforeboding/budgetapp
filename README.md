# budgetapp
Dunollie Budget

## Import credit card transactions

On the Log Transaction page, choose a CSV, select the date, description and amount
columns, date format, purchase sign and default budget category, then preview.
The supplied card-export layout with an account summary above the transaction
table is supported. Categories matching budget names are preselected; review or
change each category. Invalid rows cannot be imported. Credits, possible
duplicates and descriptions repaired from unquoted commas are unchecked for
review. Refunds can be imported as negative expenses; leave card payments
unchecked. Duplicate matching is approximate, so check the sheet as well.

Selected rows are sent individually to the existing Google Sheets endpoint.
Its cross-origin response does not confirm whether saves succeeded. Check the
sheet before retrying, particularly if an import stops partway through. The
file itself is read locally; only selected transaction fields are sent.
