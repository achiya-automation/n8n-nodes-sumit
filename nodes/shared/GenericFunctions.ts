import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodeProperties,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { documentTypeOptions } from './options';

type SumitContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

export interface SumitResponse extends IDataObject {
	Status?: number | string;
	UserErrorMessage?: string | null;
	TechnicalErrorDetails?: string | null;
	Data?: IDataObject | null;
}

const PAGE_SIZE = 1000;
const MIN_PAGE_SIZE = 10;

async function requestOptions(
	context: SumitContext,
	endpoint: string,
	body: IDataObject,
): Promise<IHttpRequestOptions> {
	const { baseUrl } = await context.getCredentials<{ baseUrl: string }>('sumitApi');

	return {
		method: 'POST',
		url: `${baseUrl.replace(/\/+$/, '')}${endpoint}`,
		body,
		json: true,
	};
}

/**
 * Sumit answers with HTTP 200 for rejected requests too. `Status` is 0 on success,
 * 1 for a request it refused and 2 for a request it could not process.
 */
export function isSuccess(response: SumitResponse): boolean {
	return ['0', 'Success', 'Success (0)'].includes(String(response?.Status));
}

export function assertSuccess(context: SumitContext, response: SumitResponse, itemIndex?: number) {
	if (isSuccess(response)) return;

	const details = response?.TechnicalErrorDetails;
	const message = response?.UserErrorMessage || 'Sumit did not accept the request';

	throw new NodeApiError(context.getNode(), (response ?? {}) as JsonObject, {
		message,
		description:
			details && details !== message
				? details
				: 'Check the values of this operation and the permissions of the API key in Sumit, then try again',
		itemIndex,
	});
}

/** Sends a request and returns the full answer, without checking `Status`. */
export async function sumitApiRequestRaw(
	this: SumitContext,
	endpoint: string,
	body: IDataObject = {},
): Promise<SumitResponse> {
	const options = await requestOptions(this, endpoint, body);

	return (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'sumitApi',
		options,
	)) as SumitResponse;
}

interface FullResponse<T> {
	body: T;
	statusCode: number;
}

/** Turns an HTTP error without an explanation from Sumit into a node error. */
function assertHttpStatus(context: SumitContext, statusCode: number, itemIndex?: number) {
	if (statusCode < 400) return;
	throw new NodeApiError(context.getNode(), { statusCode } as JsonObject, {
		httpCode: String(statusCode),
		itemIndex,
	});
}

/** Sends a request and returns its `Data`, or throws when Sumit refused it. */
export async function sumitApiRequest(
	this: SumitContext,
	endpoint: string,
	body: IDataObject = {},
	itemIndex?: number,
): Promise<IDataObject> {
	const options = await requestOptions(this, endpoint, body);
	// Sumit explains a refusal in the body, whatever the HTTP status is
	const { body: response, statusCode } = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'sumitApi',
		{
			...options,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		},
	)) as FullResponse<SumitResponse>;
	if (response?.Status === undefined) assertHttpStatus(this, statusCode, itemIndex);
	assertSuccess(this, response, itemIndex);

	return response.Data ?? {};
}

/**
 * Downloads a PDF. Sumit sends the file itself on success, and JSON when it refuses.
 * Returns the refusal, because version 1 of the node passes it on.
 */
export async function sumitApiRequestPdf(
	this: IExecuteFunctions,
	endpoint: string,
	body: IDataObject,
	itemIndex: number,
): Promise<{ file: Buffer } | { refusal: SumitResponse }> {
	const options = await requestOptions(this, endpoint, body);
	const response = (await this.helpers.httpRequestWithAuthentication.call(this, 'sumitApi', {
		...options,
		json: false,
		headers: { 'Content-Type': 'application/json' },
		encoding: 'arraybuffer',
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	})) as FullResponse<ArrayBuffer>;
	const content = Buffer.from(response.body);

	if (content.subarray(0, 5).toString('latin1') === '%PDF-') return { file: content };

	try {
		const refusal = JSON.parse(content.toString('utf8')) as SumitResponse;
		if (refusal.Status !== undefined && !isSuccess(refusal)) return { refusal };
	} catch {
		// Not an answer of the API. Handled below.
	}
	assertHttpStatus(this, response.statusCode, itemIndex);
	return { refusal: { Status: 2, UserErrorMessage: 'Sumit did not return a PDF file' } };
}

export interface ListOptions {
	/** The property of `Data` that holds the records */
	property: string;
	/** `paging`: a `Paging` object. `startIndex`: a fixed page of 1000 records. `none`: one answer. */
	paging: 'paging' | 'startIndex' | 'none';
	limit?: number;
	itemIndex?: number;
}

