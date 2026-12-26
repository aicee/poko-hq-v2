<p align="center">
  <img src="docs/office.png" width="320" height="112" alt="Poko and the dog in their sunlit pixel art office">
</p>

<h1 align="center">Poko HQ v2</h1>

<p align="center">
  A personal support queue for Chrome on macOS.<br>
  Collect tickets, review drafts in context and decide what to send.
</p>

<p align="center">
  <a href="https://github.com/aicee/poko-hq-v2/archive/refs/heads/main.zip"><strong>Download ZIP</strong></a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#work-with-the-queue">Queue guide</a> ·
  <a href="#connect-an-agent">Connect an agent</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

## Get started

| Choose a path | Chrome extension folder | Run in Terminal |
| --- | --- | --- |
| [Try fictional tickets](#try-fictional-tickets) in a test profile | `extension` | `npm run fixture` |
| [Set up your own queue](#set-up-helper) for live tickets | `helper-queue` | `npm run setup` |

You'll need **Google Chrome**, **[Node.js 24 or later](https://nodejs.org/)** with npm and permission to load unpacked extensions. Only the automated tests need a dependency install.

1. Extract the ZIP and keep the whole folder in a permanent location.
2. Open Terminal, type `cd ` with a trailing space, drag the folder into Terminal and press Return.
3. Follow one of the paths below. Run all commands from that folder.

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
3. Pin **Poko HQ v2 — Helper queue**. Refresh an open Helper ticket and click **Add to queue**. Look for **Queued ✓**. Choose **View HQ** on the bar or **Open HQ** in the extension menu to confirm the ticket appears once.

Chrome starts the local bridge on demand. You can close Terminal after setup. No server, account key or background review service is required. The extension requests `storage` and `nativeMessaging`, and its content script runs on Helper. The bar appears on `/mine`, `/all`, `/assigned` and `/unassigned` when a ticket is open with one valid `id` in the URL. It stays hidden on the list until you select a ticket. A URL alone cannot verify access to the ticket.

## Work with the queue

> [!IMPORTANT]
> Poko never sends a reply or changes a ticket’s status in Helper. Check the draft in the reply editor before you send it.

### Add and find tickets

Drag the bar by its header. Use **−** and **+** to collapse and expand it. Opening a ticket does not queue it. **Add to queue** saves the ticket ID and subject from the Helper conversation header locally. It falls back to the tab title if the header is unavailable. Reopen older queued tickets in Helper to fill in missing titles.

In **Overview → Inbox** or **Tickets**, select a ticket title for details, including the issue, sentiment, draft, confidence, feedback and last local update. **Open in Helper ↗** (**Open →** on Desktop) opens the matching Helper ticket. **See all tickets** lets you search and filter.

In **Settings → Appearance**, choose **Desktop** (the default) or **Daybook**. Daybook puts navigation across the top and adds status filters to Overview. It remembers when you collapse the office. In Tickets, you can search by title, ID, issue or sentiment. Your appearance choice is saved in this Chrome profile and applies to HQ, the toolbar popup and Poko’s controls in Helper.

### Review a draft

**Insert** fills the matching, empty customer reply editor on your click. The only replacement allowed is a single plain paragraph containing exactly `insert Draft here Poko-chan` in the verified Helper editor. Existing text, internal notes, ambiguous editors and stale ticket matches are protected.

When there is no draft, **Insert** stays disabled. The reviewer uses the report’s `reason` to explain what they checked and why they left out a reply. Older reviews show the saved reason when available. The private finding stays in the local bridge.

> **Optional translation**
> Clicking the language button beside **Draft** opens Google Translate with the displayed draft or selected part in its URL. The text goes to Google and may appear in your browser history. Only use it with approved content. The original draft and reply editor stay unchanged.

### Complete a review or leave feedback

The floating Poko-chan bar shows **Mark as Complete** only for **Ready for review** tickets, even without a draft. In HQ, Ticket details also lets you complete **Queued** tickets. The review and feedback stay saved. The Helper ticket and reply editor stay unchanged.

**Reject** opens **Feedback for Poko-chan** even when there is no draft. **Save feedback** requires a comment, preserves it as written and marks the ticket **Rejected**. It stays out of the queue. **Cancel** leaves the review active.

**Feedback History** lists the latest 50 comments with their ticket IDs, outcomes and creation dates. Click **Learned** to see the lesson saved at that time. Select a truncated comment to expand it, or choose **Open Ticket** to view Ticket details in HQ. **Not in HQ** means the local ticket was removed and the comment is still available.

Choose **Delete** beside a feedback comment and confirm to remove just that comment from Ticket details and Feedback History. The draft stays rejected and existing playbook rules stay in place. Completion and comment deletion are disabled during **Processing**.

## Connect an agent

Poko HQ provides a local queue and a command-line interface. It does not include a model, a connected ChatGPT account or a sign-in for Helper. An agent needs access to commands on this Mac and separate authorization to read each claimed ticket and ask the built-in Copilot sidebar for help. Check how your chosen agent handles data before giving it access.

Point the agent to this folder and [AGENTS.md](AGENTS.md). For example, ask it to “Use AGENTS.md here to review only the tickets I queued. Save the drafts locally. Never send replies or change anything in Helper.”

<details>
<summary><strong>CLI commands and a sample review</strong></summary>

To inspect the queue without claiming work, run `node bridge/poko.mjs list`. For an authorized run, follow [AGENTS.md](AGENTS.md). Run `node bridge/poko.mjs begin` to check the Playbook and count queued tickets. `node bridge/poko.mjs claim` reserves one ticket for 30 minutes. Keep the token private. Pass the returned ID and token as separate arguments to `node bridge/poko.mjs ready ID TOKEN --json` and supply one plain-text report on standard input.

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

</details>

## Optional Process Queue button

On a Mac with Poko HQ and a tunnel already installed, run `npm run setup:queue` from the project folder. For an older installation, copy just [setup-queue.mjs](bridge/setup-queue.mjs) to Downloads and run `node ~/Downloads/setup-queue.mjs`. The assistant checks the local subscription, offers to start an existing Poko login service, and waits for your Dot to subscribe. Choose **y** at the first prompt to enter a tunnel ID and replace the runtime API key. Enter the key only at the hidden macOS Keychain password prompt. This enables the Poko login service and restarts it with the new settings. Press Return to keep the existing credentials. Setup never sends a queue event. If the tunnel is already running, readiness can still be unknown when the client has no saved health URL.

For simultaneous use, give each Mac a distinct private tunnel and plugin. When moving a tunnel, unsubscribe the previous Dot and stop the old client first. After the first acknowledgment, explicitly configure the Dot to follow this Mac’s AGENTS.md on future events. Verify it can access the correct Mac and Helper before enabling reviews.

**Process Queue** is available when at least one ticket is queued.

The toolbar menu opens without creating a tab. **Open HQ** reuses an HQ tab in this window. **Process Queue** sends a signed `queue.ready` event with an empty data object to one subscribed Dot. Delivery confirms receipt only. The event server exposes no ticket tools. The Dot needs separate access to this Mac and Helper to process tickets.

<details>
<summary><strong>Set up the tunnel and subscribe your Dot</strong></summary>

1. Create a dedicated [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) restricted to your own account. Run the tunnel client from the project folder with the stdio command `node bridge/events.mjs` and the [initialization option](https://github.com/openai/tunnel-client/blob/v0.0.23/docs/protocol.md) `--mcp.stdio-send-initialized-notification`. This lets the tunnel finish the handshake before forwarding subscription requests. Keep the runtime key out of the repository.
2. In [ChatGPT Plugins](https://chatgpt.com/plugins), add a custom MCP server using that private tunnel, with no additional OAuth. Never expose this single-user server publicly or share the tunnel. Check that the plugin discovers [MCP Events](https://developers.openai.com/plugins/build/mcp-events) and lists `queue.ready`.
3. Ask the Dot to subscribe and only acknowledge the first event. Click **Process Queue** and check for the acknowledgment before configuring a review workflow. Keep the tunnel running for subscription renewals. Only HTTPS callbacks on OpenAI and ChatGPT domains are accepted.
4. Unsubscribe in the Dot before disconnecting. The Mac stores the callback and signing secret in `~/Library/Application Support/Poko HQ v2/queue-event.local.json`. Treat this file as sensitive. Delivery can continue until expiry (at most 24 hours after renewal) if you only stop the tunnel.

</details>

## Drafting playbook

Open **View HQ → Settings** to see the active file path, protected drafting guidance and approved rules. Poko uses the same Playbook for every review. [AGENTS.md](AGENTS.md) defines the queue workflow and Helper permissions. The Playbook explains when to consult Copilot and how to draft a reply. The extension never contacts Copilot automatically.

### Feedback and support procedures

Rejection saves a comment in Feedback History with the outcome **Saved**. Queue runs never apply feedback or block on it. Past decisions and lessons remain visible. Older suggestions can still be approved or dismissed in Settings.

The separate local four-hour review recommends changes in chat when new comments warrant them. It needs access to this Mac and is separate from the extension. It doesn't change files, feedback outcomes or ticket status. Edit the Playbook yourself or explicitly ask Codex to make a change.

For each authorized review, [poko-support](.agents/skills/poko-support/SKILL.md) uses the [Helper category index](.agents/skills/poko-support/categories.md) to select approved procedures such as [Where is my order](.agents/skills/poko-support/runbooks/logistics/where-is-my-order.md). Partial coverage applies only to the documented steps. Untaught requests follow general review guidance. Keep the project’s `.agents/skills/` directory with the Playbook when transferring guidance. To propose a procedure or update, paste a Hex capture and say “Teach this to Poko” or use `$teach-poko`. Approve the proposed change before saving.

<details>
<summary><strong>Transfer your approved guidance to another Mac</strong></summary>

1. Copy **`PLAYBOOK.md`** from beside `AGENTS.md` in the original project folder. Use a trusted transfer method. Keep a separate backup before updating or deleting that folder.
2. Place the file beside `AGENTS.md` in the updated Poko HQ project on the other Mac. If a Playbook already exists, back up both files and reconcile the approved rules before replacing anything.
3. Follow [Set up Helper](#set-up-helper) and check **View HQ → Settings**. The next review uses the copied rules. Later edits stay on the Mac where you make them.

Only active guidance travels with the file. Tickets, drafts, feedback, suggestions, prior removals and learning history stay in the original Mac’s database. Use the same project folder for Chrome and the CLI on each Mac.

On first opening Settings or starting a queue run, Poko copies the previous `~/Library/Application Support/Poko HQ v2/PLAYBOOK.md` into the project and leaves the original as a backup. If the copies differ, Poko pauses. Compare both files, preserve any rules you need in the project copy, then rename the old file to `PLAYBOOK.md.backup` in Application Support. A fresh installation without either file starts from the [drafting template](bridge/playbook-template.md).

</details>

<details>
<summary><strong>Playbook file format and recovery</strong></summary>

Settings shows the rules and lets you review suggestions from feedback. In `PLAYBOOK.md`, leave the protected header and four Copilot steps intact. Append each new rule under the relevant `###` heading with the next number. Start a new section at 1 only when no existing section fits.

```markdown
### Writing

1. Use a short greeting.

2. Include a clear next step.
```

Headings do not count as rules. Additional rules can total up to 12,000 characters. Leave out raw ticket text, identifying details and secrets.

Clearing the queue preserves the Playbook. A missing, invalid or inaccessible Playbook pauses processing. Poko reports the blocker and leaves pending work available for retry.

If another editor changes the file, check the latest wording before retrying. If Settings reports an interrupted save, compare `PLAYBOOK.md.recovery` with `PLAYBOOK.md` in the same folder. Restore or merge your changes into `PLAYBOOK.md`, then move the recovery file aside.

</details>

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

## Troubleshooting

<details>
<summary><strong>The queue is unavailable</strong></summary>

If the queue is unavailable, check `node --version`, rerun setup and compare the printed path and ID with the extension in Chrome. If you already moved or renamed the project, run `npm run remove-bridge` in the new folder before setup. It can remove a verified Poko registration when the old bridge is missing. If the previous installation still exists, run removal there. If workplace policy blocks Developer mode or native messaging, contact your administrator.

</details>

<details>
<summary><strong>Process Queue says “Connect your Dot to queue.ready in the Poko HQ plugin first.”</strong></summary>

Your Dot has no active `queue.ready` subscription. Subscriptions expire within 24 hours of the last renewal, even if the bridge and tunnel are still running. Running `npm run setup` again won’t renew the subscription.

If this is your first connection, follow the [Process Queue setup instructions](#optional-process-queue-button). If the button worked before, reconnect your Dot:

1. Run `npm run setup:queue` in the project folder. Press Return at the first prompt to keep your existing credentials.
2. If the subscription shows **Expired** or **Missing**, make sure the private tunnel is running. Follow the prompts and send the generated message to your Dot. It asks your Dot to subscribe again, renew automatically if supported, and acknowledge the first event without processing tickets.
3. Once the subscription is **Active**, click **Process Queue** once. Check for the acknowledgment in your Dot before resuming normal processing. Keep the tunnel running for renewals.

</details>

<details>
<summary><strong>Insert cannot verify the editor</strong></summary>

If **Insert** cannot verify the editor, check that a customer reply is open on the matching ticket. Helper's Tiptap editor can lack a ticket ID, so the extension checks the URL, local review, reply controls and editor identity again before insertion. A reused editor or changed Helper markup may prevent insertion. Preserve existing work and select the draft to copy it manually if needed.

</details>

## Developer tests

```sh
npm ci
npx playwright install chromium
npm test
```

The suite uses disposable profiles and databases, fictional tickets, an offline Helper replica and a simulated Google Translate destination. It covers bridge installation and removal, queue and agent workflows, Settings, manual guidance, migration and Playbook access, ticket switching, composer safety, feedback and dashboard behavior. It writes evidence under `test-output/`. To use an existing Chromium binary, set `CHROMIUM_PATH`. For just the Helper fixture, run `npm run test:helper`.

<details>
<summary><strong>Test with a real Tiptap document</strong></summary>

For an optional test against a real Tiptap document and its update event, install the editor packages in a temporary directory. Only the install step needs network access.

```sh
fixture_dir="$(mktemp -d -t poko-tiptap-fixture)"
npm install --prefix "$fixture_dir" --ignore-scripts --no-audit --no-fund --no-save --no-package-lock @tiptap/core@3.35.2 @tiptap/pm@3.35.2 @tiptap/starter-kit@3.35.2 esbuild@0.25.12
POKO_TIPTAP_MODULES="$fixture_dir/node_modules" npm run test:helper
```

</details>

Icon attribution is included in [the Lucide notice](helper-queue/lucide-license.txt).
