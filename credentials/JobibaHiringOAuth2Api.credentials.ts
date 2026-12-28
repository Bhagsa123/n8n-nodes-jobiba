import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * Sign-in to a Jobiba employer account. n8n registers itself with Jobiba, so the
 * person sees only a "Connect" button: no client ID and no secret to copy.
 */
export class JobibaHiringOAuth2Api implements ICredentialType {
	name = 'jobibaHiringOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Jobiba Hiring OAuth2 API';

	icon: Icon = { light: 'file:../icons/jobiba.svg', dark: 'file:../icons/jobiba.dark.svg' };

	documentationUrl = 'https://jobiba.com/developers/n8n-integration';

	properties: INodeProperties[] = [
		{
			displayName: 'Use Dynamic Client Registration',
			name: 'useDynamicClientRegistration',
			type: 'hidden',
			default: true,
		},
		{
			displayName: 'Server URL',
			name: 'serverUrl',
			type: 'hidden',
			default: 'https://jobiba.com/mcp/hiring',
		},
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'pkce',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'hidden',
			default: 'jobs:read employer:jobs:read employer:jobs:write',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'body',
		},
	];
}
