import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { customerLocator } from '../../shared/GenericFunctions';
import { listControls, showFor, simplifyControl } from './common';

const addressField: INodeProperties = {
	displayName: 'Address',
	name: 'Address',
	type: 'string',
	default: '',
	description: 'The street and house number',
};
const cityField: INodeProperties = {
	displayName: 'City',
	name: 'City',
	type: 'string',
	default: '',
};
const companyNumberField: INodeProperties = {
	displayName: 'Company Number',
	name: 'CompanyNumber',
	type: 'string',
	default: '',
	description: 'The registration number of the company, or the ID number of a person',
};
const emailField: INodeProperties = {
	displayName: 'Email',
	name: 'EmailAddress',
	type: 'string',
	placeholder: 'e.g. nathan@example.com',
	default: '',
};
const externalIdentifierField: INodeProperties = {
	displayName: 'External Identifier',
	name: 'ExternalIdentifier',
	type: 'string',
	default: '',
	description: 'The ID of the customer in your own system',
};
const folderField: INodeProperties = {
	displayName: 'Folder',
	name: 'Folder',
	type: 'string',
	default: '',
	description: 'The name or the ID of the customers folder in Sumit',
};
const noVatField: INodeProperties = {
	displayName: 'No VAT',
	name: 'NoVAT',
	type: 'boolean',
	default: false,
	description: 'Whether the customer is exempt from VAT',
};
const phoneField: INodeProperties = {
	displayName: 'Phone',
	name: 'Phone',
	type: 'string',
	placeholder: 'e.g. 050-0000000',
	default: '',
};
const zipCodeField: INodeProperties = {
	displayName: 'Zip Code',
	name: 'ZipCode',
	type: 'string',
	default: '',
};

const customerOperations: INodePropertyOptions[] = [
	{
		name: 'Create',
		value: 'create',
		description: 'Create a new customer',
		action: 'Create customer',
	},
	{
		name: 'Create Remark',
		value: 'createRemark',
		description: 'Add a remark to the page of a customer',
		action: 'Create customer remark',
	},
	{
		name: 'Get',
		value: 'get',
		description: 'Retrieve a customer by ID',
		action: 'Get customer',
	},
	{
		name: 'Get Details URL',
		value: 'getDetailsUrl',
		description: 'Retrieve a link to the page of a customer in Sumit',
		action: 'Get customer details URL',
	},
	{
		name: 'Get Many',
		value: 'getAll',
		description: 'Retrieve a list of customers',
		action: 'Get many customers',
	},
	{
		name: 'Update',
		value: 'update',
		description: 'Update the details of a customer',
		action: 'Update customer',
	},
];

export const customerDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['customer'], '@version': [2] } },
		options: customerOperations,
		default: 'create',
	},

	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['customer'], '@version': [1] } },
		options: customerOperations.filter(({ value }) => value !== 'get' && value !== 'getAll'),
		default: 'create',
	},

	// The customer to work on
	{
		...customerLocator,
		displayOptions: showFor('customer', ['get', 'update', 'getDetailsUrl', 'createRemark'], 2),
	},
	{
		displayName: 'Customer ID',
		name: 'customerId',
		type: 'number',
		displayOptions: showFor('customer', ['getDetailsUrl', 'createRemark'], 1),
		default: 0,
		required: true,
		description: 'The Sumit ID of the customer',
	},

	// create, and update in version 1
	{
		displayName: 'Name',
		name: 'customerName',
		type: 'string',
		displayOptions: showFor('customer', ['create']),
		default: '',
		required: true,
		placeholder: 'e.g. Nathan Smith',
		description: 'The name of the customer',
	},
	{
		displayName: 'Name',
		name: 'customerName',
		type: 'string',
		displayOptions: showFor('customer', ['update'], 1),
		default: '',
		required: true,
		placeholder: 'e.g. Nathan Smith',
		description: 'The name of the customer',
	},
	{
		displayName: 'Email',
		name: 'customerEmail',
		type: 'string',
		placeholder: 'e.g. nathan@example.com',
		displayOptions: showFor('customer', ['create', 'update'], 1),
		default: '',
		description: 'The email address of the customer',
	},
	{
		displayName: 'Phone',
		name: 'customerPhone',
		type: 'string',
		displayOptions: showFor('customer', ['create', 'update'], 1),
		default: '',
		description: 'The phone number of the customer',
	},
	{
		displayName: 'Company Number',
		name: 'companyNumber',
		type: 'string',
		displayOptions: showFor('customer', ['create', 'update'], 1),
		default: '',
		description: 'The registration number of the company, or the ID number of a person',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('customer', ['create', 'update'], 1),
		options: [
			addressField,
			cityField,
			{
				displayName: 'Customer ID',
				name: 'ID',
				type: 'number',
				default: 0,
				description: 'The Sumit ID of the customer to update',
			},
			externalIdentifierField,
			folderField,
			noVatField,
			zipCodeField,
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('customer', ['create'], 2),
		options: [
			addressField,
			cityField,
			companyNumberField,
			emailField,
			externalIdentifierField,
			folderField,
			noVatField,
			phoneField,
			{
				displayName: 'Search Mode',
				name: 'SearchMode',
				type: 'options',
				options: [
					{
						name: 'Automatic',
						value: 0,
						description: 'Use a customer that matches the details, or create one',
					},
					{ name: 'By Company Number', value: 4 },
					{ name: 'By Email', value: 6 },
					{ name: 'By External Identifier', value: 2 },
					{ name: 'By Name', value: 3 },
					{ name: 'By Phone', value: 5 },
					{ name: 'None', value: 1, description: 'Always create a new customer' },
				],
				default: 0,
				description: 'How to check whether the customer exists, before a new one is created',
			},
			zipCodeField,
		],
	},

	// update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('customer', ['update'], 2),
		options: [
			addressField,
			cityField,
			companyNumberField,
			emailField,
			externalIdentifierField,
			folderField,
			{
				displayName: 'Name',
				name: 'Name',
				type: 'string',
				default: '',
				placeholder: 'e.g. Nathan Smith',
			},
			noVatField,
			phoneField,
			zipCodeField,
		],
	},

	// createRemark
	{
		displayName: 'Remark',
		name: 'remark',
		type: 'string',
		typeOptions: { rows: 4 },
		displayOptions: showFor('customer', ['createRemark']),
		default: '',
		required: true,
		description: 'The text of the remark',
	},
	{
		displayName: 'Author Name',
		name: 'remarkAuthor',
		type: 'string',
		displayOptions: showFor('customer', ['createRemark']),
		default: 'n8n',
		required: true,
		description: 'The name shown as the author of the remark',
	},

	// getAll
	...listControls('customer', 'getAll', { simplify: true }),
	simplifyControl('customer', ['get']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor('customer', ['getAll']),
		options: [
			{
				displayName: 'Company Number',
				name: 'CompanyNumber',
				type: 'string',
				default: '',
				description: 'Return only customers with exactly this number',
			},
			{
				displayName: 'Email',
				name: 'EmailAddress',
				type: 'string',
				placeholder: 'e.g. nathan@example.com',
				default: '',
				description: 'Return only customers with exactly this email address',
			},
			{
				displayName: 'Name',
				name: 'Name',
				type: 'string',
				default: '',
				description: 'Return only customers whose name contains this text',
			},
			{
				displayName: 'Phone',
				name: 'PhoneNumber',
				type: 'string',
				default: '',
				description: 'Return only customers with exactly this phone number',
			},
		],
	},
];
