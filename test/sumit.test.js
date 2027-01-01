'use strict';

const assert = require('node:assert/strict');
const { after, before, beforeEach, describe, it } = require('node:test');
const { Sumit } = require('../dist/nodes/Sumit/Sumit.node.js');
const { requests } = require('../dist/nodes/Sumit/requests.js');
const { context, isShown, ok, startSumit } = require('./helpers.js');

const node = new Sumit();
const PDF = Buffer.from('%PDF-1.7 test');
const allDocuments = Array.from({ length: 1500 }, (_, i) => ({ DocumentID: i + 1, Extra: 'x' }));

const routes = {
	'/accounting/documents/create/': ok({ DocumentID: 7, DocumentNumber: 1001 }),
	'/accounting/documents/getpdf/': ({ DocumentID }) =>
		DocumentID === 7 ? PDF : { httpStatus: 400, Status: 1, UserErrorMessage: 'Document not found' },
	'/accounting/documents/send/': ok(),
	'/accounting/general/getexchangerate/': undefined,
	'/accounting/documents/list/': ({ Paging, DocumentTypes }) => {
		if (!Paging)
			return ok({ Documents: allDocuments.slice(0, 10), HasNextPage: true, DocumentTypes });
		const end = Paging.StartIndex + Paging.PageSize;
		return ok({
			Documents: allDocuments.slice(Paging.StartIndex, end),
			HasNextPage: end < allDocuments.length,
		});
	},
	'/accounting/general/getvatrate/': ok({ Rate: 18 }),
	'/accounting/customers/get/': { Status: 1, UserErrorMessage: 'Customer not found' },
	'/accounting/documents/addexpense/': ok({ DocumentID: 9 }),
	'/billing/payments/charge/': ({ Items }) =>
		ok({
			Payment: {
				ID: 3,
				ValidPayment: Items[0].UnitPrice < 1000,
				StatusDescription: 'Card declined',
			},
		}),
	'/crm/data/deleteentity/': ok(),
	'/crm/data/createentity/': ok({ EntityID: 5 }),
};

let sumit;
before(async () => (sumit = await startSumit(routes)));
after(() => sumit.stop());
beforeEach(() => (sumit.calls.length = 0));

const run = (parameters, extra = {}) =>
	node.execute.call(context({ node, parameters, baseUrl: sumit.baseUrl, ...extra }));

const newInvoice = {
	resource: 'document',
	operation: 'create',
	documentType: 1,
	documentCustomer: { customerDetails: { SearchMode: 0, Name: 'Dana', EmailAddress: '', ID: 0 } },
	documentItems: { item: [{ Name: 'Support', Quantity: 2, UnitPrice: 50, Description: '' }] },
	documentPayments: { payment: [{ amount: 100, method: 'BankTransfer', reference: '55' }] },
	documentAdditionalFields: { SendByEmail: true, DueDate: '' },
};

