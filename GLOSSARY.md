# Poko HQ

Poko helps a support agent review Helper tickets and collect feedback for the reviewer.

## Language

**Review**
Poko’s assessment of one ticket, which may include a proposed customer reply.

**Rejected**
The final status in Poko HQ of a ticket whose **Review** the support agent declined with a comment. A **Rejected** ticket cannot be requeued and its status in Helper stays unchanged.

**Feedback outcome**
New comments show Saved. Historical decisions include Learned, Already covered, Skipped and Needs approval. Older comments without a known outcome show Not recorded.

**Queue run**
An explicitly requested session to review queued tickets. Feedback review is separate.

**Lesson**
Reusable guidance derived from feedback and approved for future reviews.

**Runbook**
A category-specific procedure selected by `poko-support` during a review. It covers evidence, decisions and handoffs.

**Playbook**
The project’s portable `PLAYBOOK.md` file beside `AGENTS.md`. It holds the guidance Poko consults for every **Review**, including reusable **Lesson** entries, writing preferences and instructions for checking product facts.
