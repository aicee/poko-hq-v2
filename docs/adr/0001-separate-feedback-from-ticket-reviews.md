# Assess feedback independently of ticket reviews

Tying feedback to a revision forced Poko to revisit a ticket even when the reviewer only wanted to improve future replies. Rejected is a final status in Poko HQ, with no manual requeue. Poko assesses pending feedback at the start of the next queue run, even if there are no tickets to draft.

Rejection requires a comment. The reviewer can mark a ticket complete without giving feedback. Poko assesses the comments pending at the start of a run together, using saved issue summaries and rejected drafts when available, without reopening Helper. Feedback received during a run waits for the next one.

Deleting a ticket or clearing the queue leaves pending feedback eligible for assessment using the remaining text. Deleting the comment cancels pending assessment. On upgrade, only demonstrably unresolved feedback enters this process, once. Older comments with unknown outcomes stay in history as “Not recorded”.

Poko records an outcome for every assessed comment, including one-off corrections that yield no lesson. Each run ends with a short summary of feedback outcomes and ticket progress. The run summary omits private rule wording.
