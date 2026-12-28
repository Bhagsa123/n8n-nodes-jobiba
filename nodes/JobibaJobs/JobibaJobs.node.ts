import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { JOBS_CREDENTIAL, jobsApi, marketApi, nodeError } from '../shared/connector';
import { JOB_FILTERS, jobQuery, searchJobs } from '../shared/jobSearch';

export class JobibaJobs implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Jobiba AI Job Search',
		name: 'jobibaJobs',
		icon: { light: 'file:../../icons/jobiba.svg', dark: 'file:../../icons/jobiba.dark.svg' },
		group: ['input'],
		version: [1],
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
			'Search live job ads by title, place, pay and level, and read the pay listed for a role',
		defaults: { name: 'Jobiba AI Job Search' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: JOBS_CREDENTIAL, required: false }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Company', value: 'company' },
					{ name: 'Job', value: 'job' },
					{ name: 'Salary', value: 'salary' },
				],
				default: 'job',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['job'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get one job ad with its full description',
						action: 'Get a job ad with its description',
					},
					{
						name: 'Search',
						value: 'search',
						description: 'Search live job ads, newest first',
						action: 'Search live job ads',
					},
				],
				default: 'search',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['salary'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description:
							'Get the pay listed in job ads for a role: median and range, with the number of ads behind it',
						action: 'Get the pay listed for a role',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['company'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						description:
							'Get a company: industry, website, open jobs and whether its page is verified',
						action: 'Get a company and its open jobs count',
					},
				],
				default: 'get',
			},

			// Job: search
			{
				displayName:
					'Works without a credential. A free API key raises the daily allowance, which callers without a key share per network address.',
				name: 'keyNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Job Title',
				name: 'keyword',
				type: 'string',
				default: '',
				placeholder: 'e.g. Data Analyst',
				description: 'Words the job title holds. Leave empty for every title.',
				displayOptions: { show: { resource: ['job'], operation: ['search'] } },
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['job'], operation: ['search'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['job'], operation: ['search'], returnAll: [false] } },
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['job'], operation: ['search'] } },
				options: [
					...JOB_FILTERS.slice(0, 4),
					{
						displayName: 'Listed After',
						name: 'listedAfter',
						type: 'dateTime',
						default: '',
						description: 'Only jobs that came onto Jobiba at or after this time',
					},
					...JOB_FILTERS.slice(4),
				],
			},

			// Job: get
			{
				displayName: 'Job Slug or Link',
				name: 'slug',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. {{ $json.slug }}',
				description: 'The slug from a search result, or the link of the job on Jobiba',
				displayOptions: { show: { resource: ['job'], operation: ['get'] } },
			},

			// Salary: get
			{
				displayName: 'Role',
				name: 'role',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. Accountant',
				description: 'Job title to read the pay for',
				displayOptions: { show: { resource: ['salary'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['salary'] } },
				options: [
					{
						displayName: 'Country or City',
						name: 'place',
						type: 'string',
						default: '',
						placeholder: 'e.g. India',
						description: 'Leave empty to read pay from every place',
					},
					{
						displayName: 'Experience Level',
						name: 'experienceLevel',
						type: 'options',
						default: 'ENTRY_LEVEL',
						options: [
							{ name: 'Director', value: 'DIRECTOR' },
							{ name: 'Entry Level', value: 'ENTRY_LEVEL' },
							{ name: 'Executive', value: 'EXECUTIVE' },
							{ name: 'Mid Level', value: 'MID_LEVEL' },
							{ name: 'Senior Level', value: 'SENIOR_LEVEL' },
						],
					},
				],
			},

			// Company: get
			{
				displayName: 'Company Name',
				name: 'companyName',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. Infosys',
				displayOptions: { show: { resource: ['company'] } },
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const rows = await runJobs(this, i);
				out.push(...rows.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) throw nodeError(this, error, i);
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}

async function runJobs(context: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const resource = context.getNodeParameter('resource', i) as string;
	const operation = context.getNodeParameter('operation', i) as string;
	const text = (name: string) => String(context.getNodeParameter(name, i, '') ?? '').trim();

	if (resource === 'job' && operation === 'search') {
		const all = context.getNodeParameter('returnAll', i, false) as boolean;
		const limit = all ? Infinity : (context.getNodeParameter('limit', i, 50) as number);
		const filters = context.getNodeParameter('filters', i, {}) as IDataObject;
		return await searchJobs(context, jobQuery(text('keyword'), filters), limit, i);
	}

	if (resource === 'job') {
		// "https://jobiba.com/job/some-slug?x=1" and "some-slug" both name the job.
		const slug = text('slug').split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '';
		return [await jobsApi(context, { path: `/${encodeURIComponent(slug)}`, itemIndex: i })];
	}

	if (resource === 'salary') {
		const more = context.getNodeParameter('additionalFields', i, {}) as IDataObject;
		const data = await marketApi(context, {
			path: 'salary',
			qs: { role: text('role'), location: more.place, experienceLevel: more.experienceLevel },
			itemIndex: i,
		});
		const market = data.market as IDataObject | undefined;
		// Too few ads for an honest figure: no item, never a guess.
		if (!data.available || !market) return [];
		return [
			{
				role: data.role,
				location: data.location ?? null,
				currency: market.currency,
				period: market.period,
				median: market.median,
				p10: market.p10,
				p25: market.p25,
				p75: market.p75,
				p90: market.p90,
				adsCounted: market.sampleSize,
				liveJobs: market.liveJobCount,
				confidence: market.confidence,
				updatedAt: market.updatedAt,
				reportUrl: data.reportUrl ?? null,
			},
		];
	}

	const data = await marketApi(context, {
		path: 'company',
		qs: { company: text('companyName') },
		itemIndex: i,
	});
	const company = data.company as IDataObject | undefined;
	if (!data.found || !company) return [];
	return [
		{
			name: company.name,
			verified: Boolean(company.verified),
			industry: company.industry ?? null,
			website: company.website ?? null,
			openJobs: (data.openJobs as IDataObject | undefined)?.total ?? 0,
			url: company.url ?? null,
		},
	];
}
