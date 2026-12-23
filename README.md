# Poko HQ v2

A Chrome extension for managing a personal queue of [Helper](https://helper-pocket.vercel.app/) tickets on macOS. Add a ticket from the floating bar, review its draft in context, and give feedback for future tickets. The dashboard shows the queue, sentiment, status and history. You decide what gets sent.

**[Download ZIP](https://github.com/aicee/poko-hq-v2/archive/refs/heads/main.zip)** · [Try fictional tickets](#try-fictional-tickets) · [Set up Helper](#set-up-helper) · [Connect an agent](#connect-an-agent)

You need Google Chrome, [Node.js 24 or later](https://nodejs.org/) with npm, and permission to load unpacked extensions. The runtime uses built-in Node modules. You can skip dependency installation unless you plan to run the automated tests.

Extract the ZIP and keep the whole folder in a permanent location. Open Terminal, type `cd ` with a trailing space, drag the extracted folder into Terminal, then press Return. Run all commands below there.

## Try fictional tickets

This demo runs on localhost and uses its own Chrome storage. You can try it without a Helper account, a local agent or the Chrome bridge.

1. Run `npm run fixture` and leave Terminal open.
2. In a separate Chrome test profile, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the **`extension`** folder.
3. Open [the fictional inbox](http://127.0.0.1:4318/mine), choose **Ticket 101**, then **Add to queue → View HQ**.
4. Use **Local review JSON** to select [tests/fictional-review.json](tests/fictional-review.json) from your extracted folder. Return to the ticket and click **Insert draft**. The reply should appear and the sent count should stay at zero.
5. Repeat with **Ticket 202** and [tests/fictional-review-202.json](tests/fictional-review-202.json). Switch tickets to see their different drafts. Try **Reject draft → Save feedback** to mark the ticket Rejected. The demo keeps its comments separate from Playbook learning.

Stop the fixture with Control+C. Removing this demo extension deletes its local test storage. The demo preserves imported reviews and feedback when you delete one ticket or clear the queue.

## Set up Helper

Check workplace permission for this extension, local storage of ticket identifiers and reviews, and any use of agents or external translation. Use one intended Chrome profile per macOS user. The local database is shared by that user's installations.

1. Run `npm run setup`. For a personalized greeting, use `npm run setup -- --name "Alex"` instead. You can rerun setup to change the name.
2. In Chrome, open `chrome://extensions` and enable **Developer mode**. Choose **Load unpacked** and select **`helper-queue`** inside the extracted folder. Check that its extension ID matches the one printed in Terminal.
3. Pin **Poko HQ v2 — Helper queue**. Refresh an open Helper ticket and click **Add to queue**. Look for **Queued ✓**. Open **View HQ** or click the extension icon to confirm the ID appears once.

Chrome starts the local bridge on demand. You can close Terminal after setup. No server, account key or background review service is required. The extension requests `storage` and `nativeMessaging`, and its content script runs on `https://helper-pocket.vercel.app/`. The bar appears on `/mine`, `/all`, `/assigned` and `/unassigned` when a ticket is open with one valid `id` in the URL. It stays hidden on the list until you select a ticket. A URL alone cannot verify access to the ticket.

### Work with the queue

- Drag the bar by its header. Use **−** and **+** to collapse and expand it. Opening a ticket does not queue it. **Add to queue** records the ID without collecting the conversation.
- In **Overview → Inbox** or **Tickets**, select a ticket ID for details, including the issue, sentiment, draft, confidence, feedback and last local update. **Open →** opens the matching Helper ticket. **See all tickets** lets you search and filter.
- On the floating Poko-chan bar or in Ticket details, **Mark as Complete** moves a **Queued** or **Ready for review** ticket to **Completed** in HQ, even without a draft. The review and feedback stay saved. The Helper ticket and reply editor stay unchanged.
- Choose **Delete** beside a feedback comment and confirm to remove just that comment from Ticket details, Feedback History and pending assessment. The draft stays rejected and existing playbook rules stay in place. Both actions are disabled during **Processing**.
- **Insert** fills the matching, empty customer reply editor on your click. The only replacement allowed is a single plain paragraph containing exactly `insert Draft here Poko-chan` in the verified Helper editor. Existing text, internal notes, ambiguous editors and stale ticket matches are protected. Poko never clicks Send, submits a reply or changes a Helper status. Check the reply yourself before sending.
- **Reject** opens **Feedback for Poko-chan** even when there is no draft. **Save feedback** requires a comment, preserves it as written and marks the ticket **Rejected**. It stays out of the queue. **Cancel** leaves the review active.
- **Feedback History** lists the latest 50 comments with their ticket IDs, outcomes and creation dates. Click **Learned** to see the lesson saved at that time. Select a truncated comment to expand it, or choose **Open Ticket** to view Ticket details in HQ. **Not in HQ** means the local ticket was removed and the comment is still available.
- When there is no draft, **Insert** stays disabled. The reviewer uses the report’s `reason` to explain what they checked and why they left out a reply. Older reviews show the saved reason when available. The private finding stays in the local bridge.
- **Translation is optional.** Clicking the language button beside **Draft** opens Google Translate with the displayed draft or selected part in its URL. The text goes to Google and may appear in your browser history. Only use it with approved content. The original draft and reply editor stay unchanged.

## Drafting playbook

Open **View HQ → Settings** to see the active file path, protected drafting guidance and approved rules. Poko uses the same Playbook for every review. [AGENTS.md](AGENTS.md) defines the queue workflow and Helper permissions. The Playbook explains when to consult Copilot and how to draft a reply. The extension never contacts Copilot automatically.

### Transfer your approved guidance to another Mac

1. Copy **`PLAYBOOK.md`** from beside `AGENTS.md` in the original project folder. Use a trusted transfer method. Keep a separate backup before updating or deleting that folder.
2. Place the file beside `AGENTS.md` in the updated Poko HQ project on the other Mac. If a Playbook already exists, back up both files and reconcile the approved rules before replacing anything.
3. Follow [Set up Helper](#set-up-helper) and check **View HQ → Settings**. The next review uses the copied rules. Later edits stay on the Mac where you make them.

Only active guidance travels with the file. Tickets, drafts, pending feedback, suggestions, prior removals and learning history stay in the original Mac’s database. Use the same project folder for Chrome and the CLI on each Mac.

On first opening Settings or starting a queue run, Poko copies the previous `~/Library/Application Support/Poko HQ v2/PLAYBOOK.md` into the project and leaves the original as a backup. If the copies differ, Poko pauses. Compare both files, preserve any rules you need in the project copy, then rename the old file to `PLAYBOOK.md.backup` in Application Support. A fresh installation without either file starts from the [drafting template](bridge/playbook-template.md).

### Learning from rejected reviews

Every explicit queue run starts by assessing pending feedback together, even with zero tickets to draft. New comments received during a run wait until next time. Poko uses your comments and any available issue summaries and rejected drafts locally, without reopening those tickets. Deleting or clearing a ticket leaves the comment available on its own.

Poko can add a clear lesson from a single comment, combine related comments or refine an existing rule without changing its intent. One comment contributes to at most one plain-text lesson. Ambiguity, conflicting guidance or a previously removed preference sends the entire lesson to **Settings → Suggested from feedback**. Choose whether to add, replace, keep or dismiss as applicable. Queued tickets proceed with the latest saved rules, including any clear lessons just learned. Each run reports feedback outcomes and ticket progress separately.

The **Outcome** column and Ticket details distinguish Pending, Learned, Already covered, Skipped and Needs approval. Existing unresolved rejections migrate once. Older comments without reliable outcomes show **Not recorded**. The original feedback stays separate from the learned wording.

### Editing the Playbook

Choose **Edit rules** in Settings. Put `---` on its own line between rules. Use as many lines or paragraphs as you need within a rule. For example, this saves two rules.

```markdown
Use a short greeting.

Keep the opening paragraph brief.

---

Include a clear next step.
```

Start an optional section with `### ` followed by its title. A heading starts a new section and does not count as a rule. Select **Approve & save** to apply changes. Keep raw ticket text, identifying details and secrets out of the file. The editor accepts up to 12,000 characters.

Direct edits below `## Approved rules` use the same format. Leave the protected guidance above it intact. On upgrade, Poko separates existing Markdown rules with dividers. Remove a divider to combine paragraphs that were previously saved as separate rules.

Clearing the queue preserves the Playbook. A missing, invalid or inaccessible Playbook pauses processing. Poko reports the blocker and leaves pending work available for retry.

If another editor changes the file, check the latest wording before retrying. If Settings reports an interrupted save, compare `PLAYBOOK.md.recovery` with `PLAYBOOK.md` in the same folder. Restore or merge your changes into `PLAYBOOK.md`, then move the recovery file aside.

## Connect an agent

Poko HQ provides a local queue and a command-line interface. It does not include a model, a connected ChatGPT account or a sign-in for Helper. An agent needs access to commands on this Mac and separate authorization to read each claimed ticket and ask the built-in Copilot sidebar for help. Check how your chosen agent handles data before giving it access.

Point the agent to this folder and [AGENTS.md](AGENTS.md). For example, ask it to “Use AGENTS.md here to review only the tickets I queued. Save the drafts locally. Never send replies or change anything in Helper.”

To inspect the queue without claiming work, run `node bridge/poko.mjs list`. For an authorized run, follow [AGENTS.md](AGENTS.md). Run `node bridge/poko.mjs begin`, then `node bridge/poko.mjs learn --json` if feedback is pending. Using the returned cutoff, `node bridge/poko.mjs claim THROUGH` reserves one ticket for 30 minutes. Keep the token private. Pass the returned ID and token as separate arguments to `node bridge/poko.mjs ready ID TOKEN --json` and supply one plain-text report on standard input.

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
| Approved guidance and lessons | `PLAYBOOK.md` beside `AGENTS.md` |
| Queue, reviews, feedback, learning history and pending suggestions | `~/Library/Application Support/Poko HQ v2/queue.sqlite` |
| Native launcher | `~/Library/Application Support/Poko HQ v2/chrome-host` |
| Chrome registration | `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/org.poko.queue.json` |
| Optional name | `bridge/profile.local.json` inside the installation folder |

Treat the Playbook, database and backups as sensitive. Check staged files and ZIP archives for `PLAYBOOK.md` and its recovery copies before sharing. A committed Playbook also appears in GitHub downloads.

- **Delete one ticket** by clicking its ID in Overview or Tickets, then **Delete ticket → Delete from HQ**. This removes its local drafts, review details and any active claim. Saved feedback remains. The ticket in Helper stays unchanged and can be queued again.
- **Clear the Helper queue** from HQ with **Clear queue** and confirm. This deletes tickets, claims, findings, ratings and drafts, including previous versions. Saved feedback remains on the Mac.
- **Update in place** by keeping `PLAYBOOK.md` and replacing the application files at the same path, rerunning `npm run setup`, clicking **Reload** on the extension and refreshing Helper and HQ tabs. Repeat setup if the path to Node changes.
- **Move or uninstall** by running `npm run remove-bridge` from the original folder first, then remove the extension in Chrome. Your database stays on this Mac. For a move, bring `PLAYBOOK.md` with you, repeat setup from the new location and load the new `helper-queue` folder.

### Troubleshooting

If the queue is unavailable, check `node --version`, rerun setup and compare the printed path and ID with the extension in Chrome. If you already moved or renamed the project, run `npm run remove-bridge` in the new folder before setup. It can remove a verified Poko registration when the old bridge is missing. If the previous installation still exists, run removal there. If workplace policy blocks Developer mode or native messaging, contact your administrator.

If **Insert** cannot verify the editor, check that a customer reply is open on the matching ticket. Helper's Tiptap editor can lack a ticket ID, so the extension checks the URL, local review, reply controls and editor identity again before insertion. A reused editor or changed Helper markup may prevent insertion. Preserve existing work and select the draft to copy it manually if needed.

## Developer tests

```sh
npm ci
npx playwright install chromium
npm test
```

The suite uses disposable profiles and databases, fictional tickets, an offline Helper replica and a simulated Google Translate destination. It covers bridge installation and removal, queue and agent workflows, Settings, batch learning, migration and Playbook access, ticket switching, composer safety, feedback and dashboard behavior. It writes evidence under `test-output/`. To use an existing Chromium binary, set `CHROMIUM_PATH`. For just the Helper fixture, run `npm run test:helper`.

For an optional test against a real Tiptap document and its update event, install the editor packages in a temporary directory. Only the install step needs network access.

```sh
fixture_dir="$(mktemp -d -t poko-tiptap-fixture)"
npm install --prefix "$fixture_dir" --ignore-scripts --no-audit --no-fund --no-save --no-package-lock @tiptap/core@3.35.2 @tiptap/pm@3.35.2 @tiptap/starter-kit@3.35.2 esbuild@0.25.12
POKO_TIPTAP_MODULES="$fixture_dir/node_modules" npm run test:helper
```

Icon attribution is included in [the Lucide notice](helper-queue/lucide-license.txt).
