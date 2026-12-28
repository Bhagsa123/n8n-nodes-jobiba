import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { HIRING_CREDENTIAL, JOBS_CREDENTIAL, nodeError } from '../shared/connector';
import { searchMyApplicants, searchMyJobs } from '../shared/hiring';
import { runHiring } from './hiring';
import { hiringFields } from './hiringFields';
import { runJobSearch } from './jobSearch';
import { jobSearchFields } from './jobSearchFields';

/** Public data; every other resource belongs to the employer account. */
const PUBLIC = ['company', 'jobSearch', 'salary'];

export class Jobiba implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Jobiba',
		name: 'jobiba',
		icon: { light: 'file:../../icons/jobiba.svg', dark: 'file:../../icons/jobiba.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
			'Search live job ads and pay data, post jobs, track applicants, move hiring stages and add leads',
		defaults: { name: 'Jobiba' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: HIRING_CREDENTIAL,
				required: true,
				displayOptions: { show: { resource: ['account', 'applicant', 'job', 'lead'] } },
			},
			{
				name: JOBS_CREDENTIAL,
				required: true,
				displayOptions: {
					show: { resource: ['company', 'jobSearch', 'salary'], authentication: ['apiKey'] },
				},
			},
		],
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['company', 'jobSearch', 'salary'] } },
				options: [
					{
						name: 'API Key',
						value: 'apiKey',
						description: 'A free key raises the daily allowance and counts it for your account',
					},
					{
						name: 'None',
						value: 'none',
						description: 'The free daily allowance, shared by everyone on your network address',
					},
				],
				default: 'none',
			},
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Account',
						value: 'account',
						description: 'Hiring summary of your employer account',
					},
					{
						name: 'Applicant',
						value: 'applicant',
						description: 'People who applied to your jobs',
					},
					{
						name: 'Company',
						value: 'company',
						description: 'Public facts about an employer',
					},
					{
						name: 'Job',
						value: 'job',
						description: 'The jobs you post on Jobiba',
					},
					{
						name: 'Job Search',
						value: 'jobSearch',
						description: 'Live job ads of every employer',
					},
					{
						name: 'Lead',
						value: 'lead',
						description: 'People you invite to apply to your jobs',
					},
					{
						name: 'Salary',
						value: 'salary',
						description: 'Pay listed in job ads for a role',
					},
				],
				default: 'jobSearch',
			},
			...jobSearchFields,
			...hiringFields,
		],
	};

	methods = { listSearch: { searchMyJobs, searchMyApplicants } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const rows = PUBLIC.includes(resource)
					? await runJobSearch(this, i)
					: await runHiring(this, i);
				out.push(...rows.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) throw nodeError(this, error, i);
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}
