import type { INodeProperties } from 'n8n-workflow';
import { currencyOptions, listControls, showFor } from './common';

export const incomeItemDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['incomeItem'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a new product or service',
				action: 'Create income item',
			},
			{
				name: 'Get Many',
				value: 'list',
				description: 'Retrieve a list of products and services',
				action: 'Get many income items',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Item Name',
		name: 'itemName',
		type: 'string',
		displayOptions: showFor('incomeItem', ['create']),
		default: '',
		required: true,
		placeholder: 'e.g. Monthly Support',
		description: 'The name of the product or service',
	},
	{
		displayName: 'Price',
		name: 'itemPrice',
		type: 'number',
		displayOptions: showFor('incomeItem', ['create']),
		default: 0,
		required: true,
		description: 'The price of one unit',
	},
	{
		displayName: 'Additional Fields',
		name: 'itemAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('incomeItem', ['create']),
		options: [
			{
				displayName: 'Cost',
				name: 'Cost',
				type: 'number',
				default: 0,
				description: 'What one unit costs you',
			},
			{
				displayName: 'Currency',
				name: 'Currency',
				type: 'options',
				options: currencyOptions,
				default: 'ILS',
				description: 'The currency of the price',
			},
			{
				displayName: 'Description',
				name: 'Description',
				type: 'string',
				default: '',
			},
			{
				displayName: 'External Identifier',
				name: 'ExternalIdentifier',
				type: 'string',
				default: '',
				description: 'The ID of the item in your own system',
			},
			{
				displayName: 'SKU',
				name: 'SKU',
				type: 'string',
				default: '',
			},
		],
	},
	...listControls('incomeItem', 'list', { simplify: false }),
];
