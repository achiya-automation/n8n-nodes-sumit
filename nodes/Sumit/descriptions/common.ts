import type { IDisplayOptions, INodeProperties, INodePropertyOptions } from 'n8n-workflow';

/** Shows a parameter for the given operations, optionally only in one version of the node. */
export function showFor(resource: string, operation: string[], version?: 1 | 2): IDisplayOptions {
	return {
		show: {
			resource: [resource],
			operation,
			...(version ? { '@version': [version] } : {}),
		},
	};
}

/** The `Return All`, `Limit` and `Simplify` controls of a `Get Many` operation. */
export function listControls(
	resource: string,
	operation: string,
	{ simplify }: { simplify: boolean },
): INodeProperties[] {
	const controls: INodeProperties[] = [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			displayOptions: showFor(resource, [operation], 2),
			default: false,
			description: 'Whether to return all results or only up to a given limit',
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1 },
			displayOptions: {
				show: {
					resource: [resource],
					operation: [operation],
					returnAll: [false],
					'@version': [2],
				},
			},
			default: 50,
			description: 'Max number of results to return',
		},
	];

	return simplify ? [...controls, simplifyControl(resource, [operation])] : controls;
}

export function simplifyControl(resource: string, operation: string[]): INodeProperties {
	return {
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		displayOptions: showFor(resource, operation, 2),
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
	};
}

export const currencyOptions: INodePropertyOptions[] = [
	{ name: 'Australian Dollar (AUD)', value: 'AUD' },
	{ name: 'British Pound (GBP)', value: 'GBP' },
	{ name: 'Canadian Dollar (CAD)', value: 'CAD' },
	{ name: 'Euro (EUR)', value: 'EUR' },
	{ name: 'Israeli Shekel (ILS)', value: 'ILS' },
	{ name: 'Japanese Yen (JPY)', value: 'JPY' },
	{ name: 'Swiss Franc (CHF)', value: 'CHF' },
	{ name: 'US Dollar (USD)', value: 'USD' },
];

export const languageOptions: INodePropertyOptions[] = [
	{ name: 'Arabic', value: 2 },
	{ name: 'English', value: 1 },
	{ name: 'Hebrew', value: 0 },
	{ name: 'Spanish', value: 3 },
];

export const roleOptions: INodePropertyOptions[] = [
	{ name: 'Accountant', value: 'Accountant' },
	{ name: 'Manager', value: 'Manager' },
	{ name: 'Owner', value: 'Owner' },
	{ name: 'Read Only', value: 'ReadOnly' },
	{ name: 'Shared', value: 'Shared' },
];

/** The fields that find an existing customer in Sumit, or describe a new one. */
export const customerValues: INodeProperties[] = [
	{
		displayName: 'Search Mode',
		name: 'SearchMode',
		type: 'options',
		options: [
			{
				name: 'Automatic',
				value: 0,
				description: 'Look for a customer that matches the details, or create one',
			},
			{ name: 'By Company Number', value: 4 },
			{ name: 'By Email', value: 6 },
			{ name: 'By External Identifier', value: 2 },
			{ name: 'By Name', value: 3 },
			{
				name: 'None',
				value: 1,
				description: 'Do not search. Create a customer unless a customer ID is given.',
			},
		],
		default: 0,
		description: 'How to find the customer in Sumit',
	},
	{
		displayName: 'Name',
		name: 'Name',
		type: 'string',
		default: '',
		placeholder: 'e.g. Nathan Smith',
		description: 'The name of the customer',
	},
	{
		displayName: 'Email',
		name: 'EmailAddress',
		type: 'string',
		default: '',
		placeholder: 'e.g. nathan@example.com',
		description: 'The email address of the customer',
	},
	{
		displayName: 'Customer ID',
		name: 'ID',
		type: 'number',
		default: 0,
		description: 'The Sumit ID of an existing customer. Leave 0 to search by the other fields.',
	},
	{
		displayName: 'External Identifier',
		name: 'ExternalIdentifier',
		type: 'string',
		default: '',
		description: 'The ID of the customer in your own system',
	},
	{
		displayName: 'Company Number',
		name: 'CompanyNumber',
		type: 'string',
		default: '',
		description: 'The registration number of the company, or the ID number of a person',
	},
];
