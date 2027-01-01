'use strict';

const assert = require('node:assert/strict');
const { after, before, beforeEach, describe, it } = require('node:test');
const { SumitTrigger } = require('../dist/nodes/SumitTrigger/SumitTrigger.node.js');
const { context, ok, startSumit } = require('./helpers.js');

const node = new SumitTrigger();
const { checkExists, create, delete: remove } = node.webhookMethods.default;
const routes = {};
let sumit;

before(async () => (sumit = await startSumit(routes)));
after(() => sumit.stop());
beforeEach(() => {
	routes['/triggers/triggers/subscribe/'] = ok();
	routes['/triggers/triggers/unsubscribe/'] = ok();
	sumit.calls.length = 0;
});

const make = (parameters, version = 2) =>
	context({ node, version, parameters, baseUrl: sumit.baseUrl });

describe('Sumit Trigger', () => {
	it('subscribes, recognizes its subscription and unsubscribes', async () => {
		const ctx = make({ event: 'Create', folder: { mode: 'id', value: '12' } });

		assert.equal(await checkExists.call(ctx), false);
		assert.equal(await create.call(ctx), true);
		assert.equal(await checkExists.call(ctx), true);
		assert.equal(await remove.call(ctx), true);
		assert.equal(await checkExists.call(ctx), false);

		const URL = 'https://n8n.example.com/webhook/1';
		const Credentials = { CompanyID: 1, APIKey: 'test-key' };
		assert.deepEqual(sumit.calls, [
			{
				path: '/triggers/triggers/subscribe/',
				body: { Credentials, URL, Folder: '12', TriggerType: 'Create' },
			},
			{ path: '/triggers/triggers/unsubscribe/', body: { Credentials, URL } },
		]);
	});

	it('does not activate when Sumit refuses the subscription', async () => {
		routes['/triggers/triggers/subscribe/'] = { Status: 1, UserErrorMessage: 'Triggers are off' };
		const ctx = make({ event: 'Create', folder: { mode: 'id', value: '12' } });
		await assert.rejects(create.call(ctx), { name: 'NodeApiError', message: /Triggers are off/ });
		assert.equal(await checkExists.call(ctx), false);
	});

	it('logs a webhook that could not be removed', async () => {
		routes['/triggers/triggers/unsubscribe/'] = { Status: 2, UserErrorMessage: 'Busy' };
		const ctx = make({ event: 'Create', folder: { mode: 'id', value: '12' } });
		assert.equal(await remove.call(ctx), false);
		assert.equal(ctx.warnings.length, 1);
	});

	it('translates the events of version 1, and explains what is missing', async () => {
		await create.call(make({ triggerType: 'CrmEntityUpdated', folder: 'Leads', viewId: 3 }, 1));
		assert.equal(sumit.calls[0].body.TriggerType, 'Update');
		assert.equal(sumit.calls[0].body.View, 3);
		await assert.rejects(create.call(make({ triggerType: 'DocumentCreated' }, 1)), {
			name: 'NodeOperationError',
		});
	});

	it('passes the received data on', async () => {
		const ctx = { ...make({}), getBodyData: () => ({ EntityID: 5 }) };
		const { workflowData } = await node.webhook.call(ctx);
		assert.deepEqual(workflowData, [[{ json: { EntityID: 5 } }]]);
	});
});
