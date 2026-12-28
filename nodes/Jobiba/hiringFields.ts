import type { INodeProperties } from 'n8n-workflow';

import { applicantField, jobField, STAGE_OPTIONS } from '../shared/hiring';
import { JOB_TYPE_OPTIONS, WORK_MODE_OPTIONS } from '../shared/jobSearch';

const show = (resource: string, ...operation: string[]) => ({
	displayOptions: { show: { resource: [resource], operation } },
});

const NOT_SET = { name: 'Not Set', value: '' };

const LEVEL_OPTIONS = [
	{ name: 'Director', value: 'DIRECTOR' },
	{ name: 'Entry Level', value: 'ENTRY_LEVEL' },
	{ name: 'Executive', value: 'EXECUTIVE' },
	{ name: 'Mid Level', value: 'MID_LEVEL' },
	{ name: 'Senior Level', value: 'SENIOR_LEVEL' },
];

const payFields: INodeProperties[] = [
	{
		displayName: 'Pay Currency',
		name: 'payCurrency',
		type: 'string',
		default: '',
		placeholder: 'e.g. INR',
		description: 'Three letters. Needed with any pay amount.',
	},
	{
		displayName: 'Pay From',
		name: 'payMin',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'A job in India needs Pay From or Pay To',
	},
	{
		displayName: 'Pay Period',
		name: 'payPeriod',
		type: 'options',
		default: 'MONTH',
		options: [
			{ name: 'Day', value: 'DAY' },
			{ name: 'Hour', value: 'HOUR' },
			{ name: 'Month', value: 'MONTH' },
			{ name: 'Week', value: 'WEEK' },
			{ name: 'Year', value: 'YEAR' },
		],
	},
	{
		displayName: 'Pay To',
		name: 'payMax',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
	},
];

const titleField: INodeProperties = {
	displayName: 'Job Title',
	name: 'title',
	type: 'string',
	default: '',
	placeholder: 'e.g. Accounts Executive',
};
const descriptionField: INodeProperties = {
	displayName: 'Description',
	name: 'description',
	type: 'string',
	typeOptions: { rows: 6 },
	default: '',
	description: 'Duties, requirements and benefits. At least 20 characters.',
};
const locationField: INodeProperties = {
	displayName: 'Location',
	name: 'location',
	type: 'string',
	default: '',
	placeholder: 'e.g. Pune, India',
	description: 'As shown on the job',
};
const skillsField: INodeProperties = {
	displayName: 'Skills',
	name: 'skills',
	type: 'string',
	default: '',
	placeholder: 'e.g. Tally, GST, Excel',
	description: 'Separated by commas',
};

const byName = (fields: INodeProperties[]) =>
	[...fields].sort((a, b) => a.displayName.localeCompare(b.displayName));

/** Optional on Post, and what Update may change besides title, description and location. */
const jobDetails: INodeProperties[] = [
	{
		displayName: 'Apply Link',
		name: 'applyUrl',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com/careers/accounts',
		description:
			'Only if people apply on your own site. Leave empty to take applications on Jobiba.',
	},
	{
		displayName: 'Experience Level',
		name: 'experienceLevel',
		type: 'options',
		default: '',
		options: [...LEVEL_OPTIONS.slice(0, 4), NOT_SET, ...LEVEL_OPTIONS.slice(4)],
	},
	{
		displayName: 'Job Type',
		name: 'jobType',
		type: 'options',
		default: '',
		options: [...JOB_TYPE_OPTIONS.slice(0, 4), NOT_SET, ...JOB_TYPE_OPTIONS.slice(4)],
	},
	{
		displayName: 'Office Address',
		name: 'officeAddress',
		type: 'string',
		default: '',
		description:
			'Building, street and area. Shown with the job. No phone number, email or web address.',
	},
	...payFields,
	{
		displayName: 'Postcode',
		name: 'postalCode',
		type: 'string',
		default: '',
		description: 'Postcode of the office address. Six digits for a place in India.',
	},
	skillsField,
	{
		displayName: 'Work Mode',
		name: 'workMode',
		type: 'options',
		default: '',
		options: [WORK_MODE_OPTIONS[0], NOT_SET, ...WORK_MODE_OPTIONS.slice(1)],
	},
];

const limitField = (max: number): INodeProperties => ({
	displayName: 'Limit',
	name: 'limit',
	type: 'number',
	typeOptions: { minValue: 1, ...(max ? { maxValue: max } : {}) },
	default: 50,
	description: 'Max number of results to return',
});

