import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

/** Optional key for the public jobs API: a higher daily allowance than calls without one. */
export class JobibaJobsApi implements ICredentialType {
	name = 'jobibaJobsApi';

	displayName = 'Jobiba Jobs API';

	icon: Icon = { light: 'file:../icons/jobiba.svg', dark: 'file:../icons/jobiba.dark.svg' };

	documentationUrl = 'https://jobiba.com/developers/n8n-integration';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Free key from <a href="https://jobiba.com/job-feeds/api" target="_blank">jobiba.com/job-feeds/api</a>. It starts with jbk_.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://jobiba.com',
			url: '/api/v1/jobs',
			qs: { limit: 1 },
		},
	};
}
