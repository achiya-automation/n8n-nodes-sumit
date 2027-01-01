import type { INodeProperties } from 'n8n-workflow';
import { crmDataDescription, crmSchemaDescription, crmViewsDescription } from './crm';
import { customerDescription } from './customer';
import { documentDescription } from './document';
import { generalDescription } from './general';
import { incomeItemDescription } from './incomeItem';
import {
	companyDescription,
	customerServiceDescription,
	stockDescription,
	websitePermissionsDescription,
	websiteUsersDescription,
} from './organization';
import { paymentDescription, paymentMethodDescription } from './payment';

export const resourceDescriptions: INodeProperties[] = [
	...companyDescription,
	...crmDataDescription,
	...crmSchemaDescription,
	...crmViewsDescription,
	...customerDescription,
	...customerServiceDescription,
	...documentDescription,
	...generalDescription,
	...incomeItemDescription,
	...paymentDescription,
	...paymentMethodDescription,
	...stockDescription,
	...websitePermissionsDescription,
	...websiteUsersDescription,
];
