import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';
import { addMessages, init, locale } from 'svelte-i18n';
import en from '$lib/locales/en.json';

vi.mock('$app/environment', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/paths', () => ({ base: '' }));
vi.mock('$lib/services/apiClient', () => ({
	apiAxios: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
	apiFetch: vi.fn(),
	apiJson: vi.fn()
}));
// The sections' own children (LAMB LEGATUS settings) use axios directly.
vi.mock('axios', async (original) => {
	const actual = /** @type {any} */ (await original());
	return { ...actual, default: { ...actual.default, get: vi.fn(), put: vi.fn() } };
});
vi.mock('$lib/services/moodleService', () => ({
	getMoodleSettings: vi.fn(),
	configureMoodle: vi.fn()
}));
vi.mock('$lib/services/frontendManage', () => ({ clearWorkspaceDirty: vi.fn() }));
vi.mock('$lib/services/tokenDealerService', () => ({
	getTokenDealerSettings: vi.fn(),
	saveTokenDealerSettings: vi.fn(),
	getTokenDealerUsage: vi.fn()
}));
vi.mock('$lib/services/apiKeysService', () => ({
	getApiAccess: vi.fn(),
	setApiAccess: vi.fn(),
	apiKeysEnabled: vi.fn()
}));
vi.mock('$lib/services/adminService', () => ({
	disableUsersBulk: vi.fn(),
	enableUsersBulk: vi.fn()
}));
vi.mock('$lib/stores/userStore', async () => {
	const { writable } = await import('svelte/store');
	const store = writable({
		isLoggedIn: false,
		token: null,
		name: null,
		email: null,
		owiUrl: null,
		data: null
	});
	return { user: { subscribe: store.subscribe, set: store.set } };
});

import rawAxios from 'axios';
import { goto } from '$app/navigation';
import { apiAxios, apiFetch } from '$lib/services/apiClient';
import { getMoodleSettings } from '$lib/services/moodleService';
import { getTokenDealerSettings, getTokenDealerUsage } from '$lib/services/tokenDealerService';
import { getApiAccess } from '$lib/services/apiKeysService';
import { user } from '$lib/stores/userStore';
import { ORG_SECTIONS } from '$lib/utils/orgSections';
import OrgAdminPage from './OrgAdminPage.svelte';

addMessages('en', en);
init({ fallbackLocale: 'en', initialLocale: 'en' });

const providers = {
	openai: {
		status: 'working',
		model_count: 2,
		models: ['gpt-4o', 'gpt-4o-mini'],
		enabled_models: ['gpt-4o-mini'],
		default_model: 'gpt-4o-mini',
		api_base: 'https://api.openai.com/v1'
	}
};
const dashboard = {
	organization: { id: 9, name: 'Faculty of Science', slug: 'science' },
	stats: {
		total_users: 3,
		active_users: 2,
		disabled_users: 1,
		total_assistants: 4,
		published_assistants: 1,
		total_lti_activities: 2
	},
	api_status: { overall_status: 'working', summary: { total_models: 2 }, providers },
	default_models: {
		global_default: { provider: 'openai', model: 'gpt-4o-mini' },
		small_fast: null
	},
	settings: {
		signup_enabled: true,
		signup_key_set: true,
		api_configured: true,
		lti_creator_enabled: false
	}
};
/** What the organization API answers, by the path of the request. First match wins. */
const answers = [
	['/org-admin/dashboard', dashboard],
	[
		'/org-admin/users',
		[
			{
				id: 1,
				name: 'Ada Admin',
				email: 'ada@example.test',
				user_type: 'creator',
				enabled: true,
				user_config: {}
			},
			{
				id: 2,
				name: 'Tim Teacher',
				email: 'tim@example.test',
				user_type: 'creator',
				enabled: true,
				user_config: {}
			}
		]
	],
	[
		'/org-admin/assistants',
		{
			assistants: [
				{
					id: 5,
					name: 'Algebra tutor',
					owner: 'tim@example.test',
					description: '',
					published: true,
					created_at: 1700000000
				}
			]
		}
	],
	['/assistant-sharing/shares/', []],
	[
		'/lti-activities',
		{
			activities: [
				{
					id: 7,
					activity_name: 'Databases 101',
					resource_link_id: 'rl-7',
					status: 'active',
					assistant_count: 1,
					created_at: 1700000000
				}
			]
		}
	],
	[
		'/org-admin/settings/signup',
		{ signup_enabled: true, signup_key: 'science-2026', signup_key_masked: false }
	],
	[
		'/org-admin/settings/api',
		{
			openai_api_key_set: true,
			openai_base_url: 'https://api.openai.com/v1',
			ollama_base_url: 'http://localhost:11434',
			available_models: { openai: ['gpt-4o', 'gpt-4o-mini'] },
			model_limits: {},
			selected_models: { openai: ['gpt-4o-mini'] },
			default_models: { openai: 'gpt-4o-mini' },
			global_default_model: { provider: 'openai', model: 'gpt-4o-mini' },
			small_fast_model: { provider: '', model: '' }
		}
	],
	[
		'/org-admin/settings/kb/embeddings-config',
		{
			vendor: 'openai',
			model: 'text-embedding-3-small',
			api_endpoint: '',
			apikey_configured: true,
			apikey_masked: 'sk-****',
			config_source: 'env'
		}
	],
	[
		'/org-admin/settings/kb',
		{
			url: 'http://kb:9090',
			api_key_set: true,
			embedding_model: '',
			collection_defaults: { chunk_size: 1000, chunk_overlap: 200 }
		}
	],
	['/assistant-defaults', { connector: 'openai', llm: 'gpt-4o-mini' }],
	[
		'/org-admin/settings/lti-creator',
		{
			has_key: true,
			oauth_consumer_key: 'science_creator',
			enabled: true,
			launch_url: 'http://localhost/lamb/v1/lti_creator/launch',
			created_at: 1700000000
		}
	]
];
/** @param {string} path */
const requestsTo = (path) => apiAxios.get.mock.calls.filter(([url]) => url.includes(path));

/** What each section shows once its data has arrived. */
const shows = {
	dashboard: async () => {
		await screen.findByText('Default Models');
		expect(screen.getByText('Quick Settings')).toBeInTheDocument();
		expect(screen.getByText('3')).toBeInTheDocument();
	},
	users: async () => {
		await screen.findByText('tim@example.test');
		expect(screen.getByRole('heading', { name: 'Manage Users' })).toBeInTheDocument();
		expect(screen.getByLabelText('Search')).toBeInTheDocument();
	},
	assistants: async () => {
		await screen.findByText('Algebra tutor');
		expect(screen.getByRole('heading', { name: 'Organization Assistants' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Manage Sharing' })).toBeInTheDocument();
	},
	api: async () => {
		await screen.findByText('1 of 2 models enabled');
		expect(screen.getByLabelText('OpenAI API Key')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Update API Settings' })).toBeInTheDocument();
		expect(screen.getByRole('heading', { name: 'LAMB LEGATUS' })).toBeInTheDocument();
	},
	kb: async () => {
		await waitFor(() =>
			expect(screen.getByLabelText(/KB Server URL/)).toHaveValue('http://kb:9090')
		);
		expect(screen.getByRole('button', { name: 'Update KB Settings' })).toBeInTheDocument();
	},
	defaults: async () => {
		await waitFor(() =>
			expect(screen.getByLabelText('assistant_defaults (JSON)').value).toContain(
				'"connector": "openai"'
			)
		);
		expect(screen.getByRole('button', { name: 'Save Assistant Defaults' })).toBeInTheDocument();
	},
	general: async () => {
		await waitFor(() => expect(screen.getByLabelText(/Signup Key/)).toHaveValue('science-2026'));
		expect(screen.getByRole('button', { name: 'Update Signup Settings' })).toBeInTheDocument();
		expect(getApiAccess).toHaveBeenCalledWith('science');
	},
	'lti-creator': async () => {
		await screen.findByRole('button', { name: 'Update LTI Settings' });
		expect(screen.getByLabelText('OAuth Consumer Key')).toHaveValue('science_creator');
		expect(screen.getByRole('button', { name: 'Delete LTI Key' })).toBeInTheDocument();
	},
	'lti-activities': async () => {
		await screen.findByText('Databases 101');
		expect(screen.getByRole('heading', { name: 'LTI Activities' })).toBeInTheDocument();
	},
	moodle: async () => {
		await waitFor(() => expect(getMoodleSettings).toHaveBeenCalledWith('science'));
	},
	'token-dealer': async () => {
		await waitFor(() => expect(getTokenDealerSettings).toHaveBeenCalledWith('science'));
	}
};

describe('organization administration', () => {
	beforeEach(() => {
		cleanup();
		vi.clearAllMocks();
		locale.set('en');
		localStorage.setItem('userToken', 'session-token');
		user.set({
			isLoggedIn: true,
			token: 'session-token',
			name: 'Ada Admin',
			email: 'ada@example.test',
			owiUrl: null,
			data: { organization: { id: 9, name: 'Faculty of Science' } }
		});
		apiAxios.get.mockImplementation(async (/** @type {string} */ url) => {
			const found = answers.find(([path]) => url.includes(/** @type {string} */ (path)));
			if (!found) throw new Error(`No answer for ${url}`);
			return { data: JSON.parse(JSON.stringify(found[1])) };
		});
		rawAxios.get.mockResolvedValue({
			data: { settings: {}, models: {}, inherited_model: {}, warnings: [], pack_lines: [] }
		});
		apiFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
		getApiAccess.mockResolvedValue({ api_access: true });
		getMoodleSettings.mockResolvedValue({
			settings: {
				enabled: false,
				base_url: '',
				mode: 'readonly',
				write_groups: [],
				allow_grade_write: false
			}
		});
		getTokenDealerSettings.mockResolvedValue({
			settings: {
				enabled: false,
				policy: 'per_student',
				teacher_allowance_tokens: null,
				models: [],
				slot_minutes: 10,
				timezone: 'UTC',
				teacher_allowances: {}
			},
			proxy_models: []
		});
		getTokenDealerUsage.mockResolvedValue({ teachers: [] });
	});

	it('covers every section there is', () => {
		expect(Object.keys(shows).sort()).toEqual([...ORG_SECTIONS].sort());
	});

	it.each(ORG_SECTIONS)(
		'shows the %s section of the organization named in the header',
		async (section) => {
			render(OrgAdminPage, { org: 'science', section });

			await shows[/** @type {keyof typeof shows} */ (section)]();
			await waitFor(() => expect(document.querySelector('[data-managed-org]')).toHaveTextContent('Faculty of Science'));
			expect(requestsTo('/org-admin/dashboard').map(([url]) => url)).toEqual([
				'/creator/admin/org-admin/dashboard?org=science'
			]);
			expect(screen.queryByText('Not your organization')).not.toBeInTheDocument();
			expect(screen.queryAllByRole('button', { name: 'Create User' })).toHaveLength(
				section === 'users' ? 1 : 0
			);
		}
	);

	it('opens the form of a new user from the button in the page header', async () => {
		render(OrgAdminPage, { org: 'science', section: 'users' });
		await screen.findByText('tim@example.test');

		await fireEvent.click(screen.getByRole('button', { name: 'Create User' }));

		expect(await screen.findByRole('dialog')).toBeInTheDocument();
	});

	it('loads each section when it is opened, and the dashboard data only once', async () => {
		const { rerender } = render(OrgAdminPage, { org: 'science', section: 'users' });
		await shows.users();

		await rerender({ org: 'science', section: 'kb' });
		await shows.kb();
		expect(screen.queryByText('tim@example.test')).not.toBeInTheDocument();
		await rerender({ org: 'science', section: 'users' });
		await shows.users();

		expect(requestsTo('/org-admin/users')).toHaveLength(2);
		expect(requestsTo('/org-admin/dashboard')).toHaveLength(1);
		// The General section is the only one that reads the signup settings.
		expect(requestsTo('/settings/signup')).toHaveLength(0);
	});

	it('says so when the organization is not the one of the session', async () => {
		user.set({
			isLoggedIn: true,
			token: 'session-token',
			name: 'Root',
			email: 'root@example.test',
			owiUrl: null,
			data: { organization: { id: 1 } }
		});
		render(OrgAdminPage, { org: 'science', section: 'dashboard' });

		expect(await screen.findByText('Not your organization')).toBeInTheDocument();
	});

	it('sends a visitor without a session to the login page and asks nothing', async () => {
		user.set({ isLoggedIn: false, token: null, name: null, email: null, owiUrl: null, data: null });
		render(OrgAdminPage, { org: 'science', section: 'users' });

		await waitFor(() => expect(goto).toHaveBeenCalledWith('/auth', { replaceState: true }));
		expect(apiAxios.get).not.toHaveBeenCalled();
	});
});
