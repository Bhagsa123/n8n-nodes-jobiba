import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';

import { jobsApi, marketApi } from '../shared/connector';
import { jobQuery, searchJobs } from '../shared/jobSearch';

/** Company, Job Search and Salary: one item in, its rows out. */
export async function runJobSearch(context: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const resource = context.getNodeParameter('resource', i) as string;
	const operation = context.getNodeParameter('operation', i) as string;
	const text = (name: string) => String(context.getNodeParameter(name, i, '') ?? '').trim();

	if (resource === 'jobSearch' && operation === 'search') {
		const all = context.getNodeParameter('returnAll', i, false) as boolean;
		const limit = all ? Infinity : (context.getNodeParameter('limit', i, 50) as number);
		const filters = context.getNodeParameter('filters', i, {}) as IDataObject;
		return await searchJobs(context, jobQuery(filters), limit, i);
	}

	if (resource === 'jobSearch') {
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
