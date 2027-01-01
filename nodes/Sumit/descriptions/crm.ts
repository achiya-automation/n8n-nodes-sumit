import type { INodeProperties } from 'n8n-workflow';
import { folderLocator } from '../../shared/GenericFunctions';
import { listControls, showFor } from './common';

const recordOperations = ['getEntity', 'updateEntity', 'archiveEntity', 'deleteEntity'];

export const crmDataDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['crmData'] } },
		options: [
			{
				name: 'Archive Entity',
				value: 'archiveEntity',
				description: 'Move a CRM entity to the archive',
				action: 'Archive CRM entity',
			},
			{
				name: 'Create Entity',
				value: 'createEntity',
				description: 'Create a new CRM entity',
				action: 'Create CRM entity',
			},
			{
				name: 'Delete Entity',
				value: 'deleteEntity',
				description: 'Delete a CRM entity',
				action: 'Delete CRM entity',
			},
			{
				name: 'Get Entity',
				value: 'getEntity',
				description: 'Retrieve a CRM entity by ID',
				action: 'Get CRM entity',
			},
			{
				name: 'Get Many Entities',
				value: 'listEntities',
				description: 'Retrieve a list of CRM entities',
				action: 'Get many CRM entities',
			},
			{
				name: 'Update Entity',
				value: 'updateEntity',
				description: 'Update the fields of a CRM entity',
				action: 'Update CRM entity',
			},
		],
		default: 'listEntities',
	},
	{ ...folderLocator, displayOptions: showFor('crmData', ['createEntity']) },
	{ ...folderLocator, displayOptions: showFor('crmData', ['listEntities'], 2) },
	{
		displayName: 'Entity ID',
		name: 'entityId',
		type: 'number',
		displayOptions: showFor('crmData', recordOperations),
		default: 0,
		required: true,
		description: 'The Sumit ID of the entity',
	},
	{
		displayName: 'Fields',
		name: 'entityProperties',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		displayOptions: showFor('crmData', ['createEntity', 'updateEntity']),
		default: {},
		required: true,
		placeholder: 'Add Field',
		description:
			"The fields to save. The 'Get Folder' operation of the 'CRM Schema' resource returns the names of the fields in a folder.",
		options: [
			{
				displayName: 'Field',
				name: 'property',
				values: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						required: true,
						placeholder: 'e.g. Customers_FullName',
						description: 'The name of the field in Sumit',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'The value to save in the field',
					},
				],
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'entityAdditionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('crmData', ['updateEntity']),
		options: [
			{
				displayName: 'Remove Other Fields',
				name: 'RemoveExistingProperties',
				type: 'boolean',
				default: false,
				description: 'Whether to clear the fields of the entity that are not listed above',
			},
		],
	},
	...listControls('crmData', 'listEntities', { simplify: false }),
	{
		displayName: 'Filters',
		name: 'entityFilters',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		displayOptions: showFor('crmData', ['listEntities'], 2),
		default: {},
		placeholder: 'Add Filter',
		description: 'Return only entities that match all of these',
		options: [
			{
				displayName: 'Filter',
				name: 'filter',
				values: [
					{
						displayName: 'Field Name',
						name: 'name',
						type: 'string',
						default: '',
						required: true,
						placeholder: 'e.g. Customers_FullName',
						description: 'The name of the field in Sumit',
					},
					{
						displayName: 'Value',
						name: 'value',
						type: 'string',
						default: '',
						description: 'The exact value to look for',
					},
					{
						displayName: 'Exclude',
						name: 'negative',
						type: 'boolean',
						default: false,
						description: 'Whether to return the entities that do not have this value',
					},
				],
			},
		],
	},
	{
		displayName: 'Options',
		name: 'entityListOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor('crmData', ['listEntities'], 2),
		options: [
			{
				displayName: 'Include Fields',
				name: 'LoadProperties',
				type: 'boolean',
				default: true,
				description:
					'Whether to return the fields of each entity. Returned when this option is not added.',
			},
			{
				displayName: 'Include Subfolders',
				name: 'IncludeInheritedFolders',
				type: 'boolean',
				default: false,
				description: 'Whether to return entities from folders inside this folder',
			},
		],
	},
];

export const crmSchemaDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['crmSchema'] } },
		options: [
			{
				name: 'Get Folder',
				value: 'getFolder',
				description: 'Retrieve a CRM folder and the names of its fields',
				action: 'Get CRM folder',
			},
			{
				name: 'Get Many Folders',
				value: 'listFolders',
				description: 'Retrieve a list of CRM folders',
				action: 'Get many CRM folders',
			},
		],
		default: 'listFolders',
	},
	{
		displayName: 'Folder',
		name: 'folder',
		type: 'string',
		displayOptions: showFor('crmSchema', ['getFolder'], 1),
		default: '',
		required: true,
		description: 'The name or the ID of the folder',
	},
	{ ...folderLocator, displayOptions: showFor('crmSchema', ['getFolder'], 2) },
	{
		displayName: 'Include Properties',
		name: 'includeProperties',
		type: 'boolean',
		displayOptions: showFor('crmSchema', ['getFolder'], 1),
		default: true,
		description: 'Whether to return the fields of the folder',
	},
	{
		displayName: 'Name Filter',
		name: 'nameFilter',
		type: 'string',
		displayOptions: showFor('crmSchema', ['listFolders'], 1),
		default: '',
		description: 'Return only folders whose name contains this text',
	},
	...listControls('crmSchema', 'listFolders', { simplify: false }),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor('crmSchema', ['listFolders'], 2),
		options: [
			{
				displayName: 'Name',
				name: 'NameFilter',
				type: 'string',
				default: '',
				description: 'Return only folders whose name contains this text',
			},
		],
	},
];

export const crmViewsDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['crmViews'] } },
		options: [
			{
				name: 'Get Many',
				value: 'listViews',
				description: 'Retrieve a list of the views of a CRM folder',
				action: 'Get many CRM views',
			},
		],
		default: 'listViews',
	},
	{
		displayName: 'Folder ID',
		name: 'folderId',
		type: 'number',
		displayOptions: showFor('crmViews', ['listViews'], 1),
		default: 0,
		required: true,
		description: 'The ID of the folder',
	},
	{ ...folderLocator, displayOptions: showFor('crmViews', ['listViews'], 2) },
	...listControls('crmViews', 'listViews', { simplify: false }),
];
