import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export const SITE = 'https://jobiba.com';
export const HIRING_CREDENTIAL = 'jobibaHiringOAuth2Api';
export const JOBS_CREDENTIAL = 'jobibaJobsApi';
/** Names this package in Jobiba's own usage counts. */
const USER_AGENT = 'n8n-nodes-jobiba';

export type JobibaContext = IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions;

/** Drops the fields a person left empty: n8n sends "" for them. */
export function filled(input: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(input).filter(
			([, value]) =>
				value !== undefined &&
				value !== null &&
				value !== '' &&
				!(Array.isArray(value) && value.length === 0),
		),
	);
}

/** "Excel, Tally" and ["Excel", "Tally"] both become a clean list. */
export function toList(value: unknown): string[] {
	const parts = Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/);
	return parts.map((part) => String(part).trim()).filter(Boolean);
}

/** A number typed as text (an expression from a sheet) is still a number; empty or 0 stays unset. */
export function toAmount(value: unknown): number | undefined {
	const amount = Number(value);
	return Number.isFinite(amount) && amount > 0 ? amount : undefined;
}

/** n8n shows an error thrown by a node; anything else is wrapped so that it names the item. */
export function nodeError(context: IExecuteFunctions, error: unknown, itemIndex: number): Error {
	return error instanceof NodeApiError || error instanceof NodeOperationError
		? error
		: new NodeOperationError(context.getNode(), error as Error, { itemIndex });
}

interface Call {
	method?: IHttpRequestMethods;
	path: string;
	qs?: IDataObject;
	body?: IDataObject;
	credential?: string;
	itemIndex?: number;
}

/**
 * One request to Jobiba's REST API. When Jobiba refuses (the job limit of the plan,
 * missing pay on a job in India, a withdrawn application, a used-up daily allowance) it
 * says why in one sentence: that sentence is what the person reads in n8n.
 */
async function request(context: JobibaContext, call: Call): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method: call.method ?? 'GET',
		url: `${SITE}${call.path}`,
		headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
		json: true,
	};
	if (call.qs) options.qs = filled(call.qs);
	if (call.body) options.body = filled(call.body);

	try {
		return (
			call.credential
				? await context.helpers.httpRequestWithAuthentication.call(
						context,
						call.credential,
						options,
					)
				: await context.helpers.httpRequest(options)
		) as IDataObject;
	} catch (error) {
		throw withReason(
			new NodeApiError(context.getNode(), error as JsonObject, { itemIndex: call.itemIndex }),
			error,
		);
	}
}

/**
 * Puts Jobiba's own sentence, and where to read on, on the error when the answer carries
 * them. Set on the object: n8n keeps an error it has already made and ignores new wording.
 */
function withReason(shown: NodeApiError, error: unknown): NodeApiError {
	const failed = error as {
		response?: { data?: IDataObject };
		context?: { data?: IDataObject };
	};
	const data = failed?.response?.data ?? failed?.context?.data;
	if (typeof data?.error === 'string') {
		shown.message = data.error;
		shown.description =
			typeof data.upgradeUrl === 'string' ? `Plans that include it: ${data.upgradeUrl}` : null;
	}
	return shown;
}

/** The employer account's own jobs, applicants and leads. */
export const hiringApi = async (context: JobibaContext, call: Call) =>
	await request(context, {
		...call,
		path: `/api/v1/hiring/${call.path}`,
		credential: HIRING_CREDENTIAL,
	});

/** Pay listed in job ads, and public company facts. The API key is optional here too. */
export const marketApi = async (context: JobibaContext, call: Call) =>
	await request(context, {
		...call,
		path: `/api/v1/market/${call.path}`,
		credential: (await hasJobsKey(context)) ? JOBS_CREDENTIAL : undefined,
	});

/** The public jobs API. The API key is optional: without one the free daily allowance applies. */
export const jobsApi = async (context: JobibaContext, call: Call) =>
	await request(context, {
		...call,
		path: `/api/v1/jobs${call.path}`,
		credential: (await hasJobsKey(context)) ? JOBS_CREDENTIAL : undefined,
	});

/** The node asks for the key by its Authentication field; the trigger takes one when it is set. */
export async function hasJobsKey(context: JobibaContext): Promise<boolean> {
	const { credentials, parameters } = context.getNode();
	if (parameters?.authentication === 'none' || !credentials?.[JOBS_CREDENTIAL]) return false;
	const credential = await context.getCredentials<{ apiKey?: string }>(JOBS_CREDENTIAL);
	return Boolean(credential.apiKey);
}
