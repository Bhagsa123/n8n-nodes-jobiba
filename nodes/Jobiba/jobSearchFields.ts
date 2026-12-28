import type { INodeProperties } from 'n8n-workflow';

import { JOB_FILTERS } from '../shared/jobSearch';

/** Public data: live job ads, the pay they list, companies. Sign-in: none, or an API key. */
export const jobSearchFields: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['jobSearch'] } },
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
				description: 'Get a company: industry, website, open jobs and whether its page is verified',
				action: 'Get a company and its open jobs count',
			},
		],
		default: 'get',
	},

	// Job: search
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['jobSearch'], operation: ['search'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['jobSearch'], operation: ['search'], returnAll: [false] },
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: { keyword: '' },
		displayOptions: { show: { resource: ['jobSearch'], operation: ['search'] } },
		options: [
			...JOB_FILTERS.slice(0, 5),
			{
				displayName: 'Listed After',
				name: 'listedAfter',
				type: 'dateTime',
				default: '',
				description: 'Only jobs that came onto Jobiba at or after this time',
			},
			...JOB_FILTERS.slice(5),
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
		displayOptions: { show: { resource: ['jobSearch'], operation: ['get'] } },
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
];
