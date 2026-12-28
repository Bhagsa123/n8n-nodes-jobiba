'use strict';

// Runs the built package against a made-up Jobiba: no network, no n8n server.
// Before a release the packed package is also installed in n8n itself and every operation is run.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { NodeApiError } = require('n8n-workflow');

const { Jobiba } = require('../dist/nodes/Jobiba/Jobiba.node.js');
const { JobibaHiringTrigger } = require('../dist/nodes/JobibaHiring/JobibaHiringTrigger.node.js');
const { JobibaJobsTrigger } = require('../dist/nodes/JobibaJobs/JobibaJobsTrigger.node.js');
const pkg = require('../package.json');

const node = (credentials, parameters = {}) => ({ id: '1', name: 'Jobiba', type: 'x', typeVersion: 1, position: [0, 0], parameters, credentials });

/** A stand-in for the part of n8n a node talks to. `params` holds only what the editor shows. */
function n8n({ params = {}, answer, credentials, mode = 'trigger', memory = {}, items = [{ json: {} }] }) {
	const calls = [];
	const send = (signedIn) => async (a, b) => {
		const options = signedIn ? b : a;
		calls.push({ ...options, credential: signedIn ? a : undefined });
		return await answer(options, calls.length);
	};
	return {
		calls,
		memory,
		getNode: () => node(credentials, params),
		getInputData: () => items,
		continueOnFail: () => false,
		getMode: () => mode,
		getWorkflowStaticData: () => memory,
		getCredentials: async () => ({ apiKey: 'jbk_test' }),
		getNodeParameter(name, ...rest) {
			const poll = this.getInputData === undefined;
			const fallback = poll ? rest[0] : rest[1];
			const value = params[name] !== undefined ? params[name] : fallback;
			if (value === undefined) throw new Error(`Could not get parameter "${name}"`);
			return value && value.__rl ? value.value : value;
		},
		helpers: {
			httpRequest: send(false),
			httpRequestWithAuthentication: send(true),
			returnJsonArray: (rows) => rows.map((json) => ({ json })),
		},
	};
}
const run = async (Node, context) => (await new Node().execute.call(context))[0].map((item) => item.json);
const poll = async (Trigger, context) => {
	const pollContext = { ...context, getInputData: undefined };
	const out = await new Trigger().poll.call(pollContext);
	return out ? out[0].map((item) => item.json) : null;
};
const path = (call) => `${call.method} ${call.url.replace('https://jobiba.com', '')}`;

test('every request goes to jobiba.com over https, with the package name and no secret in the address', async () => {
	const c = n8n({ params: { resource: 'account', operation: 'getSummary' }, answer: () => ({ dashboardUrl: 'd' }) });
	await run(Jobiba, c);
	assert.equal(path(c.calls[0]), 'GET /api/v1/hiring/summary');
	assert.equal(c.calls[0].credential, 'jobibaHiringOAuth2Api');
	assert.equal(c.calls[0].headers['User-Agent'], 'n8n-nodes-jobiba');
});

test('Post sends filled fields only, turns the skills text into a list and passes the reference', async () => {
	const c = n8n({
		params: {
			resource: 'job', operation: 'post', title: ' Accountant ', description: 'Keeps the books of the firm.', location: 'Pune, India',
			additionalFields: { payMin: '25000', payMax: 0, payCurrency: 'INR', payPeriod: 'MONTH', skills: 'Tally, GST ,', reference: 'row-7', city: '' },
		},
		answer: () => ({ job: { id: 'j1', title: 'Accountant', url: 'u', companyName: 'X' }, existing: true }),
	});
	const [row] = await run(Jobiba, c);
	assert.equal(path(c.calls[0]), 'POST /api/v1/hiring/jobs');
	assert.deepEqual(c.calls[0].body, {
		title: 'Accountant', description: 'Keeps the books of the firm.', location: 'Pune, India',
		salaryMin: 25000, salaryCurrency: 'INR', salaryPeriod: 'MONTH', skills: ['Tally', 'GST'], reference: 'row-7',
	});
	assert.equal(row.alreadyPosted, true);
});

