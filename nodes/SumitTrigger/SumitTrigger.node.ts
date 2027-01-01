import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	folderLocator,
	locatorValue,
	searchFolders,
	sumitApiRequest,
} from '../shared/GenericFunctions';

/** The event names that Sumit accepts, for the trigger types of version 1. */
const legacyEvents: Record<string, string> = {
	CrmEntityCreated: 'Create',
	CrmEntityUpdated: 'Update',
};

interface Subscription {
	URL: string;
	Folder: string;
	TriggerType: string;
	View?: number;
}

function getSubscription(context: IHookFunctions): Subscription {
	const url = context.getNodeWebhookUrl('default') as string;
	const viewId =
		context.getNode().typeVersion === 1
			? (context.getNodeParameter('viewId', 0) as number)
			: (context.getNodeParameter('options', {}) as { viewId?: number }).viewId;
	const view = viewId ? { View: viewId } : {};

	if (context.getNode().typeVersion === 1) {
		const triggerType = context.getNodeParameter('triggerType') as string;
		const event =
			triggerType === 'Custom'
				? (context.getNodeParameter('customTriggerType', '') as string)
				: legacyEvents[triggerType];
		const folder = context.getNodeParameter('folder', '') as string;

		if (!event || !folder) {
			throw new NodeOperationError(
				context.getNode(),
				'Sumit needs a folder and an event to watch',
				{
					description:
						"Add a new 'Sumit Trigger' node, then select the folder of the documents, the payments or the entities in 'Folder' and the event in 'Event'",
				},
			);
		}
		return { URL: url, Folder: folder, TriggerType: event, ...view };
	}

	return {
		URL: url,
		Folder: String(locatorValue(context.getNodeParameter('folder'))),
		TriggerType: context.getNodeParameter('event') as string,
		...view,
	};
}

export class SumitTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sumit Trigger',
		name: 'sumitTrigger',
		icon: { light: 'file:../../icons/sumit.png', dark: 'file:../../icons/sumit.png' },
		group: ['trigger'],
		version: [1, 2],
		defaultVersion: 2,
		subtitle: '={{ $parameter["event"] || $parameter["triggerType"] }}',
		description: 'Starts the workflow when a record in a Sumit folder changes',
		defaults: {
			name: 'Sumit Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sumitApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				displayOptions: { show: { '@version': [2] } },
				options: [
					{
						name: 'Record Archived',
						value: 'Archive',
						description: 'Triggers when a record is moved to the archive',
					},
					{
						name: 'Record Created',
						value: 'Create',
						description: 'Triggers when a record is created',
					},
					{
						name: 'Record Created or Updated',
						value: 'CreateOrUpdate',
						description: 'Triggers when a record is created or updated',
					},
					{
						name: 'Record Deleted',
						value: 'Delete',
						description: 'Triggers when a record is deleted',
					},
					{
						name: 'Record Updated',
						value: 'Update',
						description: 'Triggers when a record is updated',
					},
				],
				default: 'Create',
				required: true,
				description: 'The event to listen to',
			},
			{
				...folderLocator,
				displayOptions: { show: { '@version': [2] } },
				description:
					'The Sumit folder to watch. Documents, payments and customers have folders of their own.',
			},
			{
				displayName: 'Trigger Type',
				name: 'triggerType',
				type: 'options',
				displayOptions: { show: { '@version': [1] } },
				options: [
					{
						name: 'CRM Entity Created',
						value: 'CrmEntityCreated',
						description: 'Triggers when a CRM entity is created',
					},
					{
						name: 'CRM Entity Updated',
						value: 'CrmEntityUpdated',
						description: 'Triggers when a CRM entity is updated',
					},
					{
						name: 'Custom',
						value: 'Custom',
						description: 'Triggers on an event that you name',
					},
					{
						name: 'Document Created',
						value: 'DocumentCreated',
						description: "Not available in this version. Add a new 'Sumit Trigger' node instead.",
					},
					{
						name: 'Payment Received',
						value: 'PaymentReceived',
						description: "Not available in this version. Add a new 'Sumit Trigger' node instead.",
					},
				],
				default: 'CrmEntityCreated',
				required: true,
				description: 'The event to listen to',
			},
			{
				displayName: 'Custom Trigger Type',
				name: 'customTriggerType',
				type: 'string',
				displayOptions: { show: { triggerType: ['Custom'], '@version': [1] } },
				default: '',
				required: true,
				placeholder: 'e.g. CreateOrUpdate',
				description: 'The name of the event in Sumit',
			},
			{
				displayName: 'Folder',
				name: 'folder',
				type: 'string',
				displayOptions: {
					show: {
						triggerType: ['CrmEntityCreated', 'CrmEntityUpdated', 'Custom'],
						'@version': [1],
					},
				},
				default: '',
				required: true,
				description: 'The name or the ID of the Sumit folder to watch',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { '@version': [2] } },
				options: [
					{
						displayName: 'View ID',
						name: 'viewId',
						type: 'number',
						default: 0,
						description: 'Trigger only for records that appear in this view of the folder',
					},
				],
			},
			{
				displayName: 'View ID',
				name: 'viewId',
				type: 'number',
				displayOptions: {
					show: {
						triggerType: ['CrmEntityCreated', 'CrmEntityUpdated'],
						'@version': [1],
					},
				},
				default: 0,
				required: true,
				description: 'Trigger only for records that appear in this view. Use 0 for all of them.',
			},
		],
	};

	methods = {
		listSearch: { searchFolders },
	};

	webhookMethods = {
		default: {
			// Sumit has no endpoint that lists subscriptions, so the active one is kept in static data
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const { subscription } = this.getWorkflowStaticData('node');
				return subscription === JSON.stringify(getSubscription(this));
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const subscription = getSubscription(this);
				await sumitApiRequest.call(this, '/triggers/triggers/subscribe/', { ...subscription });
				this.getWorkflowStaticData('node').subscription = JSON.stringify(subscription);
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const URL = this.getNodeWebhookUrl('default') as string;
				try {
					await sumitApiRequest.call(this, '/triggers/triggers/unsubscribe/', { URL });
				} catch (error) {
					this.logger.warn('Sumit Trigger: the webhook could not be removed from Sumit', {
						message: (error as Error).message,
					});
					return false;
				}
				delete this.getWorkflowStaticData('node').subscription;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const body = this.getBodyData() as IDataObject | IDataObject[];

		return {
			workflowData: [this.helpers.returnJsonArray(body)],
		};
	}
}
