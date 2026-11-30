<script>
    import MoodleSettings from '$lib/components/admin/MoodleSettings.svelte';
    import TokenDealerSettings from '$lib/components/admin/TokenDealerSettings.svelte';
    import { onMount, onDestroy } from 'svelte';
    import { SECTION_LABELS, groupOf, normalizeSection, orgUrl } from '$lib/utils/orgSections';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { user } from '$lib/stores/userStore';
    import { _ } from '$lib/i18n';
    import { Tabs, Alert, Badge, Button, Icon, Menu, PageHeader } from '$lib/ui';
    import { apiFetch } from '$lib/services/apiClient';
    import { axios, getApiUrl, getAuthToken } from './orgAdminApi.js';
    import OrgDashboard from './sections/OrgDashboard.svelte';
    import OrgUsers from './sections/OrgUsers.svelte';
    import OrgAssistants from './sections/OrgAssistants.svelte';
    import OrgLtiActivities from './sections/OrgLtiActivities.svelte';
    import OrgGeneralSettings from './sections/OrgGeneralSettings.svelte';
    import OrgApiSettings from './sections/OrgApiSettings.svelte';
    import OrgKbSettings from './sections/OrgKbSettings.svelte';
    import OrgAssistantDefaults from './sections/OrgAssistantDefaults.svelte';
    import OrgLtiCreator from './sections/OrgLtiCreator.svelte';

    /**
     * Administration of one organization. `org` is its slug and `section` the part shown; both
     * come from the address (/org/<slug>/<section>), and the sidebar links to each group.
     * Each section is a component of ./sections that loads and keeps its own data; this page
     * loads the dashboard data (the header names the organization) and hands it to the sections
     * that show it.
     * @type {{ org: string, section?: string }}
     */
    let { org, section = 'dashboard' } = $props();

    // Track mount status so async fetches that resolve after the user
    // navigates away don't write state to a destroyed component. (#353, M4)
    let isMounted = true;

    /** @type {string | null} */
    let error = $state(null);

    // Dashboard data
    /** @type {any} */
    let dashboardData = $state(null);
    let isLoadingDashboard = $state(false);

    /** The Users section, whose "Create User" button is in the page header. @type {OrgUsers | undefined} */
    let usersSection = $state();

    // Navigation: every section has its own address; going to one is following that address.
    /** @param {string} id */
    function selectSection(id) {
        goto(orgUrl(base, org, id));
    }

    let activeSection = $derived(normalizeSection(section));
    let activeGroup = $derived(groupOf(activeSection));
    /** The sections of the group in view, as tabs, when it has more than one. */
    let groupTabs = $derived(activeGroup.sections.map((id) => ({ id, label: SECTION_LABELS[id] })));
    /** Managing an organization that is not the one this session belongs to. */
    let managingOther = $derived(
        !!dashboardData?.organization?.id && !!$user.data?.organization?.id && dashboardData.organization.id !== $user.data.organization.id
    );
    /** @type {{ slug: string, name: string }[]} */
    let organizations = $state([]);
    let orgName = $derived(dashboardData?.organization?.name || organizations.find((o) => o.slug === org)?.name || '');

    // A system administrator may manage any organization: the header offers the others.
    let isSystemAdmin = $derived(!!$user.isLoggedIn && $user.data?.role === 'admin');
    let organizationItems = $derived([
        ...organizations.map((o) => ({ id: o.slug, label: `${o.slug === org ? '✓ ' : ''}${o.name || o.slug}` })),
        { id: '', label: $_('nav.allOrganizations', { default: 'All organizations…' }), separatorBefore: organizations.length > 0 }
    ]);
    /** The same section of another organization, or the list of all of them. @param {string} slug */
    function switchOrganization(slug) {
        if (!slug) goto(`${base}/admin?view=organizations`);
        else if (slug !== org) goto(orgUrl(base, slug, activeSection));
    }
    async function fetchOrganizations() {
        try {
            const response = await apiFetch('/admin/organizations');
            const list = response?.ok ? await response.json() : [];
            if (isMounted) organizations = Array.isArray(list) ? list.filter((o) => o?.slug) : [];
        } catch (_) {
            if (isMounted) organizations = [];
        }
    }

    // Dashboard functions
    async function fetchDashboard() {
        if (isLoadingDashboard) {
            console.log("Already loading dashboard, skipping duplicate request");
            return;
        }

        console.log("Fetching organization dashboard...");
        isLoadingDashboard = true;
        error = null;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = org 
                ? getApiUrl(`/org-admin/dashboard?org=${org}`)
                : getApiUrl('/org-admin/dashboard');
            console.log(`Fetching dashboard from: ${apiUrl}`);

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!isMounted) return;
            console.log('Dashboard API Response:', response.data);
            dashboardData = response.data;
        } catch (err) {
            if (!isMounted) return;
            if (err instanceof Error && err.message.startsWith('Session expired')) return;
            console.error('Error fetching dashboard:', err);
            if (axios.isAxiosError(err) && err.response?.status === 403) {
                error = 'Access denied. Organization admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                error = err.response.data.detail;
            } else if (err instanceof Error) {
                error = err.message;
            } else {
                error = 'An unknown error occurred while fetching dashboard.';
            }
            dashboardData = null;
        } finally {
            if (isMounted) isLoadingDashboard = false;
        }
    }

    // Lifecycle
    onMount(() => {
        // Check if user is logged in
        if (!$user || !$user.isLoggedIn) {
            console.log("User not logged in, redirecting to login");
            goto(`${base}/auth`, { replaceState: true });
            return;
        }

        // Always fetch dashboard data: the header shows the organization's name.
        fetchDashboard();
        if (isSystemAdmin) fetchOrganizations();
    });

    onDestroy(() => {
        isMounted = false;
    });