test('a refusal reaches the person in Jobiba\'s own words, also through the error n8n has already made', async () => {
	for (const wrap of [(e) => e, (e) => new NodeApiError(node(), e)]) {
		const c = n8n({
			params: { resource: 'job', operation: 'close', jobId: 'j1' },
			answer: () => { throw wrap(Object.assign(new Error('Request failed with status code 422'), { response: { status: 422, data: { error: 'No job with that ID belongs to your account.' } } })); },
		});
		await assert.rejects(run(Jobiba, c), (error) => error instanceof NodeApiError && error.message === 'No job with that ID belongs to your account.');
	}
});

test('a plan without the operation says so and links the plans', async () => {
	const c = n8n({
		params: { resource: 'job', operation: 'getHealth', jobId: 'j1' },
		answer: () => { throw Object.assign(new Error('403'), { response: { status: 403, data: { error: "This is not part of the account's Jobiba plan.", upgradeUrl: 'https://jobiba.com/employer/dashboard/billing' } } }); },
	});
	await assert.rejects(run(Jobiba, c), (error) => /plan/.test(error.message) && /billing/.test(error.description));
});

test('an email address is sent in the body, never in the web address', async () => {
	const c = n8n({
		params: { resource: 'applicant', operation: 'getAll', limit: 50, filters: { email: 'a@example.com', jobId: { __rl: true, mode: 'list', value: 'j1' } } },
		answer: () => ({ applicants: [], dashboardUrl: 'd' }),
	});
	await run(Jobiba, c);
	assert.equal(path(c.calls[0]), 'POST /api/v1/hiring/applicants/find');
	assert.equal(c.calls[0].qs, undefined);
	assert.deepEqual(c.calls[0].body, { limit: 50, jobId: 'j1', email: 'a@example.com' });
});

test('Get Many leaves withdrawn applications out unless asked', async () => {
	const applicants = [{ id: '1', name: 'A', status: 'APPLIED' }, { id: '2', name: 'B', status: 'APPLIED', withdrawnByCandidate: true }];
	const base = { resource: 'applicant', operation: 'getAll', limit: 50 };
	assert.equal((await run(Jobiba, n8n({ params: { ...base, filters: {} }, answer: () => ({ applicants }) }))).length, 1);
	assert.equal((await run(Jobiba, n8n({ params: { ...base, filters: { withdrawn: true } }, answer: () => ({ applicants }) }))).length, 2);
});

test('job search works without a credential, pages by number and stops at the limit', async () => {
	const jobs = Array.from({ length: 230 }, (_, i) => ({ id: String(i) }));
	const answer = ({ qs }) => ({ jobs: jobs.slice(((qs.page || 1) - 1) * qs.limit, (qs.page || 1) * qs.limit), meta: { nextPage: (qs.page || 1) * qs.limit < jobs.length ? (qs.page || 1) + 1 : null, nextCursor: null } });
	const c = n8n({ params: { authentication: 'none', resource: 'jobSearch', operation: 'search', returnAll: false, limit: 150, filters: { keyword: ' nurse ', level: ['mid', 'senior'], payListed: true, workMode: '' } }, answer });
	const rows = await run(Jobiba, c);
	assert.equal(rows.length, 150);
	assert.equal(new Set(rows.map((r) => r.id)).size, 150);
	assert.deepEqual(c.calls[0].qs, { q: 'nurse', level: 'mid,senior', pay: 'listed', limit: 100 });
	assert.equal(c.calls[0].credential, undefined);
	const all = n8n({ params: { authentication: 'none', resource: 'jobSearch', operation: 'search', returnAll: true, filters: { keyword: '' } }, answer });
	assert.equal((await run(Jobiba, all)).length, 230);
});

