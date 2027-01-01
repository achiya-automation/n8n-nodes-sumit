import type { IDataObject } from 'n8n-workflow';

const pick = (record: IDataObject, fields: string[]): IDataObject =>
	Object.fromEntries(fields.map((field) => [field, record[field]]));

const customer = (record: IDataObject) =>
	pick(record, [
		'ID',
		'Name',
		'EmailAddress',
		'Phone',
		'CompanyNumber',
		'ExternalIdentifier',
		'Address',
		'City',
		'ZipCode',
		'NoVAT',
	]);

const payment = (record: IDataObject) =>
	pick(record, [
		'ID',
		'CustomerID',
		'Date',
		'ValidPayment',
		'StatusDescription',
		'Amount',
		'Currency',
		'AuthNumber',
		'DocumentID',
		'ExternalIdentifier',
	]);

/** At most 10 fields per record, for the operations that offer `Simplify`. */
export const simplifiers: Record<string, ((record: IDataObject) => IDataObject) | undefined> = {
	'customer.get': customer,
	'customer.getAll': customer,
	'payment.get': payment,
	'payment.list': payment,
	'document.list': (record) =>
		pick(record, [
			'DocumentID',
			'DocumentNumber',
			'Type',
			'Date',
			'CustomerID',
			'CustomerName',
			'DocumentValue',
			'IsDraft',
			'IsClosed',
			'DocumentDownloadURL',
		]),
	'document.getDetails': (record) => {
		const document = (record.Document as IDataObject | null) ?? {};
		const owner = (document.Customer as IDataObject | null) ?? {};
		return {
			...pick(record, ['DocumentID', 'DocumentNumber']),
			...pick(document, ['Type', 'Date']),
			CustomerID: owner.ID,
			CustomerName: owner.Name,
			...pick(document, ['DocumentValue', 'IsDraft']),
			...pick(record, ['DocumentDownloadURL', 'Items']),
		};
	},
	// Leaves out the reusable card token and the ID number of the card holder
	'paymentMethod.getForCustomer': (record) =>
		pick((record.PaymentMethod as IDataObject | null) ?? {}, [
			'ID',
			'CustomerID',
			'Type',
			'CreditCard_LastDigits',
			'CreditCard_ExpirationMonth',
			'CreditCard_ExpirationYear',
			'DirectDebit_Bank',
			'DirectDebit_Branch',
			'DirectDebit_ExpirationDate',
		]),
	'company.getDetails': (record) =>
		pick(record, [
			'Name',
			'EmailAddress',
			'Phone',
			'CorporateNumber',
			'CompanyType',
			'Address',
			'Country',
			'Website',
			'Title',
			'DocumentsEmailAddress',
		]),
};