describe('document', () => {
	it('creates a document with the request that Sumit documents', async () => {
		const [[item]] = await run(newInvoice);

		assert.deepEqual(item, {
			json: { DocumentID: 7, DocumentNumber: 1001 },
			pairedItem: { item: 0 },
		});
		assert.deepEqual(sumit.calls[0].body, {
			Credentials: { CompanyID: 1, APIKey: 'test-key' },
			Details: {
				Type: 1,
				Customer: { SearchMode: 0, Name: 'Dana' },
				SendByEmail: { Original: true },
			},
			Items: [
				{
					Quantity: 2,
					UnitPrice: 50,
					TotalPrice: 100,
					Item: { Name: 'Support', Description: null, SearchMode: 0 },
					Description: null,
				},
			],
			Payments: [{ Amount: 100, Details_BankTransfer: { Reference: '55' } }],
			VATIncluded: true,
		});
	});

	it('sends prices in a foreign currency in the fields of that currency', async () => {
		await run({ ...newInvoice, documentAdditionalFields: { Currency: 'USD' } });
		const { Items, Payments, Details } = sumit.calls[0].body;
		assert.equal(Details.Currency, 'USD');
		assert.equal(Items[0].DocumentCurrency_UnitPrice, 50);
		assert.equal(Items[0].DocumentCurrency_TotalPrice, 100);
		assert.equal(Payments[0].DocumentCurrency_Amount, 100);
		assert.equal('UnitPrice' in Items[0] || 'TotalPrice' in Items[0], false);
		assert.equal('Amount' in Payments[0], false);
	});

	it('returns a PDF as a binary file', async () => {
		const [[item]] = await run({
			resource: 'document',
			operation: 'getPdf',
			documentId: { mode: 'id', value: '7' },
		});
		assert.equal(item.binary.data.mimeType, 'application/pdf');
		assert.deepEqual(Buffer.from(item.binary.data.data, 'base64'), PDF);
	});

	it('reports why a PDF is missing', async () => {
		await assert.rejects(
			run({ resource: 'document', operation: 'getPdf', documentId: { mode: 'id', value: '8' } }),
			{
				name: 'NodeApiError',
				message: /Document not found/,
			},
		);
	});

	it('returns one item per document, up to the limit', async () => {
		const [items] = await run({ resource: 'document', operation: 'list', limit: 3 });
		assert.equal(items.length, 3);
		assert.equal(items[0].json.DocumentID, 1);
		assert.equal('Extra' in items[0].json, false);
		assert.equal(sumit.calls.length, 1);
	});

	it('reads every page with Return All', async () => {
		const [items] = await run({
			resource: 'document',
			operation: 'list',
			returnAll: true,
			simplify: false,
		});
		assert.equal(items.length, 1500);
		assert.equal(items[1499].json.DocumentID, 1500);
		assert.equal(items[0].json.Extra, 'x');
		assert.deepEqual(
			sumit.calls.map(({ body }) => body.Paging.StartIndex),
			[0, 1000],
		);
	});

	it('attaches the input file to an expense', async () => {
		await run(
			{
				resource: 'document',
				operation: 'addExpense',
				supplierName: 'Shop',
				expenseLines: { line: [{ amount: 20, category: 'Office' }] },
				expenseAdditionalFields: { binaryPropertyName: 'data' },
			},
			{
				items: [
					{ json: {}, binary: { data: { fileName: 'a.pdf', data: PDF.toString('base64') } } },
				],
			},
		);
		const { body } = sumit.calls[0];
		assert.equal(body.ExpenseFile, PDF.toString('base64'));
		assert.equal(body.ExpenseFilename, 'a.pdf');
		assert.equal(body.IsDraft, true);
		assert.deepEqual(body.Supplier, { Name: 'Shop', SearchMode: 0 });
	});
});

describe('errors', () => {
	const getCustomer = {
		resource: 'customer',
		operation: 'get',
		customerId: { mode: 'id', value: '5' },
	};

	it('throws when Sumit refuses a request with HTTP 200', async () => {
		await assert.rejects(run(getCustomer), { name: 'NodeApiError', message: /Customer not found/ });
	});

	it('continues on fail, and keeps the link to the input item', async () => {
		const [items] = await run(getCustomer, {
			continueOnFail: true,
			items: [{ json: {} }, { json: {} }],
		});
		assert.deepEqual(
			items.map(({ pairedItem }) => pairedItem),
			[{ item: 0 }, { item: 1 }],
		);
		assert.match(items[0].json.error, /Customer not found/);
	});

	it('does not put the API key in an error', async () => {
		const error = await run(getCustomer).catch((e) => e);
		assert.doesNotMatch(JSON.stringify(error), /test-key/);
	});

	it('reports an HTTP failure that Sumit does not explain', async () => {
		await assert.rejects(run({ resource: 'general', operation: 'getExchangeRate' }), {
			name: 'NodeApiError',
			httpCode: '404',
		});
	});

	it('asks for a missing ID before calling Sumit', async () => {
		await assert.rejects(run({ resource: 'document', operation: 'moveToBooks' }), {
			name: 'NodeOperationError',
			message: /'Document'/,
		});
		assert.equal(sumit.calls.length, 0);
	});

	it('does not create a paid company without approval', async () => {
		await assert.rejects(
			run({
				resource: 'company',
				operation: 'create',
				companyName: 'A',
				companyEmail: 'a@example.com',
			}),
			{ name: 'NodeOperationError', message: /Approve Payment/ },
		);
		assert.equal(sumit.calls.length, 0);
	});

	it('throws when a charge is declined', async () => {
		const charge = (UnitPrice) =>
			run({
				resource: 'payment',
				operation: 'charge',
				paymentCustomer: { customerDetails: { ID: 4, SearchMode: 0 } },
				paymentItems: { item: [{ Name: 'Support', Quantity: 1, UnitPrice, Currency: 'ILS' }] },
			});
		const [[accepted]] = await charge(10);
		assert.equal(accepted.json.Payment.ID, 3);
		await assert.rejects(charge(5000), { name: 'NodeApiError', description: 'Card declined' });
		assert.equal(sumit.calls.length, 2);
	});
});