test('with an API key the search signs its requests and pages by cursor', async () => {
	const c = n8n({
		credentials: { jobibaJobsApi: { id: '1', name: 'key' } },
		params: { authentication: 'apiKey', resource: 'jobSearch', operation: 'search', returnAll: true, filters: {} },
		answer: ({ qs }) => (qs.cursor ? { jobs: [{ id: 'b' }], meta: {} } : { jobs: [{ id: 'a' }], meta: { nextCursor: 'c1', nextPage: 2 } }),
	});
	assert.deepEqual((await run(Jobiba, c)).map((r) => r.id), ['a', 'b']);
	assert.equal(c.calls[1].qs.cursor, 'c1');
	assert.equal(c.calls[1].credential, 'jobibaJobsApi');
});

test('Authentication "None" sends no key, even when one is still on the node', async () => {
	const c = n8n({
		credentials: { jobibaJobsApi: { id: '1', name: 'key' } },
		params: { authentication: 'none', resource: 'company', operation: 'get', companyName: 'Acme' },
		answer: () => ({ found: false }),
	});
	await run(Jobiba, c);
	assert.equal(c.calls[0].credential, undefined);
});

test('the filters of the hiring lists reach Jobiba, and nothing is sent for the ones left out', async () => {
	const jobId = { __rl: true, mode: 'id', value: 'j1' };
	const lead = (filters) => n8n({ params: { resource: 'lead', operation: 'getAll', limit: 20, filters }, answer: () => ({ leads: [] }) });
	const some = lead({ jobId, applied: false });
	await run(Jobiba, some);
	assert.deepEqual(some.calls[0].qs, { jobId: 'j1', applied: false, limit: 20 });
	const all = lead({});
	await run(Jobiba, all);
	assert.deepEqual(all.calls[0].qs, { limit: 20 });

	const jobs = n8n({ params: { resource: 'job', operation: 'getAll', limit: 10, filters: { status: 'closed' } }, answer: () => ({ jobs: [] }) });
	await run(Jobiba, jobs);
	assert.deepEqual(jobs.calls[0].qs, { status: 'closed', limit: 10, offset: 0 });

	const ranked = { job: { id: 'j1' }, applicants: [{ applicationId: 'a', score: 82 }, { applicationId: 'b', score: 40 }] };
	const top = (filters) => n8n({ params: { resource: 'applicant', operation: 'getTop', jobId: 'j1', limit: 50, filters }, answer: () => ranked });
	assert.equal((await run(Jobiba, top({}))).length, 2);
	assert.equal((await run(Jobiba, top({ minScore: 70 }))).length, 1);

	const move = n8n({ params: { resource: 'applicant', operation: 'move', applicationId: 'a', stage: 'INTERVIEW', additionalFields: { note: 'Strong' } }, answer: () => ({ application: {}, job: {} }) });
	await run(Jobiba, move);
	assert.deepEqual(move.calls[0].body, { status: 'INTERVIEW', note: 'Strong' });
});

/* ───── what n8n's review asks of the descriptions ───── */

const NODES = [Jobiba, JobibaHiringTrigger, JobibaJobsTrigger];

test('one regular node; every optional field sits in a collection', () => {
	const regular = NODES.map((N) => new N().description).filter((d) => !d.group.includes('trigger'));
	assert.deepEqual(regular.map((d) => d.name), ['jobiba']);
	const free = ['resource', 'operation', 'authentication', 'returnAll', 'limit', 'event'];
	for (const field of regular[0].properties)
		assert.ok(free.includes(field.name) || ['collection', 'notice'].includes(field.type) || field.required === true, `${field.name} is optional at the top level`);
});

