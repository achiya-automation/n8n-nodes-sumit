import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { locatorValue } from '../shared/GenericFunctions';

/** What to send to Sumit for one input item, and how to read the answer. */
export interface SumitRequest {
	endpoint: string;
	body: IDataObject;
	/** The answer is a list of records: the property that holds them, and how Sumit pages them */
	list?: { property: string; paging: 'paging' | 'startIndex' | 'none' };
	/** The property of `Data` that holds the single record */
	record?: string;
	/** What to return for an operation that Sumit answers without data */
	confirm?: IDataObject;
	/** The answer is a PDF file */
	file?: boolean;
	/** The input binary field with a file to attach to an expense */
	attachment?: string;
}

type Builder = (this: IExecuteFunctions, i: number, version: number) => SumitRequest;

/** Drops fields that were added in the editor and left empty. */
function withoutEmpty(fields: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(fields).filter(([, value]) => value !== '' && value !== null),
	);
}

function collection(context: IExecuteFunctions, name: string, i: number): IDataObject {
	return context.getNodeParameter(name, i, {}) as IDataObject;
}

/** The rows of a fixed collection that allows multiple values. */
function rows(context: IExecuteFunctions, name: string, group: string, i: number): IDataObject[] {
	return (collection(context, name, i)[group] as IDataObject[] | undefined) ?? [];
}

/** The positive ID in a number parameter or a resource locator. */
function idParameter(
	context: IExecuteFunctions,
	name: string,
	displayName: string,
	i: number,
): number {
	const value = locatorValue(context.getNodeParameter(name, i));
	// Version 1 always left the check to Sumit
	if (context.getNode().typeVersion === 1) return value as number;

	const id = Number(value);
	if (!Number.isInteger(id) || id <= 0) {
		throw new NodeOperationError(
			context.getNode(),
			`The parameter '${displayName}' needs a Sumit ID [item ${i}]`,
			{
				description: `Enter the ID in '${displayName}', or select a value from the list`,
				itemIndex: i,
			},
		);
	}
	return id;
}

function requireRows(
	context: IExecuteFunctions,
	values: unknown[],
	displayName: string,
	i: number,
) {
	if (values.length > 0) return;
	throw new NodeOperationError(
		context.getNode(),
		`The parameter '${displayName}' is empty [item ${i}]`,
		{ description: `Add at least one value to '${displayName}'`, itemIndex: i },
	);
}

const paymentReferenceField: Record<string, string> = {
	BankTransfer: 'Reference',
	Cheque: 'ChequeNumber',
	CreditCard: 'Last4Digits',
	Other: 'Description',
};

function customerDetails(context: IExecuteFunctions, name: string, i: number): IDataObject {
	const details = (collection(context, name, i).customerDetails as IDataObject | undefined) ?? {};
	const { ID, ...rest } = withoutEmpty(details);
	return ID ? { ID, ...rest } : rest;
}

/** Send, Get and Download PDF accept an internal ID, or the type and the printed number. */
function documentReference(
	context: IExecuteFunctions,
	i: number,
	version: number,
	idField: 'DocumentID' | 'EntityID',
): IDataObject {
	if (version === 1) {
		const DocumentNumber = context.getNodeParameter('documentNumber', i, 0) as number;
		// Send used to ignore the ID, so a node that has a number keeps sending by number
		const ignoresId = idField === 'EntityID' && DocumentNumber;
		return {
			...(ignoresId ? {} : { [idField]: context.getNodeParameter('documentId', i, 0) as number }),
			DocumentType: context.getNodeParameter('documentType', i) as number,
			DocumentNumber,
		};
	}
	if (context.getNodeParameter('documentLookup', i) === 'id') {
		return { [idField]: idParameter(context, 'documentId', 'Document', i) };
	}
	return {
		DocumentType: context.getNodeParameter('documentType', i) as number,
		DocumentNumber: idParameter(context, 'documentNumber', 'Document Number', i),
	};
}