describe('crm', () => {
	it('confirms a deletion', async () => {
		const [[item]] = await run({ resource: 'crmData', operation: 'deleteEntity', entityId: 5 });
		assert.deepEqual(item.json, { deleted: true });
	});

	it('creates an entity in the selected folder', async () => {
		await run({
			resource: 'crmData',
			operation: 'createEntity',
			folder: { mode: 'list', value: '12' },
			entityProperties: { property: [{ name: 'Full_Name', value: 'Dana' }] },
		});
		assert.deepEqual(sumit.calls[0].body.Entity, {
			Folder: '12',
			Properties: { Full_Name: 'Dana' },
		});
	});
});

describe('version 1', () => {
	it('sends the same request and returns the same answer as before', async () => {
		const [[item]] = await run(
			{ resource: 'document', operation: 'list', documentType: 2 },
			{ version: 1 },
		);
		assert.equal(item.json.Status, 0);
		assert.equal(item.json.Data.Documents.length, 10);
		assert.deepEqual(sumit.calls[0].body, {
			Credentials: { CompanyID: 1, APIKey: 'test-key' },
			DocumentTypes: [2],
			IncludeDrafts: true,
		});
	});

	it('still returns a refused PDF as data, and keeps running', async () => {
		const [[item]] = await run(
			{ resource: 'document', operation: 'getPdf', documentId: 8 },
			{ version: 1 },
		);
		assert.equal(item.json.Status, 1);
	});

	it('still sends a document by its number when a number is given', async () => {
		const send = { resource: 'document', operation: 'send', emailAddress: 'a@example.com' };
		await run({ ...send, documentId: 1001, documentNumber: 1001 }, { version: 1 });
		await run({ ...send, documentId: 7 }, { version: 1 });
		assert.equal('EntityID' in sumit.calls[0].body, false);
		assert.equal(sumit.calls[0].body.DocumentNumber, 1001);
		assert.equal(sumit.calls[1].body.EntityID, 7);
	});

	it('still returns a refusal as data', async () => {
		routes['/accounting/customers/create/'] = { Status: 1, UserErrorMessage: 'No' };
		const [[item]] = await run(
			{ resource: 'customer', operation: 'create', customerName: 'Dana' },
			{ version: 1 },
		);
		assert.deepEqual(item.json, { Status: 1, UserErrorMessage: 'No' });
		assert.deepEqual(sumit.calls[0].body.Details, {
			Name: 'Dana',
			EmailAddress: '',
			Phone: '',
			CompanyNumber: '',
		});
	});
});

describe('description', () => {
	it('gives every list options, and a default that is one of them', () => {
		const check = (properties) => {
			for (const property of properties) {
				if (property.type === 'options') {
					const values = property.options.map(({ value }) => value);
					assert.ok(values.includes(property.default), `${property.name}: ${property.default}`);
				} else if (property.type === 'collection') {
					check(property.options);
				} else if (property.type === 'fixedCollection') {
					property.options.forEach(({ values }) => check(values));
				}
			}
		};
		check(node.description.properties);
	});

	const sample = (property) => {
		if (property.type === 'resourceLocator') return { mode: 'id', value: '1' };
		if (property.type === 'fixedCollection') {
			const [{ name, values }] = property.options;
			const row = Object.fromEntries(
				values.map((v) => [v.name, v.type === 'number' ? 1 : v.default]),
			);
			return { [name]: property.typeOptions?.multipleValues ? [row] : row };
		}
		if (property.type === 'collection') {
			return Object.fromEntries(
				property.options
					.filter(({ name }) => name !== 'binaryPropertyName')
					.map((o) => [o.name, o.default]),
			);
		}
		if (property.type === 'number') return 1;
		if (property.type === 'boolean') return true;
		return property.default || (property.type === 'string' ? 'x' : property.default);
	};

	for (const version of [1, 2]) {
		const shownFor = (values) =>
			node.description.properties.filter((p) => isShown(p, values, version));
		const { options: resources } = shownFor({}).find(({ name }) => name === 'resource');

		for (const { value: resource } of resources) {
			const operation = shownFor({ resource }).find(({ name }) => name === 'operation');

			for (const { value } of operation.options) {
				it(`v${version} ${resource}.${value} reads only parameters that the editor shows`, async () => {
					const parameters = { resource, operation: value };
					for (let pass = 0; pass < 3; pass++) {
						for (const property of shownFor(parameters))
							parameters[property.name] ??= sample(property);
					}
					const names = shownFor(parameters).map(({ name }) => name);
					assert.deepEqual(names, [...new Set(names)], 'a parameter is shown twice');

					const ctx = context({ node, version, parameters, baseUrl: sumit.baseUrl });
					const request = requests[resource][value].call(ctx, 0, version);
					assert.match(request.endpoint, /^\/[a-z/]+\/$/);
				});
			}
		}
	}
});