test('exactly one sign-in shows for each resource, and none for public data without a key', () => {
	const { credentials, properties } = new Jobiba().description;
	const shown = (parameters) => credentials.filter((c) => Object.entries(c.displayOptions.show).every(([name, values]) => values.includes(parameters[name]))).map((c) => c.name);
	const resources = properties.find((p) => p.name === 'resource').options.map((o) => o.value);
	assert.equal(resources.length, 7);
	for (const resource of resources) {
		const isPublic = ['company', 'jobSearch', 'salary'].includes(resource);
		assert.deepEqual(shown({ resource, authentication: 'none' }), isPublic ? [] : ['jobibaHiringOAuth2Api'], resource);
		assert.deepEqual(shown({ resource, authentication: 'apiKey' }), [isPublic ? 'jobibaJobsApi' : 'jobibaHiringOAuth2Api'], resource);
		assert.ok(properties.some((p) => p.name === 'operation' && p.displayOptions.show.resource.includes(resource)), resource);
	}
});

test('no pay figure means no item, never a guess', async () => {
	const c = n8n({ params: { resource: 'salary', operation: 'get', role: 'Unicorn Tamer', additionalFields: {} }, answer: () => ({ available: false }) });
	assert.deepEqual(await run(Jobiba, c), []);
});

/* ───── triggers ───── */

const HOUR = 3_600_000;
const at = (ms) => new Date(ms).toISOString();
const applicant = (id, status = 'APPLIED', more = {}) => ({ id, name: id, status, appliedAt: at(Date.now()), ...more });
const later = (memory) => { memory.checkedAt -= HOUR; };

test('New Applicant: what is there at the start is not sent; a new one is, once', async () => {
	let list = [applicant('a1')];
	const c = n8n({ params: { event: 'newApplicant', jobId: '' }, answer: () => ({ applicants: list }) });
	assert.equal(await poll(JobibaHiringTrigger, c), null);
	later(c.memory);
	list = [applicant('a3'), applicant('a2'), applicant('gone', 'APPLIED', { withdrawnByCandidate: true }), ...list];
	assert.deepEqual((await poll(JobibaHiringTrigger, c)).map((r) => r.id), ['a2', 'a3']);
	later(c.memory);
	assert.equal(await poll(JobibaHiringTrigger, c), null);
});

test('Jobiba is asked at most once in five minutes, whatever poll time is set', async () => {
	const c = n8n({ params: { event: 'newApplicant', jobId: '' }, answer: () => ({ applicants: [] }) });
	await poll(JobibaHiringTrigger, c);
	await poll(JobibaHiringTrigger, c);
	assert.equal(c.calls.length, 1);
	c.memory.checkedAt -= 5 * 60_000;
	await poll(JobibaHiringTrigger, c);
	assert.equal(c.calls.length, 2);
});

test('the same person counts again at the next stage', async () => {
	let list = [applicant('a1', 'SCREENING')];
	const c = n8n({ params: { event: 'stageChanged', jobId: '', stage: 'ANY' }, answer: () => ({ applicants: list }) });
	await poll(JobibaHiringTrigger, c);
	later(c.memory);
	list = [applicant('a1', 'INTERVIEW')];
	assert.equal((await poll(JobibaHiringTrigger, c))[0].stage, 'INTERVIEW');
});

test('a changed setting starts afresh instead of sending old rows', async () => {
	const params = { event: 'newApplicant', jobId: 'one' };
	const c = n8n({ params, answer: ({ qs }) => ({ applicants: [applicant(`${qs.jobId}-1`), applicant(`${qs.jobId}-2`)] }) });
	await poll(JobibaHiringTrigger, c);
	params.jobId = 'two';
	assert.equal(await poll(JobibaHiringTrigger, c), null);
	assert.deepEqual(c.memory.seen.sort(), ['two-1', 'two-2']);
});

