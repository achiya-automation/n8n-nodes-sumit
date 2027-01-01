'use strict';

const http = require('node:http');
const { SumitApi } = require('../dist/credentials/SumitApi.credentials.js');

const ok = (Data = null) => ({
	Status: 0,
	UserErrorMessage: null,
	TechnicalErrorDetails: null,
	Data,
});

/** A local stand-in for api.sumit.co.il. `routes` maps a path to an answer, or to a function of the body. */
async function startSumit(routes) {
	const calls = [];
	const server = http.createServer((req, res) => {
		let raw = '';
		req.on('data', (chunk) => (raw += chunk));
		req.on('end', () => {
			const body = JSON.parse(raw || '{}');
			calls.push({ path: req.url, body });
			const route = routes[req.url];
			const answer = typeof route === 'function' ? route(body) : route;
			if (Buffer.isBuffer(answer)) {
				res.setHeader('Content-Type', 'application/pdf');
				return res.end(answer);
			}
			if (answer === undefined) res.statusCode = 404;
			if (answer?.httpStatus) res.statusCode = answer.httpStatus;
			res.setHeader('Content-Type', 'application/json');
			res.end(JSON.stringify(answer ?? {}));
		});
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	return {
		calls,
		baseUrl: `http://127.0.0.1:${server.address().port}`,
		stop: () => new Promise((resolve) => server.close(resolve)),
	};
}

/** Sends a request the way n8n does: the credential adds the authentication, then the request goes out. */
async function request(credentials, options) {
	const signed = await new SumitApi().authenticate(credentials, { ...options });
	const response = await fetch(signed.url, {
		method: signed.method,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(signed.body),
	});
	if (!response.ok && !options.ignoreHttpStatusErrors) {
		throw new Error(`Request failed with status code ${response.status}`);
	}
	const body =
		signed.encoding === 'arraybuffer'
			? Buffer.from(await response.arrayBuffer())
			: await response.json();
	return options.returnFullResponse ? { body, statusCode: response.status } : body;
}

function isShown(property, values, version) {
	const show = property.displayOptions?.show ?? {};
	return Object.entries(show).every(([name, allowed]) =>
		allowed.includes(name === '@version' ? version : values[name]),
	);
}

/**
 * The parts of the n8n execution context that the nodes use. Like n8n, it knows only the
 * parameters that the editor shows, and refuses to read a parameter that is not shown.
 */
function context({
	node,
	version = 2,
	parameters,
	baseUrl,
	items = [{ json: {} }],
	continueOnFail = false,
}) {
	const credentials = { companyId: 1, apiKey: 'test-key', baseUrl };
	const staticData = {};
	const warnings = [];

	const values = { ...parameters };
	// Repeated, because showing one parameter can depend on the default of another
	for (let pass = 0; pass < 4; pass++) {
		for (const property of node.description.properties) {
			if (!(property.name in values) && isShown(property, values, version)) {
				values[property.name] = property.default;
			}
		}
	}
	const shown = new Set(
		node.description.properties.filter((p) => isShown(p, values, version)).map((p) => p.name),
	);

	const read = (name, fallback) => {
		if (shown.has(name)) return values[name];
		if (fallback !== undefined) return fallback;
		throw new Error(`Could not get parameter "${name}"`);
	};

	return {
		staticData,
		warnings,
		getNode: () => ({
			id: '1',
			name: node.description.displayName,
			type: node.description.name,
			typeVersion: version,
			position: [0, 0],
			parameters: {},
		}),
		getInputData: () => items,
		getCredentials: async () => credentials,
		continueOnFail: () => continueOnFail,
		getNodeWebhookUrl: () => 'https://n8n.example.com/webhook/1',
		getWorkflowStaticData: () => staticData,
		logger: { warn: (message) => warnings.push(message) },
		getNodeParameter(name, second, third) {
			// Hooks pass (name, fallback), and execution passes (name, itemIndex, fallback)
			return node.execute ? read(name, third) : read(name, second);
		},
		helpers: {
			httpRequestWithAuthentication: async (_type, options) => await request(credentials, options),
			assertBinaryData: (i, name) => items[i].binary[name],
			getBinaryDataBuffer: async (i, name) => Buffer.from(items[i].binary[name].data, 'base64'),
			prepareBinaryData: async (data, fileName, mimeType) => ({
				data: data.toString('base64'),
				fileName,
				mimeType,
			}),
			returnJsonArray: (data) => [].concat(data).map((json) => ({ json })),
		},
	};
}

module.exports = { context, isShown, ok, startSumit };
