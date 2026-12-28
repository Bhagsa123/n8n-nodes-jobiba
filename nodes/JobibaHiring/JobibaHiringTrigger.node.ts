import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { HIRING_CREDENTIAL, hiringApi, SITE } from '../shared/connector';
import {
	jobField,
	jobRow,
	leadRow,
	listApplicants,
	listJobs,
	rankApplicants,
	searchMyJobs,
	STAGE_OPTIONS,
} from '../shared/hiring';
import type { PolledRow } from '../shared/polling';
import { newRows } from '../shared/polling';

const EVERY_MINUTES = 5;
const DAY = 86_400_000;

/** States: worth a run even when they began before the workflow was switched on. */
const STATES = ['jobClosingSoon', 'jobWithoutApplicants', 'jobLimitNearlyReached'];

/** Events about one job or every job; the last one needs a job. */
const WITH_JOB = [
	'newApplicant',
	'stageChanged',
	'applicationWithdrawn',
	'interviewScheduled',
	'leadApplied',
	'recommendedApplicant',
];

/** The number field each of these events shows. */
const NUMBERS: Record<string, string> = {
	recommendedApplicant: 'minScore',
	jobClosingSoon: 'daysBefore',
	jobWithoutApplicants: 'quietDays',
	jobLimitNearlyReached: 'slotsLeft',
};

export class JobibaHiringTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Jobiba Hiring Trigger',
		name: 'jobibaHiringTrigger',
		icon: { light: 'file:../../icons/jobiba.svg', dark: 'file:../../icons/jobiba.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{ $parameter["event"] }}',
		description:
			'Starts the workflow on new applicants, stage changes, interviews and job deadlines',
		defaults: { name: 'Jobiba Hiring Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: undefined,
		credentials: [{ name: HIRING_CREDENTIAL, required: true }],
		properties: [
			{
				displayName:
					'Your jobs and applicants are checked at most every 5 minutes, whatever poll time is set.',
				name: 'pollNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Applicant Moved to Stage',
						value: 'stageChanged',
						description: 'An applicant reaches screening, interview, offered, hired or rejected',
						action: 'On applicant moved to stage',
					},
					{
						name: 'Application Withdrawn',
						value: 'applicationWithdrawn',
						description: 'A candidate withdraws an application to one of your jobs',
						action: 'On application withdrawn',
					},
					{
						name: 'Interview Scheduled',
						value: 'interviewScheduled',
						description: 'An applicant confirms an interview time, or that time changes',
						action: 'On interview scheduled',
					},
					{
						name: 'Job Closed or Expired',
						value: 'jobClosed',
						description: 'One of your jobs is closed or has expired',
						action: 'On job closed or expired',
					},
					{
						name: 'Job Closing Soon',
						value: 'jobClosingSoon',
						description: 'One of your open jobs is about to close',
						action: 'On job closing soon',
					},
					{
						name: 'Job Has No Applicants',
						value: 'jobWithoutApplicants',
						description: 'An open job has had nobody apply for the number of days you choose',
						action: 'On job without applicants',
					},
					{
						name: 'Job Limit Nearly Reached',
						value: 'jobLimitNearlyReached',
						description: 'Your plan has few open-job slots left, at most once a day',
						action: 'On job limit nearly reached',
					},
					{
						name: 'Lead Applied',
						value: 'leadApplied',
						description: 'A lead you added to a job applies to it with the same email address',
						action: 'On lead applied',
					},
					{
						name: 'New Applicant',
						value: 'newApplicant',
						description: 'Someone applies to one of your jobs',
						action: 'On new applicant',
					},
					{
						name: 'New Open Job',
						value: 'jobOpened',
						description: 'A new job of yours is open',
						action: 'On new open job',
					},
					{
						name: 'New Recommended Applicant',
						value: 'recommendedApplicant',
						description:
							'An applicant to the job you choose scores high enough on the fit check to shortlist',
						action: 'On new recommended applicant',
					},
				],
				default: 'newApplicant',
			},
			{
				...jobField(false, 'Leave empty for every job of yours'),
				displayOptions: {
					show: { event: WITH_JOB.slice(0, -1) },
				},
			},
			{
				...jobField(true, 'The job whose applicants are ranked'),
				displayOptions: { show: { event: ['recommendedApplicant'] } },
			},
			{
				displayName: 'Stage',
				name: 'stage',
				type: 'options',
				required: true,
				default: 'ANY',
				options: [{ name: 'Any Stage After Applied', value: 'ANY' }, ...STAGE_OPTIONS.slice(1)],
				description:
					'The 50 newest applicants are read. With a stage chosen, the 50 newest in that stage.',
				displayOptions: { show: { event: ['stageChanged'] } },
			},
			{
				displayName: 'Lowest Score',
				name: 'minScore',
				type: 'number',
				required: true,
				typeOptions: { minValue: 0, maxValue: 100 },
				default: 70,
				description: 'From 0 to 100. Jobiba recommends a shortlist from 70.',
				displayOptions: { show: { event: ['recommendedApplicant'] } },
			},
			{
				displayName: 'Days Before Closing',
				name: 'daysBefore',
				type: 'number',
				required: true,
				typeOptions: { minValue: 1 },
				default: 3,
				displayOptions: { show: { event: ['jobClosingSoon'] } },
			},
			{
				displayName: 'Days Without an Applicant',
				name: 'quietDays',
				type: 'number',
				required: true,
				typeOptions: { minValue: 1 },
				default: 7,
				displayOptions: { show: { event: ['jobWithoutApplicants'] } },
			},
			{
				displayName: 'Slots Left',
				name: 'slotsLeft',
				type: 'number',
				required: true,
				typeOptions: { minValue: 0 },
				default: 1,
				description: 'Start when this many open-job slots, or fewer, are left',
				displayOptions: { show: { event: ['jobLimitNearlyReached'] } },
			},
		],
	};

	methods = { listSearch: { searchMyJobs } };

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as string;
		// Only the settings this event shows: n8n does not answer for a hidden field.
		const settings: Settings = { event };
		if (WITH_JOB.includes(event)) {
			const job = this.getNodeParameter('jobId', '', { extractValue: true });
			settings.jobId = String(job ?? '');
		}
		if (event === 'stageChanged') {
			const stage = this.getNodeParameter('stage') as string;
			settings.stage = stage === 'ANY' ? '' : stage;
		}
		const number = NUMBERS[event];
		if (number) settings.number = this.getNodeParameter(number) as number;

		const rows = await newRows(
			this,
			{ about: { ...settings }, everyMinutes: EVERY_MINUTES, sendFirst: STATES.includes(event) },
			async () => await readEvent(this, settings),
		);
		return rows ? [this.helpers.returnJsonArray(rows)] : null;
	}
}

