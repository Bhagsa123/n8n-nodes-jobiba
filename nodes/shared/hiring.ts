import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';

import type { JobibaContext } from './connector';
import { hiringApi, SITE } from './connector';

/** One answer of the connector holds at most this many rows. */
const PAGE = 50;

export const STAGE_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Applied', value: 'APPLIED' },
	{ name: 'Hired', value: 'HIRED' },
	{ name: 'Interview', value: 'INTERVIEW' },
	{ name: 'Offered', value: 'OFFERED' },
	{ name: 'Rejected', value: 'REJECTED' },
	{ name: 'Screening', value: 'SCREENING' },
];

/* ───────── rows ───────── */

export const jobRow = (job: IDataObject): IDataObject => ({
	id: job.id,
	title: job.title,
	location: job.location,
	jobType: job.jobType,
	workMode: job.remoteType,
	open: job.open,
	postedAt: job.postedAt,
	expiresAt: job.expiresAt,
	payMin: job.salaryMin,
	payMax: job.salaryMax,
	payCurrency: job.salaryCurrency,
	payPeriod: job.salaryPeriod,
	applications: job.applications,
	client: job.client ?? null,
	url: job.url,
});

const applicantRow = (applicant: IDataObject, data: IDataObject): IDataObject => {
	const job = (data.job as IDataObject | undefined) ?? {};
	const interview = (applicant.interview as IDataObject | undefined) ?? {};
	return {
		id: applicant.id,
		name: applicant.name,
		stage: applicant.status,
		appliedAt: applicant.appliedAt,
		reviewed: applicant.reviewed,
		withdrawn: Boolean(applicant.withdrawnByCandidate),
		jobId: applicant.jobId ?? job.id,
		jobTitle: applicant.jobTitle ?? job.title,
		jobUrl: applicant.jobUrl ?? job.url,
		interviewStatus: interview.status ?? null,
		interviewAt: interview.startsAt ?? null,
		interviewKind: interview.kind ?? null,
		interviewMinutes: interview.lengthMinutes ?? null,
		// Contact details and the CV stay on Jobiba: this opens the applicants screen.
		applicantsUrl: data.dashboardUrl,
	};
};

const rankedRow = (applicant: IDataObject, data: IDataObject): IDataObject => {
	const job = data.job as IDataObject;
	return {
		id: applicant.applicationId,
		name: applicant.name,
		stage: applicant.status,
		score: applicant.score,
		recommendation: applicant.recommendation,
		reasons: applicant.reasons ?? [],
		gaps: applicant.gaps ?? [],
		appliedAt: applicant.appliedAt,
		jobId: job.id,
		jobTitle: job.title,
		jobUrl: job.url,
		applicantsUrl: data.dashboardUrl,
	};
};

export const leadRow = (lead: IDataObject): IDataObject => ({
	id: lead.id,
	jobId: lead.jobId,
	jobTitle: lead.jobTitle,
	name: lead.name ?? null,
	email: lead.email,
	phone: lead.phone ?? null,
	source: lead.source ?? null,
	note: lead.note ?? null,
	addedAt: lead.addedAt,
	applied: lead.applied,
	applicationId: lead.applicationId ?? null,
	stage: lead.stage ?? null,
	appliedAt: lead.appliedAt ?? null,
	// The tags only tell Jobiba's own visit statistics where the visit came from.
	applyLink: `${lead.jobUrl as string}?utm_source=n8n&utm_medium=invite`,
	leadsUrl: `${SITE}/employer/dashboard/applications/leads`,
});

/* ───────── reads shared by the node and the trigger ───────── */

export async function listJobs(
	context: JobibaContext,
	status: string,
	limit = PAGE,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const found: IDataObject[] = [];
	while (found.length < limit) {
		const size = Math.min(PAGE, limit - found.length);
		const data = await hiringApi(context, {
			path: 'jobs',
			qs: { status, limit: size, offset: found.length },
			itemIndex,
		});
		const jobs = data.jobs as IDataObject[];
		found.push(...jobs);
		if (jobs.length < size) break;
	}
	return found;
}

export async function listApplicants(
	context: JobibaContext,
	filters: IDataObject,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const input = { limit: PAGE, ...filters };
	const data = await hiringApi(
		context,
		// An email address belongs in the body, never in a web address that ends up in logs.
		filters.email
			? { method: 'POST', path: 'applicants/find', body: input, itemIndex }
			: { path: 'applicants', qs: input, itemIndex },
	);
	return (data.applicants as IDataObject[]).map((applicant) => applicantRow(applicant, data));
}

export async function rankApplicants(
	context: JobibaContext,
	jobId: string,
	limit: number,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const data = await hiringApi(context, {
		path: `jobs/${encodeURIComponent(jobId)}/ranked-applicants`,
		qs: { limit },
		itemIndex,
	});
	return (data.applicants as IDataObject[]).map((applicant) => rankedRow(applicant, data));
}

/* ───────── the Job and Applicant fields ───────── */

export const jobField = (required: boolean, description: string): INodeProperties => ({
	displayName: 'Job',
	name: 'jobId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required,
	description,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: required ? 'Select a job...' : 'Every job',
			typeOptions: { searchListMethod: 'searchMyJobs', searchable: true },
		},
		{
			displayName: 'ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 0b6f1c1e-2d0a-4a53-9f43-6a1f0c9b7e21',
		},
	],
});

export const applicantField: INodeProperties = {
	displayName: 'Applicant',
	name: 'applicationId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The applicant to work with',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select an applicant...',
			typeOptions: { searchListMethod: 'searchMyApplicants', searchable: true },
		},
		{ displayName: 'ID', name: 'id', type: 'string', placeholder: 'e.g. {{ $json.id }}' },
	],
};

export async function searchMyJobs(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const offset = Number(paginationToken) || 0;
	const data = await hiringApi(this, { path: 'jobs', qs: { limit: PAGE, offset } });
	const jobs = data.jobs as IDataObject[];
	const words = filter?.trim().toLowerCase() ?? '';
	return {
		results: jobs
			.filter((job) => String(job.title).toLowerCase().includes(words))
			.map((job) => ({
				name: job.open ? String(job.title) : `${job.title as string} (closed)`,
				value: String(job.id),
				url: String(job.url),
			})),
		paginationToken: jobs.length === PAGE ? String(offset + PAGE) : undefined,
	};
}

export async function searchMyApplicants(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const words = filter?.trim().toLowerCase() ?? '';
	return {
		results: (await listApplicants(this, {}))
			.map((applicant) => ({
				name: `${applicant.name as string} · ${applicant.jobTitle as string} (${
					applicant.withdrawn ? 'withdrawn' : String(applicant.stage).toLowerCase()
				})`,
				value: String(applicant.id),
			}))
			.filter((row) => row.name.toLowerCase().includes(words)),
	};
}

/** The chosen id of a "From List" / "ID" field. */
export const idOf = (context: IExecuteFunctions, name: string, itemIndex: number): string =>
	String(context.getNodeParameter(name, itemIndex, '', { extractValue: true }) ?? '').trim();

/** The same for a field inside a collection, which n8n hands over as it was chosen. */
export const chosenId = (value: unknown): string => {
	const picked = value as { __rl?: boolean; value?: unknown } | string | undefined;
	return String((typeof picked === 'object' ? picked?.value : picked) ?? '').trim();
};