function customerBody(context: IExecuteFunctions, i: number): IDataObject {
	return {
		Name: context.getNodeParameter('customerName', i) as string,
		EmailAddress: context.getNodeParameter('customerEmail', i) as string,
		Phone: context.getNodeParameter('customerPhone', i) as string,
		CompanyNumber: context.getNodeParameter('companyNumber', i) as string,
		...collection(context, 'additionalFields', i),
	};
}

function debtBody(context: IExecuteFunctions, i: number, version: number): IDataObject {
	if (version === 1) return { DebitSource: 1, CreditSource: 1, IncludeDraftDocuments: true };
	return {
		DebitSource: 1,
		CreditSource: 4,
		IncludeDraftDocuments: false,
		...collection(context, 'debtAdditionalFields', i),
	};
}

function paymentBody(context: IExecuteFunctions, i: number): IDataObject {
	const customer = customerDetails(context, 'paymentCustomer', i);
	requireRows(
		context,
		Object.keys(customer).filter((key) => key !== 'SearchMode'),
		'Customer',
		i,
	);
	const items = rows(context, 'paymentItems', 'item', i);
	requireRows(context, items, 'Items', i);

	return {
		Customer: customer,
		Items: items.map(({ Name, Quantity, UnitPrice, Currency, Description }) => ({
			Item: { Name, SearchMode: 0 },
			Quantity,
			UnitPrice,
			Currency,
			...withoutEmpty({ Description }),
		})),
		VATIncluded: context.getNodeParameter('vatIncluded', i, true) as boolean,
	};
}

function paymentMethodBody(context: IExecuteFunctions, i: number, version: number): IDataObject {
	return version === 1
		? { Customer: { ID: context.getNodeParameter('customerId', i, 0) as number, SearchMode: 1 } }
		: { Customer: { ID: idParameter(context, 'customerId', 'Customer', i), SearchMode: 0 } };
}

function dateParameter(context: IExecuteFunctions, i: number): string {
	return (context.getNodeParameter('date', i, '') as string) || new Date().toISOString();
}

function entityFields(context: IExecuteFunctions, i: number): IDataObject {
	const fields = rows(context, 'entityProperties', 'property', i);
	requireRows(context, fields, 'Fields', i);
	return Object.fromEntries(fields.map(({ name, value }) => [name as string, value]));
}