/** Collects records page by page, up to `limit`, or all of them without it. */
export async function sumitApiRequestAllItems(
	this: SumitContext,
	endpoint: string,
	body: IDataObject,
	{ property, paging, limit, itemIndex }: ListOptions,
): Promise<IDataObject[]> {
	const pageSize =
		paging === 'paging' && limit ? Math.min(PAGE_SIZE, Math.max(MIN_PAGE_SIZE, limit)) : PAGE_SIZE;
	const records: IDataObject[] = [];
	let hasNextPage = true;

	for (let startIndex = 0; hasNextPage; startIndex += pageSize) {
		const page: IDataObject = { ...body };
		if (paging === 'paging') page.Paging = { StartIndex: startIndex, PageSize: pageSize };
		if (paging === 'startIndex') page.StartIndex = startIndex;

		const data = await sumitApiRequest.call(this, endpoint, page, itemIndex);
		const received = (data[property] as IDataObject[] | null | undefined) ?? [];
		records.push(...received);

		hasNextPage =
			paging !== 'none' &&
			data.HasNextPage === true &&
			received.length > 0 &&
			(!limit || records.length < limit);
	}

	return limit ? records.slice(0, limit) : records;
}

/** Returns the value of a resource locator, or the value itself for a plain parameter. */
export function locatorValue(parameter: unknown): string | number {
	if (parameter !== null && typeof parameter === 'object' && 'value' in parameter) {
		return (parameter as { value: string | number }).value;
	}

	return parameter as string | number;
}

export async function searchFolders(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const data = await sumitApiRequest.call(
		this,
		'/crm/schema/listfolders/',
		filter ? { NameFilter: filter } : {},
	);
	const folders = (data.Folders as Array<{ ID: number; Name: string }> | null) ?? [];

	return { results: folders.map(({ ID, Name }) => ({ name: Name, value: String(ID) })) };
}

export async function searchCustomers(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const startIndex = Number(paginationToken ?? 0);
	const pageSize = 100;
	const body: IDataObject = { Paging: { StartIndex: startIndex, PageSize: pageSize } };
	if (filter) body.Name = filter;

	const data = await sumitApiRequest.call(this, '/accounting/customers/list/', body);
	const customers = (data.Customers as Array<{ ID: number; Name: string }> | null) ?? [];

	return {
		results: customers.map(({ ID, Name }) => ({ name: Name || String(ID), value: String(ID) })),
		paginationToken: data.HasNextPage ? String(startIndex + pageSize) : undefined,
	};
}

const documentTypeNames: Record<number, string> = Object.fromEntries(
	documentTypeOptions.map(({ name, value }) => [value, name]),
);

export async function searchDocuments(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const startIndex = Number(paginationToken ?? 0);
	const pageSize = 100;
	const body: IDataObject = {
		IncludeDrafts: true,
		Paging: { StartIndex: startIndex, PageSize: pageSize },
	};
	const number = Number(filter);
	if (number > 0) Object.assign(body, { DocumentNumberFrom: number, DocumentNumberTo: number });

	const data = await sumitApiRequest.call(this, '/accounting/documents/list/', body);
	const documents = (data.Documents as IDataObject[] | null) ?? [];

	return {
		results: documents.map((document) => ({
			name: [
				documentTypeNames[document.Type as number] ?? 'Document',
				document.IsDraft ? 'Draft' : document.DocumentNumber,
				document.CustomerName,
			]
				.filter(Boolean)
				.join(' - '),
			value: String(document.DocumentID),
		})),
		paginationToken: data.HasNextPage ? String(startIndex + pageSize) : undefined,
	};
}

/** Offers the payments of the last 90 days. An older payment can be entered by ID. */
export async function searchPayments(this: ILoadOptionsFunctions): Promise<INodeListSearchResult> {
	const data = await sumitApiRequest.call(this, '/billing/payments/list/', {
		Date_From: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
		Date_To: new Date().toISOString(),
		StartIndex: 0,
	});
	const payments = (data.Payments as IDataObject[] | null) ?? [];

	return {
		results: payments.map(({ ID, Date: date, Amount }) => ({
			name: `${String(date).slice(0, 10)} - ${Amount as number} (ID ${ID as number})`,
			value: String(ID),
		})),
	};
}

export const folderLocator: INodeProperties = {
	displayName: 'Folder',
	name: 'folder',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Sumit folder to work with',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchFolders', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 1076735286',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^\\d+$', errorMessage: 'A folder ID contains digits only' },
				},
			],
		},
	],
};

export const customerLocator: INodeProperties = {
	displayName: 'Customer',
	name: 'customerId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Sumit customer to work with',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchCustomers', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 123456789',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^\\d+$', errorMessage: 'A customer ID contains digits only' },
				},
			],
		},
	],
};

export const documentLocator: INodeProperties = {
	displayName: 'Document',
	name: 'documentId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Sumit document to work with',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: {
				searchListMethod: 'searchDocuments',
				searchable: true,
				searchFilterRequired: false,
			},
			hint: 'Search by document number',
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 123456789',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^\\d+$', errorMessage: 'A document ID contains digits only' },
				},
			],
		},
	],
};

export const paymentLocator: INodeProperties = {
	displayName: 'Payment',
	name: 'paymentId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description: 'The Sumit payment to work with',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod: 'searchPayments' },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 123456789',
			validation: [
				{
					type: 'regex',
					properties: { regex: '^\\d+$', errorMessage: 'A payment ID contains digits only' },
				},
			],
		},
	],
};
