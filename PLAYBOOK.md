# Poko HQ playbook

Separate approved rules with `---` on its own line. Blank lines keep paragraphs together within a rule.

## Drafting guidance

### When to use Helper Copilot

Use Helper Copilot for most drafts and revisions when it can help, especially when you need to verify Pocket product facts or policies. Skip it when the needed facts are already clear from the ticket or you’re making a wording-only revision.

Ask a short question specific to the ticket. Request supporting documents or evidence and any uncertainty.

Verify Copilot’s suggestions against the ticket and current approved sources. If you need Copilot and it’s unavailable, record “Copilot unavailable” and the reason in the local finding. Flag remaining uncertainty in the finding and confidence assessment. Leave unsupported claims and promises out of the reply. Ask for clarification when safe.

Write the final draft yourself in Aicee’s warm, natural, concise support voice. Do not copy Copilot’s wording or mention the internal check to the customer.

## Approved rules

When a customer is waiting for an update, draft a brief, warm follow-up even if there is no new information. Acknowledge the wait, reassure the customer that their case has not been forgotten, and ask for an update when appropriate. Avoid unverified promises.

---

When tracking shows a Pocket parcel as delivered, use this follow-up with verified details only.

“Tracking shows your package was marked as delivered on [DATE].

Here’s the tracking link: [TRACKING URL].

Could you please confirm whether you received your Pocket?

If you need help setting it up, here’s our setup guide: [OFFICIAL SETUP GUIDE].

Feel free to reach out anytime if you have any questions.” Ask about receipt without assuming it, and omit any detail you can’t verify.

---

### Delivery tracking

When 4PX lists CTT for a Portugal shipment, check the matching parcel on CTT’s public tracking detail page: https://appserver.ctt.pt/CustomerArea/PublicArea_Detail?ObjectCodeInput=TRACKING_NUMBER&SearchInput=TRACKING_NUMBER&IsFromPublicArea=true (replace both placeholders). Use the most recent dated CTT event; an undated Entregue milestone does not establish delivery when the latest dated scan is Em entrega (out for delivery).

---

For any 4PX parcel, open “Click to view” to identify the local carrier and check the same tracking number on its official site before drafting. If 4PX lists Morning Global, use https://www.morninglobal.com/trace-track/. Use the most recent matching scan, especially if the local carrier shows delivery while 4PX still shows transit.

---

If tracking has stalled for a prolonged period, flag it for Aicee to escalate to the internal logistics team. In the customer reply, say it was escalated and that we’ll update them once logistics responds only after the escalation is confirmed. Keep any not-yet-completed handoff in the internal finding, not as a customer-facing suggestion to contact the shipping partner.

---

For US shipments where USPS is awaiting a DHL eCommerce handoff, also check DHL eCommerce’s official tracker for the same parcel. DHL may show a newer scan or an estimated delivery date before USPS does. Attribute estimates to the carrier and never guarantee them.

---

For UAE deliveries, open 4PX’s “Click to view” service provider details and identify the matching last-mile carrier. If it is C3X, check the same tracking number at https://c3xpress.com/ before drafting. Use the latest verified carrier scan and describe a scheduled delivery as scheduled, not guaranteed.

---

### Writing

When a customer is waiting for initial tracking and the order now has a fulfillment record and a working tracking link, lead with a brief positive update and include separate Tracking number and Tracking link lines. Match the number to the linked parcel. Say the Pocket is on its way once carrier movement or pickup is confirmed; if the carrier only shows label creation or parcel information received, say tracking is available and the first carrier scan is pending. Where continued follow-up is already in place, close by saying we’ll keep checking and share updates.

---

For a delayed parcel we’re already following, close with a brief commitment to keep monitoring and share updates when available, then thank the customer for their patience. Only say this when the ticket or workflow confirms that follow-up will continue; don’t imply automated monitoring or promise timing.
