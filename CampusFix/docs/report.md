# CampusFix implementation report

## Problem and scope

A student who finds a broken projector needs to know whether someone has already reported it. Facility staff need to know where it is and what work has already been attempted. CampusFix puts the location, issue, current status and chronological record on one public request page. The sample rooms and accounts illustrate the workflow and are not university records.

This version runs on one computer. It covers browsing, reporting, cancellation, staff updates and history. University single sign-on, attachments, notifications and hosting remain outside the project.

## How a report reaches SQLite

1. The browser loads `public/index.html`. The session endpoint supplies the current user and shared validation options from `server/rules.js`.
2. `main.js` handles navigation, forms, keyboard controls and filter changes. `api.js` makes same-origin requests. `state.js` holds filters, sort order, results and the user. `render.js` updates the visible section and inserts user text with `textContent`.
3. Express verifies the session and validates each submitted value. The server assigns the owner and initial status. A transaction inserts the report and its opening event together.
4. On a staff update, an immediate SQLite transaction reads the current status before deciding which move is allowed. A second attempt to apply the same move will encounter the new state. If writing history fails, SQLite rolls back the request update.
5. The details response includes the ordered events joined to the names of the people who made them. The page renders the response and offers the next permitted action.

### Storage

| Table | Relationships and purpose |
| --- | --- |
| users | Unique case-insensitive email, name, bcrypt hash and role. |
| requests | The reporter references users. The row contains the six form fields, current status and UTC timestamps. |
| status_history | Each row references a request and an actor, with the previous and new status, note and UTC timestamp. Cancelling an open request deletes it and its initial event together. |

### HTTP contract

All responses with bodies use JSON. The session cookie is HTTP-only, SameSite=Lax, and expires after eight hours. Login regenerates its identifier and logout destroys the session. A process restart requires a new login.

| Method and path | Behavior | Response codes |
| --- | --- | --- |
| GET /api/session | Current user or null and input options | 200 |
| POST /api/auth/login | Email and password | 200, 400, 401 |
| POST /api/auth/logout | Destroy session | 204 |
| GET /api/requests | Optional q, building, category, status, mine=true | 200, 400, 401 for anonymous mine |
| GET /api/requests/:id | Public details and history | 200, 404 |
| POST /api/requests | Create an open report | 201, 400, 401 |
| PATCH /api/requests/:id/status | Staff submit status and note | 200, 400, 401, 403, 404, 409 |
| DELETE /api/requests/:id | Cancel own open report | 204, 401, 403, 404, 409 |

Example creation body

```json
{
  "title": "Desk near window",
  "building": "Building A",
  "room": "204",
  "category": "Furniture",
  "priority": "Medium",
  "description": "The front leg is loose."
}
```

Title length is 5–90 characters and description length is 10–1500 after trimming. A room starts with a letter or digit and can include spaces and hyphens, up to 20 characters. Building, category and priority must be listed values. The staff note is optional when work begins. Resolution requires 10–1000 trimmed characters.

### Security decisions

Parameterized SQL keeps values separate from queries. The search uses a literal substring comparison, including for percent and underscore. Text nodes display submitted markup literally. The server checks role and ownership on every write and never accepts a caller-specified owner. The browser blocks cross-origin scripts through a content security policy. The app rejects cross-site changes identified by Fetch Metadata. Environment files, databases and installed dependencies are excluded from Git.

This setup assumes trusted local access. Before deploying, remove demo logins, introduce managed accounts, rate limiting and a production session store, configure HTTPS and secure cookies, and define privacy and retention policies.

## Verification evidence

The clean checkout used Node.js 24.22.3, npm 11.19.1 and Chromium 156.0.8078.79 on Linux. Run the commands in the [README](../README.md) to repeat the checks.

| Check | Observed result |
| --- | --- |
| npm ci and npm run seed | Two accounts and 18 requests. Another seed left the database intact. |
| npm test | 10 tests passed. The suite inspects stored rows and history as well as HTTP responses. |
| Validation and access | Six bad fields returned 400 without a write. Anonymous writes returned 401. A student status change and cancellation by another user returned 403. |
| Status and atomicity | Skipping directly to Resolved returned 409 and left the row and one history record intact. A forced actor foreign-key failure also rolled back the update. |
| Security | The suite checks bcrypt verification, session rotation, cookie attributes, logout, forged ownership and literal SQL search strings. The browser test displays an image tag as text without creating an image element. |
| npm run test:browser | Both 1280 and 390 pixel runs passed. Each exercised keyboard navigation, filtering, validation, submission, cancellation, staff updates and reload. |
| axe-core | No violations detected on Requests, Login, Report a Problem or staff Details at either width. |
| Lighthouse 13.9.0 | Requests scored 100/100 in the accessibility category with mobile and desktop presets. |
| npm audit | No known vulnerabilities reported at the time of the check. Jest dependency overrides select patched glob and minimatch versions. |

For a separate process restart check, a student submitted the example above on a fresh database. The stored row was request 19, **Desk near window**, **Open**, with one history event by user 1. After stopping and restarting Node on the same database, both SQL queries returned the same values. The JSON returned at creation and the later GET response were byte-for-byte identical. To inspect a run, use the actual ID from its details screen in these queries.

```sql
SELECT id, title, status FROM requests WHERE id = 19;
SELECT new_status, changed_by FROM status_history WHERE request_id = 19 ORDER BY id;
```

For the Lighthouse check, start CampusFix and use the Lighthouse panel on the Requests page. Select Accessibility and run once for mobile and once for desktop. Automated scans cannot establish full accessibility. The browser tests ran in Chromium. The Firefox browser download returned HTTP 403 in the test environment. Branded Chrome, Edge, Firefox and assistive technology testing remain unverified.

## Two debugging cases

### The illustration covered the text

At 960 pixels, sizing the campus illustration by banner height let the artwork extend under the subtitle. At phone widths it reached the button. The revised desktop layout sizes the artwork relative to the banner width. On phones it reserves a separate strip below the button. Compare the 960-pixel captures below.

![Before the change, the building roof overlaps the end of the subtitle](before.png)

![After the change, the text wraps in a space clear of the illustration](after.png)

### The keyboard assertion alone did not identify the cause

The first keyboard check expected the report link after Tab, Enter, Tab. It got an undefined link target. That could mean a missing link, a navigation problem or unexpected focus. Logging the active element after each Tab showed the first Tab already reached the report link. Enter then navigated to login. The initial render had focused the main region before the user touched the keyboard, skipping the skip link and navigation. The initial root page now leaves focus at the document start. The skip link moves focus to main and the next Tab reaches Report a problem. The same assertion passed at both widths.
