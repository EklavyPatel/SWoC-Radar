# Project-team responses

Each indexed open issue provides at most one observation. GitHub’s public author associations identify owners, members and collaborators. Usernames alone cannot establish team membership.

- For an issue opened by a contributor, measure from creation to the first qualifying team comment. Ignore the author’s follow-ups.
- For an issue opened by the team, start at the first qualifying non-team human comment. The first team comment strictly after it counts, including a reply by the original author. Earlier updates and simultaneous comments do not count. Without contributor interaction the issue is excluded.

A subsequent comment is a response proxy. It may address another participant. Identified bots, GitHub Apps, automated welcomes and empty comments are ignored. Uncertain evidence cannot establish an unanswered observation. Unknown author associations, incomplete checks and stale records are excluded.

Use the most recent 40 eligible observations whose **start** is two through ninety days old. Both answered and unanswered observations must reach this age. Divide responded observations by the sampled total. Publish a rate only with at least ten samples. Median hours use first responses among answered observations. Latest activity uses the last qualifying team response in the sample. The open-issue sample omits closed work and cannot predict future response times.

Response analysis version 2 clears old reply flags independently of availability. Matching cached inventory and complete comment records can restore observations locally. The hosted workflow carries sanitized state between runs, so missing roles and discussions are filled through ordinary inventory reconciliation and discussion renewal. No additional GitHub requests are scheduled. Percentages may remain unavailable across multiple refreshes.
