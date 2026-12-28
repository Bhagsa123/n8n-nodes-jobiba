import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { HIRING_CREDENTIAL, hiringApi, nodeError, toAmount, toList } from '../shared/connector';
import {
	idOf,
	jobRow,
	leadRow,
	listApplicants,
	listJobs,
	rankApplicants,
	searchMyApplicants,
	searchMyJobs,
} from '../shared/hiring';
import { hiringFields } from './fields';

export class JobibaHiring implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Jobiba Hiring',
		name: 'jobibaHiring',
		icon: { light: 'file:../../icons/jobiba.svg', dark: 'file:../../icons/jobiba.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
			'Post jobs, track applicants, move hiring stages and add leads in your employer account',
		defaults: { name: 'Jobiba Hiring' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: HIRING_CREDENTIAL, required: true }],
		properties: hiringFields,
	};

	methods = { listSearch: { searchMyJobs, searchMyApplicants } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const rows = await runHiring(this, i);
				out.push(...rows.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (!this.continueOnFail()) throw nodeError(this, error, i);
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}

const pay = (fields: IDataObject): IDataObject => ({
	salaryMin: toAmount(fields.payMin),
	salaryMax: toAmount(fields.payMax),
	salaryCurrency: fields.payCurrency,
	salaryPeriod: fields.payPeriod,
});

const jobArgs = (fields: IDataObject): IDataObject => ({
	title: fields.title,
	description: fields.description,
	location: fields.location,
	jobType: fields.jobType,
	remoteType: fields.workMode,
	experienceLevel: fields.experienceLevel,
	...pay(fields),
	skills: toList(fields.skills),
	applyUrl: fields.applyUrl,
	officeAddress: fields.officeAddress,
	postalCode: fields.postalCode,
});

const review = (data: IDataObject): IDataObject => {
	const checks = (data.checks as IDataObject[] | undefined) ?? [];
	const market = data.benchmark as IDataObject | null | undefined;
	return {
		score: data.score,
		wordCount: data.wordCount,
		passed: checks.filter((check) => check.ok).map((check) => check.label as string),
		toFix: checks.filter((check) => !check.ok).map((check) => (check.tip ?? check.label) as string),
		payPosition: market?.position ?? null,
		marketMedian: market?.marketMedian ?? null,
		marketCurrency: market?.currency ?? null,
	};
};

const moved = (data: IDataObject): IDataObject => {
	const applicant = data.application as IDataObject;
	const job = data.job as IDataObject;
	return {
		id: applicant.id,
		name: applicant.name,
		stage: applicant.status,
		previousStage: applicant.previousStatus,
		unchanged: Boolean(applicant.unchanged),
		noteAdded: Boolean(applicant.noteAdded),
		jobId: job.id,
		jobTitle: job.title,
	};
};

const jobPath = (context: IExecuteFunctions, i: number): string =>
	`jobs/${encodeURIComponent(idOf(context, 'jobId', i))}`;

async function runHiring(context: IExecuteFunctions, i: number): Promise<IDataObject[]> {
	const text = (name: string) => String(context.getNodeParameter(name, i, '') ?? '').trim();
	const fields = (name: string) => context.getNodeParameter(name, i, {}) as IDataObject;
	const number = (name: string, otherwise: number) =>
		Number(context.getNodeParameter(name, i, otherwise));
	const action = `${text('resource')}.${text('operation')}`;

	switch (action) {
		case 'job.post': {
			const extra = fields('additionalFields');
			const data = await hiringApi(context, {
				method: 'POST',
				path: 'jobs',
				itemIndex: i,
				body: {
					...jobArgs({
						...extra,
						title: text('title'),
						description: text('description'),
						location: text('location'),
					}),
					city: extra.city,
					state: extra.state,
					country: extra.country,
					expiresAt: extra.expiresAt,
					reference: extra.reference,
					client: extra.client,
				},
			});
			const job = data.job as IDataObject;
			return [
				{
					id: job.id,
					title: job.title,
					url: job.url,
					company: job.companyName,
					client: job.client ?? null,
					alreadyPosted: Boolean(data.existing),
				},
			];
		}
		case 'job.update': {
			const data = await hiringApi(context, {
				method: 'PATCH',
				path: jobPath(context, i),
				body: jobArgs(fields('updateFields')),
				itemIndex: i,
			});
			const job = data.job as IDataObject;
			return [{ id: job.id, title: job.title, url: job.url, changed: data.changed }];
		}
		case 'job.close':
		case 'job.reopen':
		case 'job.extend': {
			const operation = text('operation');
			const data = await hiringApi(context, {
				method: 'POST',
				path: `${jobPath(context, i)}/status`,
				body: {
					action: operation,
					days: operation === 'close' ? undefined : number('days', 30),
				},
				itemIndex: i,
			});
			const job = data.job as IDataObject;
			return [{ id: job.id, title: job.title, open: job.open, expiresAt: job.expiresAt ?? null }];
		}
		case 'job.getAll':
			return (await listJobs(context, text('status'), number('limit', 50), i)).map(jobRow);
		case 'job.draft': {
			const brief = fields('brief');
			const data = await hiringApi(context, {
				method: 'POST',
				path: 'job-drafts',
				itemIndex: i,
				body: {
					role: text('role'),
					level: brief.level,
					location: brief.location,
					workMode: brief.workMode,
					mustHaves: toList(brief.mustHaves),
					niceToHaves: toList(brief.niceToHaves),
					benefits: toList(brief.benefits),
					aboutTeam: brief.aboutTeam,
					...pay(brief),
				},
			});
			const draft = data.draft as IDataObject;
			return [
				{
					title: draft.title,
					description: draft.description,
					skills: draft.skills ?? [],
					// false = Jobiba's plain template was used because no AI model answered.
					writtenByAi: Boolean(data.aiAvailable),
					...review((data.review as IDataObject | undefined) ?? {}),
				},
			];
		}
		case 'job.score': {
			const extra = fields('additionalFields');
			const data = await hiringApi(context, {
				method: 'POST',
				path: 'job-scores',
				itemIndex: i,
				body:
					text('scoreSource') === 'job'
						? { jobId: idOf(context, 'jobId', i) }
						: {
								title: text('title'),
								description: text('description'),
								location: extra.location,
								salaryMin: toAmount(extra.payMin),
								salaryMax: toAmount(extra.payMax),
								salaryCurrency: extra.payCurrency,
								skills: toList(extra.skills),
							},
			});
			return [{ title: data.title, ...review(data) }];
		}
		case 'job.getHealth': {
			const data = await hiringApi(context, {
				path: `${jobPath(context, i)}/health`,
				itemIndex: i,
			});
			const job = data.job as IDataObject;
			const findings = data.findings as Array<{
				level: string;
				title: string;
				text: string;
				points?: string[];
			}>;
			const kind = (level: string) =>
				level === 'fix' ? 'To fix' : level === 'ok' ? 'Fine' : 'To know';
			return [
				{
					id: job.id,
					title: job.title,
					open: job.open,
					headline: data.headline,
					toFix: data.toFix,
					toFixTitles: findings.filter((f) => f.level === 'fix').map((f) => f.title),
					// One block of text, ready for an email or a chat message.
					details: findings
						.map((f) => [`${kind(f.level)}: ${f.title}. ${f.text}`, ...(f.points ?? [])].join(' '))
						.join('\n\n'),
					payLabel: data.payLabel,
					matchingAlerts: data.matchingAlerts,
					matchingAlertsInCity: data.matchingAlertsInCity,
					applicants: data.applicants,
					leadsNotApplied: data.leadsNotApplied,
					jobUrl: job.url,
					healthUrl: data.healthUrl,
				},
			];
		}
		case 'applicant.getAll': {
			const filters = fields('filters');
			const rows = await listApplicants(
				context,
				{
					jobId: idOf(context, 'jobId', i),
					status: filters.stage,
					email: filters.email,
					limit: number('limit', 50),
				},
				i,
			);
			return filters.withdrawn ? rows : rows.filter((row) => !row.withdrawn);
		}
		case 'applicant.getTop': {
			const least = number('minScore', 0);
			const rows = await rankApplicants(context, idOf(context, 'jobId', i), number('limit', 50), i);
			return rows.filter((row) => (row.score as number) >= least);
		}
		case 'applicant.move':
		case 'applicant.addNote':
			return [
				moved(
					await hiringApi(context, {
						method: 'PATCH',
						path: `applicants/${encodeURIComponent(idOf(context, 'applicationId', i))}`,
						body: {
							status: action === 'applicant.move' ? text('stage') : undefined,
							note: text('note'),
						},
						itemIndex: i,
					}),
				),
			];
		case 'lead.add': {
			const extra = fields('additionalFields');
			const data = await hiringApi(context, {
				method: 'POST',
				path: 'leads',
				itemIndex: i,
				body: {
					jobId: idOf(context, 'jobId', i),
					email: text('email'),
					name: extra.name,
					phone: extra.phone,
					source: extra.source,
					note: extra.note,
					consent: extra.consent,
				},
			});
			return [{ ...leadRow(data.lead as IDataObject), created: data.created }];
		}
		case 'lead.getAll': {
			const who = text('who');
			const data = await hiringApi(context, {
				path: 'leads',
				itemIndex: i,
				qs: {
					jobId: idOf(context, 'jobId', i),
					applied: who === 'all' ? undefined : who === 'applied',
					limit: number('limit', 50),
				},
			});
			return (data.leads as IDataObject[]).map(leadRow);
		}
		case 'account.getSummary': {
			const data = await hiringApi(context, { path: 'summary', itemIndex: i });
			const part = (name: string) => (data[name] as IDataObject | undefined) ?? {};
			const byStage = (part('applications').byStatus as IDataObject | undefined) ?? {};
			const top = ((data.topJobs as IDataObject[] | undefined) ?? [])[0] ?? {};
			return [
				{
					company: part('company').name,
					plan: part('plan').slug,
					openJobs: part('jobs').active,
					totalJobs: part('jobs').total,
					jobLimit: part('jobs').maxActive ?? null,
					applicants: part('applications').total,
					applied: byStage.APPLIED ?? 0,
					screening: byStage.SCREENING ?? 0,
					interview: byStage.INTERVIEW ?? 0,
					offered: byStage.OFFERED ?? 0,
					hired: byStage.HIRED ?? 0,
					rejected: byStage.REJECTED ?? 0,
					withdrawn: byStage.WITHDRAWN ?? 0,
					views30Days: part('last30Days').impressions,
					clicks30Days: part('last30Days').clicks,
					applyClicks30Days: part('last30Days').applyClicks,
					topJobTitle: top.title ?? null,
					topJobApplicants: top.applications ?? 0,
					topJobUrl: top.url ?? null,
					dashboardUrl: data.dashboardUrl,
				},
			];
		}
		default:
			throw new NodeOperationError(context.getNode(), `Unknown operation: ${action}`, {
				itemIndex: i,
			});
	}
}
