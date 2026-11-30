/**
 * The sections of organization administration, and how the sidebar groups them.
 * A section has its own address: /org/<organization slug>/<section id>.
 */

/** @typedef {{ id: string, labelKey: string, label: string, icon: string, sections: string[] }} OrgGroup */

/** @type {OrgGroup[]} */
export const ORG_GROUPS = [
	{ id: 'overview', labelKey: 'orgAdmin.groups.overview', label: 'Overview', icon: 'chart', sections: ['dashboard'] },
	{ id: 'people', labelKey: 'orgAdmin.groups.people', label: 'People', icon: 'users', sections: ['users'] },
	{ id: 'assistants', labelKey: 'orgAdmin.groups.assistants', label: 'Assistants', icon: 'share', sections: ['assistants'] },
	{ id: 'models', labelKey: 'orgAdmin.groups.models', label: 'Models and defaults', icon: 'key', sections: ['api', 'kb', 'defaults', 'general'] },
	{ id: 'lms', labelKey: 'orgAdmin.groups.lms', label: 'LMS', icon: 'link', sections: ['lti-creator', 'lti-activities', 'moodle'] },
	{ id: 'access', labelKey: 'orgAdmin.groups.access', label: 'Access and costs', icon: 'database', sections: ['token-dealer'] }
];

/** @type {Record<string, string>} */
export const SECTION_LABELS = {
	dashboard: 'Dashboard',
	users: 'Users',
	assistants: 'Assistants Access',
	api: 'API',
	kb: 'Knowledge Base',
	defaults: 'Assistant Defaults',
	general: 'General',
	'lti-creator': 'LTI Creator',
	'lti-activities': 'LTI Activities',
	moodle: 'Moodle',
	'token-dealer': 'LLM access'
};

export const ORG_SECTIONS = ORG_GROUPS.flatMap((group) => group.sections);

/** A section id that exists; anything else is the dashboard. @param {string | null | undefined} section */
export const normalizeSection = (section) => (section && ORG_SECTIONS.includes(section) ? section : 'dashboard');

/** @param {string} section */
export const groupOf = (section) => ORG_GROUPS.find((group) => group.sections.includes(section)) ?? ORG_GROUPS[0];

/** @param {string} base @param {string} slug @param {string} [section] */
export const orgUrl = (base, slug, section = 'dashboard') => `${base}/org/${encodeURIComponent(slug)}/${section}`;

/**
 * The section an old address meant: /org-admin?view=settings&section=api, ?view=users, ...
 * @param {URLSearchParams} params
 */
export function sectionFromLegacyParams(params) {
	const view = params.get('view') || 'dashboard';
	if (view === 'settings') return normalizeSection(params.get('section') || 'general');
	return normalizeSection(view);
}

const MANAGED_KEY = 'lamb-managed-org';
/** The organization a system administrator was last managing in this tab. */
export function rememberedOrg() {
	try { return sessionStorage.getItem(MANAGED_KEY) || ''; } catch (_) { return ''; }
}
/** @param {string} slug */
export function rememberOrg(slug) {
	try { sessionStorage.setItem(MANAGED_KEY, slug); } catch (_) { /* a private window: nothing to remember */ }
}
