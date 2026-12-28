import type { IDataObject, INodeProperties, INodePropertyOptions } from 'n8n-workflow';

import type { JobibaContext } from './connector';
import { filled, hasJobsKey, jobsApi } from './connector';

export const JOB_TYPE_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Contract', value: 'CONTRACT' },
	{ name: 'Freelance', value: 'FREELANCE' },
	{ name: 'Full Time', value: 'FULL_TIME' },
	{ name: 'Internship', value: 'INTERNSHIP' },
	{ name: 'Part Time', value: 'PART_TIME' },
	{ name: 'Temporary', value: 'TEMPORARY' },
];

export const WORK_MODE_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Hybrid', value: 'HYBRID' },
	{ name: 'On-Site', value: 'ONSITE' },
	{ name: 'Remote', value: 'REMOTE' },
];

const ANY: INodePropertyOptions = { name: 'Any', value: '' };

/** The filters of a job search, the same for the Search operation and for the trigger. */
export const JOB_FILTERS: INodeProperties[] = [
	{
		displayName: 'Company',
		name: 'company',
		type: 'string',
		default: '',
		placeholder: 'e.g. Infosys',
		description: 'Only jobs of employers whose name holds these words',
	},
	{
		displayName: 'Country',
		name: 'country',
		type: 'string',
		default: '',
		placeholder: 'e.g. US or United States',
		description: 'Two-letter country code or the English name of the country',
	},
	{
		displayName: 'Experience Level',
		name: 'level',
		type: 'multiOptions',
		default: [],
		options: [
			{ name: 'Director', value: 'director' },
			{ name: 'Entry Level', value: 'entry' },
			{ name: 'Executive', value: 'executive' },
			{ name: 'Internship', value: 'internship' },
			{ name: 'Mid Level', value: 'mid' },
			{ name: 'Senior Level', value: 'senior' },
		],
	},
	{
		displayName: 'Job Title',
		name: 'keyword',
		type: 'string',
		default: '',
		placeholder: 'e.g. Data Analyst',
		description: 'Words the job title holds. Leave empty for every title.',
	},
	{
		displayName: 'Job Type',
		name: 'jobType',
		type: 'options',
		default: '',
		options: [ANY, ...JOB_TYPE_OPTIONS],
	},
	{
		displayName: 'Location',
		name: 'location',
		type: 'string',
		default: '',
		placeholder: 'e.g. Bengaluru',
		description: 'City, state or region, as job ads write it',
	},
	{
		displayName: 'Only Jobs That List Pay',
		name: 'payListed',
		type: 'boolean',
		default: false,
		description: 'Whether to leave out jobs whose ad gives no pay',
	},
	{
		displayName: 'Work Mode',
		name: 'workMode',
		type: 'options',
		default: '',
		options: [ANY, ...WORK_MODE_OPTIONS],
	},
];

export function jobQuery(filters: IDataObject): IDataObject {
	return filled({
		q: String(filters.keyword ?? '').trim(),
		location: filters.location,
		country: filters.country,
		company: filters.company,
		type: filters.jobType,
		remote: filters.workMode,
		level: ((filters.level as string[] | undefined) ?? []).join(','),
		pay: filters.payListed ? 'listed' : '',
		since: filters.listedAfter,
	});
}

/** Reads a search newest first, page by page, until `limit` jobs (Infinity = all it may read). */
export async function searchJobs(
	context: JobibaContext,
	query: IDataObject,
	limit: number,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const found: IDataObject[] = [];
	const byCursor = await hasJobsKey(context);
	let next: IDataObject | null = {};
	while (next && found.length < limit) {
		// A page keeps its size to the end: page numbers count in pages of this size.
		const size = Math.min(100, limit);
		const answer: IDataObject = await jobsApi(context, {
			path: '',
			qs: { ...query, limit: size, ...next },
			itemIndex,
		});
		found.push(...((answer.jobs as IDataObject[] | undefined) ?? []));
		const meta = (answer.meta as IDataObject | undefined) ?? {};
		if (byCursor && meta.nextCursor) next = { cursor: meta.nextCursor };
		else if (!byCursor && meta.nextPage) next = { page: meta.nextPage };
		else next = null;
	}
	return Number.isFinite(limit) ? found.slice(0, limit) : found;
}
