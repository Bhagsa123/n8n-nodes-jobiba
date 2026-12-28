# n8n-nodes-jobiba

AI job search and recruitment automation for [n8n](https://n8n.io), with [Jobiba](https://jobiba.com). Use the nodes in a workflow, or give them to n8n's AI Agent as tools.

Two pairs of nodes:

| Node | For | Sign-in |
| --- | --- | --- |
| **Jobiba AI Job Search** and **Jobiba AI Job Search Trigger** | Job seekers, job boards, researchers: search live job ads, start a workflow when a new job matches a search, read the pay listed for a role, look up a company | None needed. A free API key raises the daily allowance |
| **Jobiba Hiring** and **Jobiba Hiring Trigger** | Employers and recruitment agencies: post jobs, track applicants, move hiring stages, add leads, get a hiring summary | Your Jobiba employer account, with one **Connect** button |

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Triggers](#triggers) · [Example workflows](#example-workflows) · [Limits](#limits) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

In n8n open **Settings**, **Community Nodes**, **Install**, and enter:

```
@jobiba/n8n-nodes-jobiba
```

More ways to install are in n8n's [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

**Jobiba Jobs API** (optional, for the Jobiba AI Job Search nodes). Job search works without a credential: up to 5,000 jobs a day for each network address. On n8n Cloud that address is shared with other people, so add a key. Make a free key at [jobiba.com/job-feeds/api](https://jobiba.com/job-feeds/api) and paste it into the credential.

**Jobiba Hiring OAuth2 API** (for the Jobiba Hiring nodes). You need a [Jobiba employer account](https://jobiba.com/employer).

1. Add the credential in n8n and choose **Connect**.
2. Sign in to Jobiba in the window that opens. Jobiba shows what n8n may do.
3. Choose **Allow**.

There is no client ID or secret to copy: n8n registers itself. n8n renews the sign-in by itself. To end it, open [Settings, connected apps](https://jobiba.com/settings#connected-apps) on Jobiba. A self-hosted n8n needs an `https` address for this sign-in (or `localhost`).

## Operations

### Jobiba AI Job Search

| Resource | Operation | What it does |
| --- | --- | --- |
| Job | Search | Searches live job ads, newest first, by job title, location, country, company, work mode, job type, experience level and whether the ad lists pay |
| Job | Get | Gets one job ad with its full description |
| Salary | Get | Gets the pay listed in job ads for a role: median and range, with the number of ads behind it. No item when there are too few ads |
| Company | Get | Gets a company: industry, website, open jobs and whether its page is verified |

### Jobiba Hiring

| Resource | Operation | What it does |
| --- | --- | --- |
| Job | Post | Posts a job, within the job limit of your plan. **Your Reference** stops the same row from posting twice |
| Job | Update | Changes the fields you fill in |
| Job | Close, Reopen, Extend | Closes a job, reopens it, or moves its closing date |
| Job | Get Many | Gets your own jobs |
| Job | Draft | Writes a job post draft from a short brief, using only the facts you give. Posts nothing |
| Job | Score | Scores a job, or a draft, on clarity, pay, skills and wording, with what to fix |
| Job | Get Health | Gets what holds a job back and what to do |
| Applicant | Get Many | Gets the newest applicants of one job or of every job |
| Applicant | Get Top | Gets the best-fitting applicants of a job, with reasons and gaps |
| Applicant | Move to Stage | Moves an applicant to a hiring stage. The candidate is emailed for most stages |
| Applicant | Add Note | Adds an internal note. The candidate never sees it |
| Lead | Add | Adds a person from your own form or ad to a job. The lead is not contacted |
| Lead | Get Many | Gets your leads and whether each has applied |
| Account | Get Hiring Summary | Gets open jobs, applicants by stage, and views and clicks of the last 30 days |

Both nodes can also be used as tools by n8n's AI Agent node. Give an agent only what it may do: **Move to Stage** emails candidates.

Applicant contact details and CVs stay on Jobiba. Each applicant row carries a link to your applicants screen.

## Triggers

**Jobiba AI Job Search Trigger:** New Job Matching a Search.

**Jobiba Hiring Trigger:** New Applicant, New Recommended Applicant, Applicant Moved to Stage, Interview Scheduled, Application Withdrawn, Lead Applied, New Open Job, Job Closing Soon, Job Closed or Expired, Job Has No Applicants, Job Limit Nearly Reached.

The triggers check for news at the poll times you set. The first check after you switch a workflow on only notes what is already there and sends nothing; from then on each new event is sent once. Three events are sent at the first check too, because they are worth knowing at once: Job Closing Soon, Job Has No Applicants and Job Limit Nearly Reached.

## Example workflows

Import these files in n8n with **Import from File** (folder [`examples`](./examples)):

| File | What it does |
| --- | --- |
| `new-jobs-to-google-sheets-and-telegram.json` | A job alert of your own: each new job that matches a search becomes a row in a sheet and a Telegram message |
| `post-jobs-from-google-sheets.json` | A new row in a sheet is posted as a job on Jobiba, once |
| `recommended-applicants-to-slack.json` | An applicant who fits well is sent to the hiring manager in Slack, with the reasons |
| `form-to-lead-with-apply-link.json` | A form answer becomes a lead on a job, and your own Gmail sends the apply link |

## Limits

- Hiring triggers ask Jobiba at most once every 5 minutes, job search triggers at most once every 10 minutes, whatever poll time is set.
- A trigger looks at the 50 newest applicants, leads or jobs of yours at each check.
- Job search without an API key: 5,000 jobs a day for each network address. With a free key: more, counted for your account.
- Posting is subject to the job limit of your plan and to Jobiba's review of new jobs. A job in India must state pay.
- When Jobiba refuses something, the node's error is Jobiba's own sentence with the reason.

## Compatibility

Built and tested with n8n 2.50. No runtime dependencies.

## Resources

- [Jobiba n8n guide](https://jobiba.com/developers/n8n-integration)
- [Jobiba hiring API](https://jobiba.com/developers/hiring-api) and [jobs API](https://jobiba.com/developers/jobs-api)
- Help: [info@jobiba.com](mailto:info@jobiba.com)

## License

[MIT](./LICENSE)