export const requests: Record<string, Record<string, Builder | undefined> | undefined> = {
	customer: {
		create(i, version) {
			return {
				endpoint: '/accounting/customers/create/',
				body: {
					Details:
						version === 1
							? customerBody(this, i)
							: {
									Name: this.getNodeParameter('customerName', i) as string,
									...withoutEmpty(collection(this, 'additionalFields', i)),
								},
				},
			};
		},
		update(i, version) {
			return {
				endpoint: '/accounting/customers/update/',
				body: {
					Details:
						version === 1
							? customerBody(this, i)
							: {
									ID: idParameter(this, 'customerId', 'Customer', i),
									SearchMode: 0,
									...collection(this, 'updateFields', i),
								},
				},
			};
		},
		get(i) {
			return {
				endpoint: '/accounting/customers/get/',
				body: { CustomerID: idParameter(this, 'customerId', 'Customer', i) },
				record: 'Customer',
			};
		},
		getAll(i) {
			return {
				endpoint: '/accounting/customers/list/',
				body: withoutEmpty(collection(this, 'filters', i)),
				list: { property: 'Customers', paging: 'paging' },
			};
		},
		getDetailsUrl(i) {
			return {
				endpoint: '/accounting/customers/getdetailsurl/',
				body: { CustomerID: idParameter(this, 'customerId', 'Customer', i) },
			};
		},
		createRemark(i) {
			return {
				endpoint: '/accounting/customers/createremark/',
				body: {
					CustomerID: idParameter(this, 'customerId', 'Customer', i),
					Content: this.getNodeParameter('remark', i) as string,
					Username: this.getNodeParameter('remarkAuthor', i, 'n8n') as string,
				},
			};
		},
	},

	document: {
		create(i, version) {
			const { SendByEmail, ...fields } = collection(this, 'documentAdditionalFields', i);
			// Sumit reads `UnitPrice`, `TotalPrice` and `Amount` as shekels, whatever the currency is
			const prefix = fields.Currency && fields.Currency !== 'ILS' ? 'DocumentCurrency_' : '';

			const items = rows(this, 'documentItems', 'item', i).map((item) => ({
				Quantity: item.Quantity,
				[`${prefix}UnitPrice`]: item.UnitPrice,
				[`${prefix}TotalPrice`]: (item.Quantity as number) * (item.UnitPrice as number),
				Item: { Name: item.Name, Description: item.Description || null, SearchMode: 0 },
				Description: item.Description || null,
			}));
			const payments = rows(this, 'documentPayments', 'payment', i).map(
				({ amount, method, reference }) => {
					const field = paymentReferenceField[method as string];
					return {
						[`${prefix}Amount`]: amount,
						[`Details_${method as string}`]: field && reference ? { [field]: reference } : {},
					};
				},
			);

			return {
				endpoint: '/accounting/documents/create/',
				body: {
					Details: {
						Type: this.getNodeParameter('documentType', i) as number,
						Customer:
							version === 1
								? ((collection(this, 'documentCustomer', i).customerDetails as IDataObject) ?? {})
								: customerDetails(this, 'documentCustomer', i),
						...(version === 1 ? fields : withoutEmpty(fields)),
						...(SendByEmail ? { SendByEmail: { Original: true } } : {}),
					},
					Items: items,
					...(payments.length > 0 ? { Payments: payments } : {}),
					VATIncluded: this.getNodeParameter('vatIncluded', i) as boolean,
				},
			};
		},
		send(i, version) {
			return {
				endpoint: '/accounting/documents/send/',
				body: {
					...documentReference(this, i, version, 'EntityID'),
					EmailAddress: this.getNodeParameter('emailAddress', i) as string,
					Original: true,
					...withoutEmpty(collection(this, 'sendAdditionalFields', i)),
				},
				confirm: { success: true },
			};
		},
		getPdf(i, version) {
			return {
				endpoint: '/accounting/documents/getpdf/',
				body: {
					...documentReference(this, i, version, 'DocumentID'),
					Original: true,
					...collection(this, 'pdfAdditionalFields', i),
				},
				file: true,
			};
		},
		getDetails(i, version) {
			return {
				endpoint: '/accounting/documents/getdetails/',
				body: documentReference(this, i, version, 'DocumentID'),
			};
		},
		cancel(i) {
			return {
				endpoint: '/accounting/documents/cancel/',
				body: {
					DocumentID: idParameter(this, 'documentId', 'Document', i),
					Description: this.getNodeParameter('cancelDescription', i) as string,
				},
			};
		},
		moveToBooks(i) {
			return {
				endpoint: '/accounting/documents/movetobooks/',
				body: { DocumentID: idParameter(this, 'documentId', 'Document', i) },
				confirm: { success: true },
			};
		},
		addExpense(i) {
			const lines = rows(this, 'expenseLines', 'line', i);
			requireRows(this, lines, 'Expense Lines', i);
			const { binaryPropertyName, supplierCompanyNumber, ...fields } = withoutEmpty(
				collection(this, 'expenseAdditionalFields', i),
			);

			const body: IDataObject = {
				Supplier: {
					Name: this.getNodeParameter('supplierName', i) as string,
					SearchMode: 0,
					...(supplierCompanyNumber ? { CompanyNumber: supplierCompanyNumber } : {}),
				},
				Lines: lines.map(({ amount, category }) => ({
					Item: { Name: category, SearchMode: 0 },
					Amount: amount,
				})),
				IsDraft: true,
				...fields,
			};

			return {
				endpoint: '/accounting/documents/addexpense/',
				body,
				attachment: binaryPropertyName as string | undefined,
			};
		},
		getDebt(i, version) {
			return {
				endpoint: '/accounting/documents/getdebt/',
				body: {
					CustomerID: idParameter(this, 'customerId', 'Customer', i),
					...debtBody(this, i, version),
				},
			};
		},
		getDebtReport(i, version) {
			return {
				endpoint: '/accounting/documents/getdebtreport/',
				body: debtBody(this, i, version),
				list: { property: 'Debts', paging: 'none' },
			};
		},
		list(i, version) {
			if (version === 1) {
				return {
					endpoint: '/accounting/documents/list/',
					body: {
						DocumentTypes: [this.getNodeParameter('documentType', i) as number],
						IncludeDrafts: true,
					},
				};
			}
			const { DocumentTypes, DocumentNumberFrom, DocumentNumberTo, ...filters } = withoutEmpty(
				collection(this, 'filters', i),
			);
			return {
				endpoint: '/accounting/documents/list/',
				body: {
					...filters,
					...((DocumentTypes as number[] | undefined)?.length ? { DocumentTypes } : {}),
					...(DocumentNumberFrom ? { DocumentNumberFrom } : {}),
					...(DocumentNumberTo ? { DocumentNumberTo } : {}),
				},
				list: { property: 'Documents', paging: 'paging' },
			};
		},
	},

	general: {
		verifyBankAccount(i) {
			return {
				endpoint: '/accounting/general/verifybankaccount/',
				body: {
					BankCode: this.getNodeParameter('bankCode', i) as number,
					BranchCode: this.getNodeParameter('branchCode', i) as number,
					AccountNumber: this.getNodeParameter('accountNumber', i) as number,
					VerifyBranchNumber: true,
					VerifyLimitedAccount: true,
				},
			};
		},
		getVatRate(i) {
			return {
				endpoint: '/accounting/general/getvatrate/',
				body: { Date: dateParameter(this, i) },
			};
		},
		getExchangeRate(i) {
			return {
				endpoint: '/accounting/general/getexchangerate/',
				body: {
					Date: dateParameter(this, i),
					Currency_From: this.getNodeParameter('currencyFrom', i) as string,
					Currency_To: this.getNodeParameter('currencyTo', i) as string,
				},
			};
		},
		getNextDocumentNumber(i) {
			return {
				endpoint: '/accounting/general/getnextdocumentnumber/',
				body: { Type: this.getNodeParameter('documentType', i) as number },
			};
		},
		setNextDocumentNumber(i) {
			return {
				endpoint: '/accounting/general/setnextdocumentnumber/',
				body: {
					Type: this.getNodeParameter('documentType', i) as number,
					NextDocumentNumber: this.getNodeParameter('nextDocumentNumber', i) as number,
				},
				confirm: { success: true },
			};
		},
		updateSettings(i) {
			const fields = collection(this, 'settingsFields', i);
			requireRows(this, Object.keys(fields), 'Update Fields', i);
			return {
				endpoint: '/accounting/general/updatesettings/',
				body: {
					...fields,
					// Sumit changes an address only when its flag is on, which also allows clearing it
					AccountantEmailSpecified: 'AccountantEmail' in fields,
					DocumentsEmailAddressSpecified: 'DocumentsEmailAddress' in fields,
				},
				confirm: { success: true },
			};
		},
	},

	incomeItem: {
		create(i, version) {
			const fields = collection(this, 'itemAdditionalFields', i);
			return {
				endpoint: '/accounting/incomeitems/create/',
				body: {
					IncomeItem: {
						Name: this.getNodeParameter('itemName', i) as string,
						Price: this.getNodeParameter('itemPrice', i) as number,
						SearchMode: version === 1 ? null : 0,
						...(version === 1 ? fields : withoutEmpty(fields)),
					},
				},
			};
		},
		list() {
			return {
				endpoint: '/accounting/incomeitems/list/',
				body: {},
				list: { property: 'IncomeItems', paging: 'paging' },
			};
		},
	},

	payment: {
		charge(i) {
			return {
				endpoint: '/billing/payments/charge/',
				body: {
					...paymentBody(this, i),
					SendDocumentByEmail: true,
					...withoutEmpty(collection(this, 'chargeAdditionalFields', i)),
				},
			};
		},
		beginRedirect(i) {
			return {
				endpoint: '/billing/payments/beginredirect/',
				body: {
					...paymentBody(this, i),
					RedirectURL: this.getNodeParameter('redirectUrl', i) as string,
					...withoutEmpty(collection(this, 'redirectAdditionalFields', i)),
				},
			};
		},
		get(i) {
			return {
				endpoint: '/billing/payments/get/',
				body: { PaymentID: idParameter(this, 'paymentId', 'Payment', i) },
				record: 'Payment',
			};
		},
		list(i, version) {
			const filters = version === 1 ? {} : withoutEmpty(collection(this, 'filters', i));
			return {
				endpoint: '/billing/payments/list/',
				body: {
					Date_From: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
					Date_To: new Date().toISOString(),
					...filters,
				},
				list: { property: 'Payments', paging: 'startIndex' },
			};
		},
	},

	paymentMethod: {
		getForCustomer(i, version) {
			return {
				endpoint: '/billing/paymentmethods/getforcustomer/',
				body: paymentMethodBody(this, i, version),
			};
		},
		setForCustomer(i, version) {
			return {
				endpoint: '/billing/paymentmethods/setforcustomer/',
				body: {
					...paymentMethodBody(this, i, version),
					SingleUseToken: this.getNodeParameter('singleUseToken', i) as string,
				},
				confirm: { success: true },
			};
		},
		remove(i, version) {
			return {
				endpoint: '/billing/paymentmethods/remove/',
				body: paymentMethodBody(this, i, version),
				confirm: { deleted: true },
			};
		},
	},

	stock: {
		list(i, version) {
			return {
				endpoint: '/stock/stock/list/',
				body: version === 1 ? { ExcludeZeroStock: true } : collection(this, 'filters', i),
				list: { property: 'Stock', paging: 'none' },
			};
		},
	},

	crmData: {
		createEntity(i) {
			return {
				endpoint: '/crm/data/createentity/',
				body: {
					Entity: {
						Folder: String(idParameter(this, 'folder', 'Folder', i)),
						Properties: entityFields(this, i),
					},
				},
			};
		},
		updateEntity(i) {
			return {
				endpoint: '/crm/data/updateentity/',
				body: {
					Entity: {
						ID: idParameter(this, 'entityId', 'Entity ID', i),
						Properties: entityFields(this, i),
					},
					...collection(this, 'entityAdditionalFields', i),
				},
			};
		},
		getEntity(i) {
			return {
				endpoint: '/crm/data/getentity/',
				body: { EntityID: idParameter(this, 'entityId', 'Entity ID', i) },
				record: 'Entity',
			};
		},
		listEntities(i, version) {
			if (version === 1) {
				return { endpoint: '/crm/data/listentities/', body: { LoadProperties: true } };
			}
			const filters = rows(this, 'entityFilters', 'filter', i);
			return {
				endpoint: '/crm/data/listentities/',
				body: {
					Folder: String(idParameter(this, 'folder', 'Folder', i)),
					LoadProperties: true,
					...(filters.length > 0
						? {
								Filters: filters.map(({ name, value, negative }) => ({
									Property: name,
									Value: value,
									Negative: negative ?? false,
								})),
							}
						: {}),
					...collection(this, 'entityListOptions', i),
				},
				list: { property: 'Entities', paging: 'paging' },
			};
		},
		archiveEntity(i) {
			return {
				endpoint: '/crm/data/archiveentity/',
				body: { EntityID: idParameter(this, 'entityId', 'Entity ID', i) },
				confirm: { archived: true },
			};
		},
		deleteEntity(i) {
			return {
				endpoint: '/crm/data/deleteentity/',
				body: { EntityID: idParameter(this, 'entityId', 'Entity ID', i) },
				confirm: { deleted: true },
			};
		},
	},

	crmSchema: {
		getFolder(i, version) {
			return {
				endpoint: '/crm/schema/getfolder/',
				body:
					version === 1
						? {
								Folder: this.getNodeParameter('folder', i) as string,
								IncludeProperties: this.getNodeParameter('includeProperties', i, true) as boolean,
							}
						: {
								Folder: String(idParameter(this, 'folder', 'Folder', i)),
								IncludeProperties: true,
							},
			};
		},
		listFolders(i, version) {
			const filters =
				version === 1
					? { NameFilter: this.getNodeParameter('nameFilter', i, '') as string }
					: collection(this, 'filters', i);
			return {
				endpoint: '/crm/schema/listfolders/',
				body: withoutEmpty(filters),
				list: { property: 'Folders', paging: 'none' },
			};
		},
	},

	crmViews: {
		listViews(i, version) {
			return {
				endpoint: '/crm/views/listviews/',
				body: { FolderID: idParameter(this, version === 1 ? 'folderId' : 'folder', 'Folder', i) },
				list: { property: 'Views', paging: 'none' },
			};
		},
	},

	// Offered in version 1 only, because Sumit no longer documents it
	customerService: {
		createTicket(i) {
			return {
				endpoint: '/customerservice/tickets/create/',
				body: {
					Subject: this.getNodeParameter('ticketSubject', i) as string,
					Description: this.getNodeParameter('ticketDescription', i) as string,
				},
			};
		},
	},

	websitePermissions: {
		setPermission(i) {
			return {
				endpoint: '/website/permissions/set/',
				body: {
					UserID: idParameter(this, 'userId', 'User ID', i),
					Role: this.getNodeParameter('role', i) as string,
				},
				confirm: { success: true },
			};
		},
		removePermission(i) {
			return {
				endpoint: '/website/permissions/remove/',
				body: { UserID: idParameter(this, 'userId', 'User ID', i) },
				confirm: { deleted: true },
			};
		},
	},

	websiteUsers: {
		createUser(i, version) {
			const fields =
				version === 1
					? {
							Phone: this.getNodeParameter('userPhone', i, '') as string,
							SkipActivation: this.getNodeParameter('skipActivation', i, false) as boolean,
						}
					: collection(this, 'userAdditionalFields', i);
			return {
				endpoint: '/website/users/create/',
				body: {
					User: {
						Name: this.getNodeParameter('userName', i) as string,
						EmailAddress: this.getNodeParameter('userEmail', i) as string,
						Password: this.getNodeParameter('userPassword', i) as string,
						...fields,
					},
					Role: this.getNodeParameter('userRole', i) as string,
				},
			};
		},
	},

	company: {
		create(i) {
			if (this.getNodeParameter('approvePayment', i) !== true) {
				throw new NodeOperationError(
					this.getNode(),
					`The parameter 'Approve Payment' is off [item ${i}]`,
					{
						description:
							"Sumit charges for a new company. Turn on 'Approve Payment' to approve the charge.",
						itemIndex: i,
					},
				);
			}
			return {
				endpoint: '/website/companies/create/',
				body: {
					Company: {
						Name: this.getNodeParameter('companyName', i) as string,
						EmailAddress: this.getNodeParameter('companyEmail', i) as string,
						...withoutEmpty(collection(this, 'companyAdditionalFields', i)),
					},
					ApprovePayment: true,
					BizPackage: this.getNodeParameter('companyPlan', i) as string,
				},
			};
		},
		update(i, version) {
			return {
				endpoint: '/website/companies/update/',
				body: {
					Company: {
						...(version === 1 ? { Name: this.getNodeParameter('companyName', i) as string } : {}),
						...collection(this, 'companyUpdateFields', i),
					},
				},
				confirm: { success: true },
			};
		},
		getDetails() {
			return { endpoint: '/website/companies/getdetails/', body: {}, record: 'Company' };
		},
		listQuotas() {
			return {
				endpoint: '/website/companies/listquotas/',
				body: {},
				list: { property: 'Data', paging: 'none' },
			};
		},
	},
};