test('every hiring event reads only the fields it shows and gives rows in the editor\'s test', async () => {
	const job = { id: 'j1', title: 'Accountant', open: true, applications: 0, postedAt: at(Date.now() - 20 * 24 * HOUR), expiresAt: at(Date.now() + 24 * HOUR) };
	const answers = {
		jobs: { jobs: [job] },
		applicants: { applicants: [applicant('a1', 'INTERVIEW', { interview: { status: 'confirmed', startsAt: at(Date.now()) } })] },
		'jobs/j1/ranked-applicants': { job, applicants: [{ applicationId: 'a1', score: 82 }, { applicationId: 'a2', score: 40 }] },
		leads: { leads: [{ id: 'l1', jobUrl: 'https://jobiba.com/job/x', applied: true }] },
		plan: { plan: { name: 'Free' }, usage: { freeJobs: 3, freeJobsOpen: 2 } },
	};
	const shown = {
		newApplicant: { jobId: '' }, stageChanged: { jobId: '', stage: 'ANY' }, applicationWithdrawn: { jobId: '' }, interviewScheduled: { jobId: '' },
		leadApplied: { jobId: '' }, recommendedApplicant: { jobId: 'j1', minScore: 70 }, jobOpened: {}, jobClosed: {},
		jobClosingSoon: { daysBefore: 3 }, jobWithoutApplicants: { quietDays: 7 }, jobLimitNearlyReached: { slotsLeft: 1 },
	};
	const events = new JobibaHiringTrigger().description.properties.find((p) => p.name === 'event').options.map((o) => o.value);
	assert.deepEqual(events.sort(), Object.keys(shown).sort());
	for (const [event, params] of Object.entries(shown)) {
		const c = n8n({ mode: 'manual', params: { event, ...params }, answer: ({ url }) => answers[url.split('/hiring/')[1]] });
		const strict = { ...c, getNodeParameter(name) { if (!(name in { event, ...params })) throw new Error(`${event} asked for the hidden field ${name}`); return { event, ...params }[name]; } };
		const rows = (await poll(JobibaHiringTrigger, strict)) ?? [];
		assert.equal(rows.length, 1, event);
		assert.deepEqual(c.memory, {}, 'a test in the editor remembers nothing');
	}
});

test('states (closing soon) are sent at the start; an extension counts as a new event', async () => {
	let expiresAt = at(Date.now() + 24 * HOUR);
	const c = n8n({ params: { event: 'jobClosingSoon', daysBefore: 3 }, answer: () => ({ jobs: [{ id: 'j1', title: 'A', expiresAt }] }) });
	assert.equal((await poll(JobibaHiringTrigger, c)).length, 1);
	later(c.memory);
	assert.equal(await poll(JobibaHiringTrigger, c), null);
	later(c.memory);
	expiresAt = at(Date.now() + 60 * HOUR);
	assert.equal((await poll(JobibaHiringTrigger, c)).length, 1);
});

test('New Job: an old job that moves into view when another closes is not new', async () => {
	const start = Date.now();
	let all = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, createdAt: at(start - i * HOUR) }));
	const answer = ({ qs }) => ({ jobs: all.slice(0, qs.limit), meta: { nextPage: null } });
	const c = n8n({ params: { event: 'newJob', filters: { keyword: 'analyst' } }, answer });
	assert.equal(await poll(JobibaJobsTrigger, c), null);
	later(c.memory);
	all = all.filter((j) => j.id !== 'm5');
	assert.equal(await poll(JobibaJobsTrigger, c), null);
	later(c.memory);
	all = [{ id: 'new2', createdAt: at(start + 2 * HOUR) }, { id: 'new1', createdAt: at(start + HOUR) }, ...all];
	assert.deepEqual((await poll(JobibaJobsTrigger, c)).map((r) => r.id), ['new1', 'new2']);
	later(c.memory);
	all = [...Array.from({ length: 40 }, (_, i) => ({ id: `burst${i}`, createdAt: at(start + 100 * HOUR - i * 1000) })), ...all];
	assert.equal((await poll(JobibaJobsTrigger, c)).length, 40, 'more new jobs than one check reads');
});

test('the package has no runtime dependency and names every node and credential', () => {
	assert.equal(pkg.dependencies, undefined);
	assert.equal(pkg.n8n.nodes.length, 3);
	for (const file of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', file)), file);
	const text = JSON.stringify(NODES.map((N) => new N().description));
	assert.doesNotMatch(text, /upgrade|payment|—|–/i);
});