interface Settings {
	event: string;
	jobId?: string;
	stage?: string;
	/** The event's own number: a score, days or slots. */
	number?: number;
}

const rowsBy = (rows: IDataObject[], key: (row: IDataObject) => string): PolledRow[] =>
	rows.map((json) => ({ key: key(json), json }));
const id = (row: IDataObject) => row.id as string;

/** What Jobiba lists now for one event, newest first; the key says when it is a new event. */
async function readEvent(context: IPollFunctions, s: Settings): Promise<PolledRow[]> {
	const number = s.number ?? 0;
	switch (s.event) {
		case 'newApplicant':
			return rowsBy(
				(await listApplicants(context, { jobId: s.jobId })).filter((a) => !a.withdrawn),
				id,
			);
		case 'stageChanged':
			return rowsBy(
				(await listApplicants(context, { jobId: s.jobId, status: s.stage })).filter((a) =>
					s.stage ? a.stage === s.stage : a.stage !== 'APPLIED' && !a.withdrawn,
				),
				// The same person counts again at the next stage.
				(a) => `${id(a)}-${a.stage as string}`,
			);
		case 'applicationWithdrawn':
			return rowsBy(await listApplicants(context, { jobId: s.jobId, status: 'WITHDRAWN' }), id);
		case 'interviewScheduled':
			return rowsBy(
				(await listApplicants(context, { jobId: s.jobId })).filter(
					(a) => !a.withdrawn && a.interviewStatus === 'confirmed' && a.interviewAt,
				),
				// A changed time is a new event.
				(a) => `${id(a)}-${a.interviewAt as string}`,
			);
		case 'leadApplied': {
			const data = await hiringApi(context, {
				path: 'leads',
				qs: { jobId: s.jobId, applied: true, limit: 50 },
			});
			return rowsBy((data.leads as IDataObject[]).map(leadRow), id);
		}
		case 'recommendedApplicant':
			return rowsBy(
				(await rankApplicants(context, s.jobId ?? '', 50)).filter(
					(a) => (a.score as number) >= number,
				),
				id,
			);
		case 'jobOpened':
			return rowsBy((await listJobs(context, 'active')).map(jobRow), id);
		case 'jobClosed':
			return rowsBy((await listJobs(context, 'closed')).map(jobRow), id);
		case 'jobClosingSoon': {
			const until = Date.now() + number * DAY;
			return rowsBy(
				(await listJobs(context, 'active'))
					.filter((job) => job.expiresAt && Date.parse(job.expiresAt as string) <= until)
					.map(jobRow),
				// A new closing date, after an extension, is a new event.
				(job) => `${id(job)}-${(job.expiresAt as string).slice(0, 10)}`,
			);
		}
		case 'jobWithoutApplicants': {
			const before = Date.now() - number * DAY;
			return rowsBy(
				(await listJobs(context, 'active'))
					.filter(
						(job) =>
							job.open &&
							job.applications === 0 &&
							job.postedAt &&
							Date.parse(job.postedAt as string) <= before,
					)
					.map(jobRow),
				id,
			);
		}
		case 'jobLimitNearlyReached': {
			const data = await hiringApi(context, { path: 'plan' });
			const plan = data.plan as IDataObject;
			const usage = data.usage as IDataObject;
			// A paid plan reports its limit; the Free plan reports its free jobs instead.
			const capped = usage.maxActiveJobs !== null && usage.maxActiveJobs !== undefined;
			const limit = (capped ? usage.maxActiveJobs : usage.freeJobs) as number | null | undefined;
			const open = (capped ? usage.activeJobs : usage.freeJobsOpen) as number | null | undefined;
			// No limit, or a count Jobiba could not read: nothing to tell.
			if (!limit || open === null || open === undefined) return [];
			const left = Math.max(0, limit - open);
			if (left > number) return [];
			return [
				{
					key: `slots-${new Date().toISOString().slice(0, 10)}`,
					json: {
						plan: plan.name,
						openJobs: open,
						jobLimit: limit,
						slotsLeft: left,
						billingUrl: `${SITE}/employer/dashboard/billing`,
					},
				},
			];
		}
		default:
			throw new NodeOperationError(context.getNode(), `Unknown event: ${s.event}`);
	}
}
