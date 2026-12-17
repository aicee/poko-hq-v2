# Poko HQ v2

A Chrome extension for managing a personal queue of [Helper](https://helper-pocket.vercel.app/) tickets on macOS. Add a ticket from the floating bar, review its draft in context, and give feedback for a revision. The dashboard shows the queue, sentiment, status and history. You decide what gets sent.

**[Download ZIP](https://github.com/aicee/poko-hq-v2/archive/refs/heads/main.zip)** · [Try fictional tickets](#try-fictional-tickets) · [Set up Helper](#set-up-helper) · [Connect an agent](#connect-an-agent)

You need Google Chrome, [Node.js 24 or later](https://nodejs.org/) with npm, and permission to load unpacked extensions. The runtime uses built-in Node modules. You can skip dependency installation unless you plan to run the automated tests.

Extract the ZIP and keep the whole folder in a permanent location. Open Terminal, type `cd ` with a trailing space, drag the extracted folder into Terminal, then press Return. Run all commands below there.

## Try fictional tickets

This demo runs on localhost and uses its own Chrome storage. You can try it without a Helper account, a local agent or the Chrome bridge.

1. Run `npm run fixture` and leave Terminal open.
2. In a separate Chrome test profile, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the **`extension`** folder.
3. Open [the fictional inbox](http://127.0.0.1:4318/mine), choose **Ticket 101**, then **Add to queue → View HQ**.
4. Use **Local review JSON** to select [tests/fictional-review.json](tests/fictional-review.json) from your extracted folder. Return to the ticket and click **Insert draft**. The reply should appear and the sent count should stay at zero.
5. Repeat with **Ticket 202** and [tests/fictional-review-202.json](tests/fictional-review-202.json). Switch tickets to see their different drafts. Try **Reject draft → Save feedback** to queue a revision.

Stop the fixture with Control+C. Removing this demo extension deletes its local test storage. The demo's **Clear queue** preserves its imported reviews and feedback.

## Set up Helper

Check workplace permission for this extension, local storage of ticket identifiers and reviews, and any use of agents or external translation. Use one intended Chrome profile per macOS user. The local database is shared by that user's installations.

1. Run `npm run setup`. For a personalized greeting, use `npm run setup -- --name "Alex"` instead. You can rerun setup to change the name.
2. In Chrome, open `chrome://extensions` and enable **Developer mode**. Choose **Load unpacked** and select **`helper-queue`** inside the extracted folder. Check that its extension ID matches the one printed in Terminal.
3. Pin **Poko HQ v2 — Helper queue**. Refresh an open Helper ticket and click **Add to queue**. Look for **Queued ✓**. Open **View HQ** or click the extension icon to confirm the ID appears once.

Chrome starts the local bridge on demand. You can close Terminal after setup. No server, account key or background review service is required. The extension requests `storage` and `nativeMessaging`, and its content script runs on `https://helper-pocket.vercel.app/`. The bar recognizes `/mine` and `/all` ticket URLs with one valid `id`. A URL alone cannot verify access to the ticket.

### Work with the queue

- Drag the bar by its header. Use **−** and **+** to collapse and expand it. Opening a ticket does not queue it. **Add to queue** records the ID without collecting the conversation.
- In **Overview → Inbox** or **Tickets**, select a ticket ID for details, including the issue, sentiment, draft, confidence, feedback and last local update. **Open →** opens the matching Helper ticket. **See all tickets** lets you search and filter.
- The local statuses are **Queued**, **Processing**, **Ready for review** and **Completed**. The dashboard refreshes while visible. A new ticket stays queued until someone runs a review.
- **Insert** fills the matching, empty customer reply editor on your click. The only replacement allowed is a single plain paragraph containing exactly `insert Draft here Poko-chan` in the verified Helper editor. Existing text, internal notes, ambiguous editors and stale ticket matches are protected. Poko never clicks Send, submits a reply or changes a Helper status. Check the reply yourself before sending.
- **Reject** opens **Feedback for Poko-chan**. **Save feedback** stores your comment against that review and returns the ticket to the queue. **Cancel** leaves the review active. **Request draft** requeues a finding without a reply. **Feedback History** shows the latest 50 comments.
- **Translation is optional.** Clicking the language button beside **Draft** opens Google Translate with the displayed draft or selected part in its URL. The text goes to Google and may appear in your browser history. Only use it with approved content. The original draft and reply editor stay unchanged.

## Connect an agent

Poko HQ provides a local queue and a command-line interface. It does not include a model, a connected ChatGPT account or a sign-in for Helper. An agent needs access to commands on this Mac and separate authorization to read each claimed ticket. Check how your chosen agent handles data before giving it access.

Point the agent to this folder and [AGENTS.md](AGENTS.md). For example, ask it to “Use AGENTS.md here to review only the tickets I queued. Save the drafts locally. Never send replies or change anything in Helper.”

To inspect the queue without claiming work, run `node bridge/poko.mjs list`. For an authorized review, `node bridge/poko.mjs claim` reserves one ticket for 30 minutes. Keep the token private. Pass the returned ID and token as separate arguments to `node bridge/poko.mjs ready ID TOKEN --json` and supply one plain-text report on standard input.

```json
{
  "issue": "The shopper wants to exchange a sweater for another size.",
  "sentiment": "Neutral",
  "finding": "The requested replacement size is missing.",
  "draft": "Thanks for reaching out! Which size would you like to exchange it for?",
  "confidence": "High",
  "reason": "The request identifies the item but leaves the new size unspecified."
}
```

Use `node bridge/poko.mjs show ID` to verify the saved review or `node bridge/poko.mjs release ID TOKEN` to release an unfinished claim. The demo uses its own JSON format and storage.

## Storage, updates and removal

| Item | Location |
| --- | --- |
| Queue, reviews and feedback | `~/Library/Application Support/Poko HQ v2/queue.sqlite` |
| Native launcher | `~/Library/Application Support/Poko HQ v2/chrome-host` |
| Chrome registration | `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.poko.queue.json` |
| Optional name | `bridge/profile.local.json` inside the installation folder |

Treat the database and its backups as sensitive. Keep personal files out of shared archives. Use the GitHub download to share a clean copy.

- **Clear the Helper queue** from HQ with **Clear queue** and confirm. This deletes tickets, claims, findings, ratings and drafts, including previous versions. Saved feedback remains on the Mac.
- **Update in place** by replacing the project files at the same path, rerunning `npm run setup`, clicking **Reload** on the extension and refreshing Helper and HQ tabs. Repeat setup if the path to Node changes.
- **Move or uninstall** by running `npm run remove-bridge` from the original folder first, then remove the extension in Chrome. Your database stays on this Mac. For a move, repeat setup from the new location and load the new `helper-queue` folder.

### Troubleshooting

If the queue is unavailable, check `node --version`, rerun setup and compare the printed path and ID with the extension in Chrome. A conflicting registration must be removed from the previous installation. If workplace policy blocks Developer mode or native messaging, contact your administrator.

If **Insert** cannot verify the editor, check that a customer reply is open on the matching ticket. Helper's Tiptap editor can lack a ticket ID, so the extension checks the URL, local review, reply controls and editor identity again before insertion. A reused editor or changed Helper markup may prevent insertion. Preserve existing work and select the draft to copy it manually if needed.

## Developer tests

```sh
npm ci
npx playwright install chromium
npm test
```

The suite uses disposable profiles and databases, fictional tickets, an offline Helper replica and a simulated Google Translate destination. It covers bridge installation and removal, queue and agent workflows, ticket switching, composer safety, feedback and dashboard behavior. It writes evidence under `test-output/`. To use an existing Chromium binary, set `CHROMIUM_PATH`. For just the Helper fixture, run `npm run test:helper`.

For an optional test against a real Tiptap document and its update event, install the editor packages in a temporary directory. Only the install step needs network access.

```sh
fixture_dir="$(mktemp -d -t poko-tiptap-fixture)"
npm install --prefix "$fixture_dir" --ignore-scripts --no-audit --no-fund --no-save --no-package-lock @tiptap/core@3.35.2 @tiptap/pm@3.35.2 @tiptap/starter-kit@3.35.2 esbuild@0.25.12
POKO_TIPTAP_MODULES="$fixture_dir/node_modules" npm run test:helper
```

Icon attribution is included in [the Lucide notice](helper-queue/lucide-license.txt).