</script>

<svelte:head>
    <title>{orgName || 'Organization'} - LAMB</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    <!-- Which organization this is. A system administrator can move to another one from here. -->
    <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
        <span class="text-muted">{$_('nav.organization', { default: 'Organization' })}</span>
        {#if isSystemAdmin}
            <Menu label={$_('nav.managedOrganization', { default: 'Organization you are managing' })} items={organizationItems} onselect={switchOrganization} align="left">
                {#snippet trigger()}
                    <span class="max-w-64 truncate" data-managed-org>{orgName || org}</span><Icon name="chevronDown" size={14} class="text-muted" />
                {/snippet}
            </Menu>
        {:else}
            <span class="font-semibold text-ink" data-managed-org>{orgName || org}</span>
        {/if}
        <span class="font-mono text-xs text-muted">{org}</span>
        {#if managingOther}<Badge tone="warn">{$_('orgAdmin.managingOther', { default: 'Not your organization' })}</Badge>{/if}
    </div>

    <PageHeader title={$_(activeGroup.labelKey, { default: activeGroup.label })}>
        {#snippet actions()}
            {#if activeSection === 'users'}
                <Button variant="primary" onclick={() => usersSection?.openCreateUserModal()}><Icon name="plus" />Create User</Button>
            {/if}
        {/snippet}
    </PageHeader>

    {#if error}
        <Alert tone="danger">{error}</Alert>
    {/if}

    {#if groupTabs.length > 1}
        <Tabs label={$_(activeGroup.labelKey, { default: activeGroup.label })} tabs={groupTabs} value={activeSection} onchange={selectSection} />
    {/if}

    <div class="contents">
        <div class="flex min-w-0 flex-col gap-5">
            {#if $user.isLoggedIn}
                {#if activeSection === 'dashboard'}
                    <OrgDashboard {org} {dashboardData} {isLoadingDashboard} onRefresh={fetchDashboard} />
                {:else if activeSection === 'users'}
                    <OrgUsers bind:this={usersSection} {org} />
                {:else if activeSection === 'assistants'}
                    <OrgAssistants {org} />
                {:else if activeSection === 'lti-activities'}
                    <OrgLtiActivities {org} />
                {:else if activeSection === 'general'}
                    <OrgGeneralSettings {org} />
                {:else if activeSection === 'api'}
                    <OrgApiSettings {org} {dashboardData} {isLoadingDashboard} onRefreshDashboard={fetchDashboard} />
                {:else if activeSection === 'kb'}
                    <OrgKbSettings {org} />
                {:else if activeSection === 'defaults'}
                    <OrgAssistantDefaults {org} />
                {:else if activeSection === 'lti-creator'}
                    <OrgLtiCreator {org} {dashboardData} />
                {:else if activeSection === 'moodle'}
                    {#key org}<MoodleSettings {org} />{/key}
                {:else if activeSection === 'token-dealer'}
                    {#key org}<TokenDealerSettings {org} />{/key}
                {/if}
            {/if}
        </div>
    </div>
</div>
