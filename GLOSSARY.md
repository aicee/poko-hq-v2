# Poko HQ

Poko helps a support agent review Helper tickets and learn from feedback on its work.

## Language

**Review**
Poko’s assessment of one ticket, which may include a proposed customer reply.

**Rejected**
The final status in Poko HQ of a ticket whose **Review** the support agent declined with a comment. A **Rejected** ticket cannot be requeued and its status in Helper stays unchanged.

**Pending feedback**
A saved comment on a **Rejected** review that Poko has yet to assess for reuse.

**Feedback outcome**
The current result for one comment in Feedback History. Outcomes are Pending, Learned, Already covered, Skipped and Needs approval. Older comments with an unknown outcome show Not recorded.

**Queue run**
A session Poko starts when asked to process the queue. It begins with the **Pending feedback** available at the start, even when no tickets are queued.

**Lesson**
Reusable guidance drawn from one or more comments. Each comment contributes to at most one lesson, which can combine several points.

**Playbook**
The project’s portable `PLAYBOOK.md` file beside `AGENTS.md`. It holds the guidance Poko consults for every **Review**, including reusable **Lesson** entries, writing preferences and instructions for checking product facts.
