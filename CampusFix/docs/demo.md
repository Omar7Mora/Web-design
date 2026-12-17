# Five-minute CampusFix demonstration

Start with a seeded database. Keep the Requests page and a terminal in the CampusFix directory available.

## 0:00–1:00 · Find a report

Search for **faucet**. Filter to **Building B** and **In Progress**. Open the matching card and read the staff note. Go back, clear the filters and show the results count. Explain how checking the board first can prevent a duplicate report.

## 1:00–2:00 · Submit as a student

Choose **Report a problem**, fill the student demo account and log in. Submit an empty form to show the field errors. Then use these sample values.

| Field | Value |
| --- | --- |
| Title | Wobbly desk beside the window |
| Building and room | Building A, 204 |
| Category and priority | Furniture, Medium |
| Description | The front leg of the desk by the window is loose. |

Submit, note the request number and point out the Open entry with a timestamp. Show the cancellation option and keep the request for the next part. Find it under **My requests**.

## 2:00–3:30 · Record the repair

Log out and sign in as **Facility staff**. Search for **Wobbly desk** and open the same request. Advance to In Progress with the note “Inspecting the front leg.” Try resolving it with “Fixed” to demonstrate validation. Replace that with “Tightened the front leg and tested the desk for stability.” Save and review all three history entries.

## 3:30–5:00 · Verify the result

Refresh the details page. Stop and restart the server, then reload the same URL. The repair history persists and the login session ends. In the terminal, run `npm test -- --verbose`. Show how the skipped status test checks the stored row, and how a failed history insert rolls back the update.

## Discussion questions

- **Why verify permissions on the server?** A caller can send a PATCH directly even when the page hides its button. The server reads the authenticated role before allowing the action.
- **Why use a transaction?** A repair status without its history entry would give two different accounts of the same repair. A transaction saves both changes together.
- **How does the list avoid stale search responses?** Changing a filter cancels the pending fetch. The next request uses the latest filter state.
- **What does the automated accessibility score leave out?** Real screen-reader experience, clarity of language and usability with different devices still require manual evaluation.
