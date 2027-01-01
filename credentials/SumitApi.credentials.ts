import type {
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	IDataObject,
	IHttpRequestOptions,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class SumitApi implements ICredentialType {
	name = 'sumitApi';

	displayName = 'Sumit API';

	icon: Icon = { light: 'file:../icons/sumit.png', dark: 'file:../icons/sumit.png' };

	documentationUrl = 'https://github.com/achiya-automation/n8n-nodes-sumit#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Company ID',
			name: 'companyId',
			type: 'number',
			default: 0,
			required: true,
			description: 'The ID of your organization, shown next to the API key in Sumit',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'The private API key of your organization',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.sumit.co.il',
			required: true,
			description: 'The address of the Sumit API. Keep the default unless Sumit gave you another.',
		},
	];

	/**
	 * Sumit authenticates with a `Credentials` object inside the JSON body of every
	 * request. It is added here, so the nodes never handle the API key themselves.
	 */
	async authenticate(
		credentials: ICredentialDataDecryptedObject,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		requestOptions.body = {
			Credentials: {
				CompanyID: Number(credentials.companyId),
				APIKey: credentials.apiKey,
			},
			...((requestOptions.body as IDataObject | undefined) ?? {}),
		};

		return requestOptions;
	}

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/accounting/general/getvatrate/',
			method: 'POST',
			headers: { 'Content-Language': 'en' },
			body: { Date: '={{new Date().toISOString()}}' },
		},
		// Sumit answers with HTTP 200 even when the credentials are rejected, and reports it in `Status`
		rules: [
			{
				type: 'responseSuccessBody',
				properties: {
					key: 'Status',
					value: 1,
					message: 'Sumit rejected these credentials. Check the Company ID and the API Key.',
				},
			},
			{
				type: 'responseSuccessBody',
				properties: {
					key: 'Status',
					value: 2,
					message: 'Sumit could not check these credentials. Try again in a few minutes.',
				},
			},
		],
	};
}
