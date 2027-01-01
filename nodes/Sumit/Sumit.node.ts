import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import {
	assertSuccess,
	searchCustomers,
	searchDocuments,
	searchFolders,
	searchPayments,
	sumitApiRequest,
	sumitApiRequestAllItems,
	sumitApiRequestPdf,
	sumitApiRequestRaw,
} from '../shared/GenericFunctions';
import { resourceDescriptions } from './descriptions';
import { requests } from './requests';
import { simplifiers } from './simplify';

export class Sumit implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Sumit',
		name: 'sumit',
		icon: { light: 'file:../../icons/sumit.png', dark: 'file:../../icons/sumit.png' },
		group: ['transform'],
		version: [1, 2],
		defaultVersion: 2,
		subtitle: '={{ $parameter["resource"] + ": " + $parameter["operation"] }}',
		description: 'Manage customers, documents, payments and CRM data in Sumit',
		defaults: {
			name: 'Sumit',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'sumitApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { '@version': [2] } },
				options: [
					{ name: 'Company', value: 'company' },
					{ name: 'CRM Data', value: 'crmData' },
					{ name: 'CRM Schema', value: 'crmSchema' },
					{ name: 'CRM View', value: 'crmViews' },
					{ name: 'Customer', value: 'customer' },
					{ name: 'Document', value: 'document' },
					{ name: 'General', value: 'general' },
					{ name: 'Income Item', value: 'incomeItem' },
					{ name: 'Payment', value: 'payment' },
					{ name: 'Payment Method', value: 'paymentMethod' },
					{ name: 'Stock', value: 'stock' },
					{ name: 'User', value: 'websiteUsers' },
					{ name: 'User Permission', value: 'websitePermissions' },
				],
				default: 'customer',
			},
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { '@version': [1] } },
				options: [
					{ name: 'Company', value: 'company' },
					{ name: 'CRM Data', value: 'crmData' },
					{ name: 'CRM Schema', value: 'crmSchema' },
					{ name: 'CRM View', value: 'crmViews' },
					{ name: 'Customer', value: 'customer' },
					{ name: 'Customer Service', value: 'customerService' },
					{ name: 'Document', value: 'document' },
					{ name: 'General', value: 'general' },
					{ name: 'Income Item', value: 'incomeItem' },
					{ name: 'Payment', value: 'payment' },
					{ name: 'Payment Method', value: 'paymentMethod' },
					{ name: 'Stock', value: 'stock' },
					{ name: 'User', value: 'websiteUsers' },
					{ name: 'User Permission', value: 'websitePermissions' },
				],
				default: 'customer',
			},
			...resourceDescriptions,
		],
	};

	methods = {
		listSearch: { searchCustomers, searchDocuments, searchFolders, searchPayments },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const version = this.getNode().typeVersion;

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const build = requests[resource]?.[operation];
				if (!build) {
					throw new NodeOperationError(
						this.getNode(),
						`Sumit does not offer the operation '${operation}' of '${resource}' [item ${i}]`,
						{ description: "Select another value in 'Operation'", itemIndex: i },
					);
				}

				const request = build.call(this, i, version);
				const { endpoint, body } = request;

				if (request.attachment) {
					const { fileName } = this.helpers.assertBinaryData(i, request.attachment);
					const content = await this.helpers.getBinaryDataBuffer(i, request.attachment);
					body.ExpenseFilename = fileName ?? 'expense';
					body.ExpenseFile = content.toString('base64');
				}

				if (request.file) {
					const field = this.getNodeParameter('binaryPropertyName', i, 'data') as string;
					const answer = await sumitApiRequestPdf.call(this, endpoint, body, i);
					if ('refusal' in answer) {
						if (version !== 1) assertSuccess(this, answer.refusal, i);
						returnData.push({ json: answer.refusal, pairedItem: { item: i } });
						continue;
					}
					const content = answer.file;
					const id = (body.DocumentID || body.DocumentNumber) as number;
					returnData.push({
						json: { fileName: `document-${id}.pdf`, fileSize: content.length },
						binary: {
							[field]: await this.helpers.prepareBinaryData(
								content,
								`document-${id}.pdf`,
								'application/pdf',
							),
						},
						pairedItem: { item: i },
					});
					continue;
				}

				// Version 1 returns the answer of Sumit as it is, including answers that report a refusal
				if (version === 1) {
					const response = await sumitApiRequestRaw.call(this, endpoint, body);
					returnData.push({ json: response, pairedItem: { item: i } });
					continue;
				}

				const simplify = simplifiers[`${resource}.${operation}`];
				const shape =
					simplify && this.getNodeParameter('simplify', i, true)
						? simplify
						: (record: IDataObject) => record;

				if (request.list) {
					const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
					const records = await sumitApiRequestAllItems.call(this, endpoint, body, {
						...request.list,
						limit: returnAll ? undefined : (this.getNodeParameter('limit', i, 50) as number),
						itemIndex: i,
					});
					for (const record of records) {
						returnData.push({ json: shape(record), pairedItem: { item: i } });
					}
					continue;
				}

				const data = await sumitApiRequest.call(this, endpoint, body, i);

				if (resource === 'payment' && operation === 'charge') {
					const payment = data.Payment as IDataObject | null | undefined;
					if (payment?.ValidPayment === false) {
						throw new NodeApiError(this.getNode(), data as JsonObject, {
							message: `The payment was declined [item ${i}]`,
							description:
								(payment.StatusDescription as string) ||
								'Ask the customer for another payment method, and try again',
							itemIndex: i,
						});
					}
				}

				const record = request.record
					? ((data[request.record] as IDataObject | null | undefined) ?? {})
					: data;
				returnData.push({
					json: request.confirm ?? shape(record),
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// Both classes return an error of their own kind as it is
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
