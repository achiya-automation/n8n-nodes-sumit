'use strict';

const assert = require('node:assert/strict');
const { it } = require('node:test');
const { SumitApi } = require('../dist/credentials/SumitApi.credentials.js');

const credential = new SumitApi();

it('adds the credentials to the body and keeps the rest of it', async () => {
	const { body } = await credential.authenticate(
		{ companyId: '12', apiKey: 'test-key' },
		{ url: 'https://api.sumit.co.il/', body: { Date: '2027-01-01' } },
	);
	assert.deepEqual(body, {
		Credentials: { CompanyID: 12, APIKey: 'test-key' },
		Date: '2027-01-01',
	});
});

it('fails the credential test on both refusal codes of Sumit', () => {
	assert.deepEqual(
		credential.test.rules.map(({ properties }) => [properties.key, properties.value]),
		[
			['Status', 1],
			['Status', 2],
		],
	);
});
