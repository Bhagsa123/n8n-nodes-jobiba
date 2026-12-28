import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { JOBS_CREDENTIAL } from '../shared/connector';
import { JOB_FILTERS, jobQuery, searchJobs } from '../shared/jobSearch';
import { newRows } from '../shared/polling';

/** Jobs read at each check. One trigger, every 10 minutes, stays inside the allowance without a key. */
const WINDOW = 25;
const EVERY_MINUTES = 10;

export class JobibaJobsTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Jobiba AI Job Search Trigger',
		name: 'jobibaJobsTrigger',
		icon: { light: 'file:../../icons/jobiba.svg', dark: 'file:../../icons/jobiba.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{ $parameter["keyword"] || "every new job" }}',
		description: 'Starts the workflow when a new job matches your search',
		defaults: { name: 'Jobiba AI Job Search Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: undefined,
		credentials: [{ name: JOBS_CREDENTIAL, required: false }],
		properties: [
			{
				displayName:
					'New jobs are checked at most every 10 minutes. Works without a credential for one search; add a free API key for more searches, or on n8n Cloud, where many people share one network address.',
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
						name: 'New Job Matching a Search',
						value: 'newJob',
						description: 'A job that matches your search is listed on Jobiba',
						action: 'On new job matching a search',
					},
				],
				default: 'newJob',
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
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: JOB_FILTERS,
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const keyword = String(this.getNodeParameter('keyword', '') ?? '');
		const query = jobQuery(keyword, this.getNodeParameter('filters', {}) as IDataObject);

		const rows = await newRows(
			this,
			{ about: query, everyMinutes: EVERY_MINUTES },
			async (memory) => {
				let jobs = await searchJobs(this, query, WINDOW);
				const seen = new Set((memory.seen as string[] | undefined) ?? []);
				// More new jobs than one check reads: read on, to a sensible end.
				if (
					seen.size > 0 &&
					jobs.length === WINDOW &&
					jobs.every((job) => !seen.has(job.id as string))
				) {
					jobs = await searchJobs(this, query, WINDOW * 4);
				}
				// When a job closes, an older one takes its place in the window. It is not new:
				// nothing listed before the first window began is ever sent.
				if (memory.from === undefined) {
					memory.from = jobs.length === WINDOW ? (jobs[jobs.length - 1].createdAt as string) : '';
				}
				const from = memory.from ? Date.parse(memory.from as string) : 0;
				return jobs
					.filter((job) => Date.parse(job.createdAt as string) >= from)
					.map((job) => ({ key: job.id as string, json: job }));
			},
		);
		return rows ? [this.helpers.returnJsonArray(rows)] : null;
	}
}