/** The employer account: its jobs, applicants and leads. Sign-in: OAuth2. */
export const hiringFields: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get Hiring Summary',
				value: 'getSummary',
				description:
					'Get open jobs, applicants by stage, and job views and apply clicks of the last 30 days',
				action: 'Get a hiring summary',
			},
		],
		default: 'getSummary',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['applicant'] } },
		options: [
			{
				name: 'Add Note',
				value: 'addNote',
				description: 'Add an internal note. The candidate never sees it and nobody is emailed.',
				action: 'Add a note to an applicant',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get the newest applicants of one job or of every job',
				action: 'Get many applicants',
			},
			{
				name: 'Get Top',
				value: 'getTop',
				description:
					'Get the best-fitting applicants of a job, with reasons and gaps. Nobody is moved or emailed.',
				action: 'Get the top applicants of a job',
			},
			{
				name: 'Move to Stage',
				value: 'move',
				description:
					'Move an applicant to a hiring stage. The candidate is emailed for most stages.',
				action: 'Move an applicant to a stage',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Close',
				value: 'close',
				description: 'Close a job to new applicants',
				action: 'Close a job',
			},
			{
				name: 'Draft',
				value: 'draft',
				description:
					'Write a job post draft from a short brief, using only the facts you give. Posts nothing.',
				action: 'Draft a job post',
			},
			{
				name: 'Extend',
				value: 'extend',
				description: 'Move the closing date of a job further away',
				action: 'Extend a job',
			},
			{
				name: 'Get Health',
				value: 'getHealth',
				description:
					'Get what holds a job back and what to do: pay, title, ad text and applicants so far',
				action: 'Get what holds a job back',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get your own jobs',
				action: 'Get many of your jobs',
			},
			{
				name: 'Post',
				value: 'post',
				description: 'Post a job on Jobiba, within the job limit of your plan',
				action: 'Post a job',
			},
			{
				name: 'Reopen',
				value: 'reopen',
				description: 'Reopen a closed job, within the job limit of your plan',
				action: 'Reopen a job',
			},
			{
				name: 'Score',
				value: 'score',
				description:
					'Score a job, or a draft, on clarity, pay, skills and wording, with what to fix',
				action: 'Score a job post',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Change the fields you fill in on one of your jobs',
				action: 'Update a job',
			},
		],
		default: 'post',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['lead'] } },
		options: [
			{
				name: 'Add',
				value: 'add',
				description:
					'Add a person from your own form or ad to one of your jobs. The lead is not contacted.',
				action: 'Add a lead to a job',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Get your leads and whether each has applied',
				action: 'Get many leads',
			},
		],
		default: 'add',
	},

	/* ───── job: post ───── */
	{ ...titleField, required: true, ...show('job', 'post') },
	{ ...descriptionField, required: true, ...show('job', 'post') },
	{ ...locationField, required: true, ...show('job', 'post') },
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		...show('job', 'post'),
		options: byName([
			...jobDetails,
			{ displayName: 'City', name: 'city', type: 'string', default: '' },
			{
				displayName: 'Client',
				name: 'client',
				type: 'string',
				default: '',
				description:
					'Recruitment agency accounts only: the client this job is for. A private label; the public job says the client is confidential.',
			},
			{ displayName: 'Closes On', name: 'expiresAt', type: 'dateTime', default: '' },
			{ displayName: 'Country', name: 'country', type: 'string', default: '' },
			{
				displayName: 'State or Region',
				name: 'state',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Your Reference',
				name: 'reference',
				type: 'string',
				default: '',
				description:
					'Your own ID for this job, for example the row ID. The same reference never posts twice: it returns the job already posted.',
			},
		]),
	},

	/* ───── job: operations on one job ───── */
	{
		...jobField(true, 'The job to work with'),
		...show('job', 'close', 'extend', 'getHealth', 'reopen', 'update'),
	},
	{
		displayName: 'Days',
		name: 'days',
		type: 'number',
		required: true,
		typeOptions: { minValue: 1, maxValue: 90 },
		default: 30,
		description: 'How many days the job stays open, from 1 to 90',
		...show('job', 'extend', 'reopen'),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		...show('job', 'update'),
		options: byName([titleField, descriptionField, locationField, ...jobDetails]),
	},

	/* ───── job: get many ───── */
	{ ...limitField(0), ...show('job', 'getAll') },
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		...show('job', 'getAll'),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'active',
				options: [
					{ name: 'Closed', value: 'closed' },
					{ name: 'Open', value: 'active' },
				],
			},
		],
	},

	/* ───── job: draft ───── */
	{
		displayName: 'Role',
		name: 'role',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Accounts Executive',
		...show('job', 'draft'),
	},
	{
		displayName: 'Brief',
		name: 'brief',
		type: 'collection',
		placeholder: 'Add Fact',
		default: {},
		...show('job', 'draft'),
		options: byName([
			{
				displayName: 'About the Team',
				name: 'aboutTeam',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
			},
			{
				displayName: 'Benefits',
				name: 'benefits',
				type: 'string',
				default: '',
				description: 'Separated by commas',
			},
			{
				displayName: 'Level',
				name: 'level',
				type: 'string',
				default: '',
				placeholder: 'e.g. Senior',
			},
			{ ...locationField, description: 'Where the work is done' },
			{
				displayName: 'Must Haves',
				name: 'mustHaves',
				type: 'string',
				default: '',
				description: 'Separated by commas',
			},
			{
				displayName: 'Nice to Have',
				name: 'niceToHaves',
				type: 'string',
				default: '',
				description: 'Separated by commas',
			},
			...payFields.map((field) =>
				field.name === 'payMin'
					? { ...field, description: 'Lowest pay to state in the draft' }
					: field,
			),
			{
				displayName: 'Work Mode',
				name: 'workMode',
				type: 'options',
				default: '',
				options: [WORK_MODE_OPTIONS[0], NOT_SET, ...WORK_MODE_OPTIONS.slice(1)],
			},
		]),
	},

	/* ───── job: score ───── */
	{
		displayName: 'What to Score',
		name: 'scoreSource',
		type: 'options',
		required: true,
		default: 'job',
		options: [
			{ name: 'A Draft', value: 'draft' },
			{ name: 'One of Your Jobs', value: 'job' },
		],
		...show('job', 'score'),
	},
	{
		...jobField(true, 'The job to score'),
		displayOptions: { show: { resource: ['job'], operation: ['score'], scoreSource: ['job'] } },
	},
	{
		...titleField,
		required: true,
		displayOptions: { show: { resource: ['job'], operation: ['score'], scoreSource: ['draft'] } },
	},
	{
		...descriptionField,
		required: true,
		displayOptions: { show: { resource: ['job'], operation: ['score'], scoreSource: ['draft'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['job'], operation: ['score'], scoreSource: ['draft'] } },
		options: byName([
			locationField,
			...payFields.filter((field) => field.name !== 'payPeriod'),
			skillsField,
		]),
	},

	/* ───── applicants ───── */
	{ ...applicantField, ...show('applicant', 'addNote', 'move') },
	{
		displayName: 'Stage',
		name: 'stage',
		type: 'options',
		required: true,
		default: 'SCREENING',
		options: STAGE_OPTIONS,
		description: 'The candidate is emailed for most stages, as on Jobiba itself',
		...show('applicant', 'move'),
	},
	{
		displayName: 'Note',
		name: 'note',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		description: 'Up to 1,000 characters, for your team only',
		...show('applicant', 'addNote'),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		...show('applicant', 'move'),
		options: [
			{
				displayName: 'Note for Your Team',
				name: 'note',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				description: 'Up to 1,000 characters. The candidate never sees it.',
			},
		],
	},
	{ ...jobField(true, 'The job whose applicants are ranked'), ...show('applicant', 'getTop') },
	{ ...limitField(50), ...show('applicant', 'getAll', 'getTop') },
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		...show('applicant', 'getTop'),
		options: [
			{
				displayName: 'Lowest Score',
				name: 'minScore',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 100 },
				default: 70,
				description:
					'From 0 to 100. Without this filter everyone is returned, best first. Jobiba recommends a shortlist from 70.',
			},
		],
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		...show('applicant', 'getAll'),
		options: [
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				description:
					'The exact address of a person you already know, to see whether they applied. Results never carry an email.',
			},
			{
				displayName: 'Include Withdrawn',
				name: 'withdrawn',
				type: 'boolean',
				default: false,
				description: 'Whether to include applications the candidate has withdrawn',
			},
			jobField(false, 'Only applicants of this job. Without it: every job of yours.'),
			{
				displayName: 'Stage',
				name: 'stage',
				type: 'options',
				default: '',
				options: [{ name: 'Any', value: '' }, ...STAGE_OPTIONS],
			},
		],
	},

	/* ───── leads ───── */
	{ ...jobField(true, 'The job this person is a lead for'), ...show('lead', 'add') },
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		description: 'The address the person gave you',
		...show('lead', 'add'),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		...show('lead', 'add'),
		options: [
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'Phone', name: 'phone', type: 'string', default: '' },
			{
				displayName: 'What They Agreed To',
				name: 'consent',
				type: 'string',
				default: '',
				placeholder: 'e.g. Ticked "contact me about jobs"',
				description: 'As your form recorded it',
			},
			{
				displayName: 'Where They Came From',
				name: 'source',
				type: 'string',
				default: '',
				placeholder: 'e.g. Lead ad form, November',
			},
			{
				displayName: 'Your Note',
				name: 'note',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
			},
		],
	},
	{ ...limitField(50), ...show('lead', 'getAll') },
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		...show('lead', 'getAll'),
		options: [
			{
				displayName: 'Applied',
				name: 'applied',
				type: 'boolean',
				default: false,
				description:
					'Whether to return the leads who applied (on) or the ones who have not applied (off). Without this filter: all leads.',
			},
			jobField(false, 'Only leads of this job. Without it: every job of yours.'),
		],
	},
];
