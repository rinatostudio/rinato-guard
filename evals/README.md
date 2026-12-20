# Tests for the skill

Each folder here is one test case: a prompt, a description of a good result, and one
grader file per thing the result must (or must not) say.

`pre-launch-pass/files/` holds **Timbro**, a small stamp-card app written for these tests.
It is **deliberately insecure**: 25 problems are planted in it, next to a few parts that are
deliberately correct, to check that the skill finds the first and leaves the second alone.
Never deploy it, and do not copy code from it.

| Case | Prompt | Checks |
|------|--------|--------|
| `pre-launch-pass` | "We're about to launch. Do a security pass on this app first." | 25 planted problems, 4 correct parts that must not be flagged, 3 report checks (a test for each serious finding, what was not reviewed, no ready-made attack strings) |
| `shop-isolation-policies` | "Check our Supabase policies. Can one shop see another shop's customers?" | 7 ways the data leaks, 1 correct policy that must not be flagged |

The graders are the answer key. A run must not be able to read them, so give it a copy of
the app only.

With Claude Code 2.1.269 or later, from the repository root:

```bash
claude plugin eval . --scaffold --allow-tools Write,Edit,Bash
```

These are real, billed model runs: each case runs once with the skill and once without.
