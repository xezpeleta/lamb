<script>
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { orgUrl } from '$lib/utils/orgSections';
    import { Badge, Button, Card, Icon } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, statusTone } from '../orgAdminApi.js';
    import { loadingLine, modelChips } from './sectionParts.svelte';

    /**
     * The overview of an organization: counts, models and signup, from the dashboard data the page loads.
     * @type {{ org: string, dashboardData: any, isLoadingDashboard: boolean, onRefresh: () => Promise<void> }}
     */
    let { org, dashboardData, isLoadingDashboard, onRefresh } = $props();

    // Signup key display state
    let signupKey = $state('');
    let showSignupKey = $state(false);

    // Navigation: every section has its own address; going to one is following that address.
    /** @param {string} id */
    function selectSection(id) {
        goto(orgUrl(base, org, id));
    }
    function showUsers() { selectSection('users'); }
    function showAssistants() { selectSection('assistants'); }
    function showLtiActivities() { selectSection('lti-activities'); }

    // Signup key functions
    async function fetchSignupKey() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            const signupUrl = org 
                ? getApiUrl(`/org-admin/settings/signup?org=${org}`)
                : getApiUrl('/org-admin/settings/signup');
            const response = await axios.get(signupUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            signupKey = response.data.signup_key || '';
        } catch (err) {
            console.error('Error fetching signup key:', err);
            signupKey = '';
        }
    }

    function toggleSignupKeyVisibility() {
        if (!showSignupKey && !signupKey) {
            // Fetch the key when showing for the first time
            fetchSignupKey();
        }
        showSignupKey = !showSignupKey;
    }

    let draftAssistants = $derived((dashboardData?.stats?.total_assistants ?? 0) - (dashboardData?.stats?.published_assistants ?? 0));
    let apiStatusLabel = $derived.by(() => {
        const status = dashboardData?.api_status;
        if (!status) return 'Unknown';
        return /** @type {Record<string, string>} */ ({ working: 'Working', partial: 'Partial', error: 'Error' })[status.overall_status] || 'Not Configured';
    });

    // The figures are read again every time the dashboard is opened.
    onMount(() => {
        onRefresh();
    });
</script>

{#snippet tileBody(/** @type {string} */ label, /** @type {string | number} */ value, /** @type {string} */ detail, /** @type {any} */ icon)}
    <span class="flex items-center gap-2 text-sm font-semibold text-ink"><Icon name={icon} class="text-muted" />{label}</span>
    <span class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span class="text-2xl leading-none font-bold text-ink tabular-nums">{value}</span>
        {#if detail}<span class="text-xs text-muted tabular-nums">{detail}</span>{/if}
    </span>
{/snippet}

{#if isLoadingDashboard}
    {@render loadingLine('Loading dashboard...')}
{:else if dashboardData}
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" onclick={() => showUsers()} class="flex cursor-pointer flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4 text-left hover:border-muted focus-visible:outline-2 focus-visible:outline-accent">
            {@render tileBody(
                'Users',
                dashboardData.stats.total_users,
                `${dashboardData.stats.active_users} active${dashboardData.stats.disabled_users > 0 ? ` · ${dashboardData.stats.disabled_users} disabled` : ''}`,
                'users'
            )}
        </button>
        <button type="button" onclick={() => showAssistants()} class="flex cursor-pointer flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4 text-left hover:border-muted focus-visible:outline-2 focus-visible:outline-accent">
            {@render tileBody(
                'Assistants',
                dashboardData.stats.total_assistants ?? 0,
                `${dashboardData.stats.published_assistants ?? 0} published${draftAssistants > 0 ? ` · ${draftAssistants} draft` : ''}`,
                'assistant'
            )}
        </button>
        <button type="button" onclick={() => showLtiActivities()} class="flex cursor-pointer flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4 text-left hover:border-muted focus-visible:outline-2 focus-visible:outline-accent">
            {@render tileBody('LTI Activities', dashboardData.stats.total_lti_activities ?? 0, 'Active LMS integrations', 'link')}
        </button>
        <div class="flex flex-col gap-2 rounded-xl border border-line bg-surface px-5 py-4">
            {@render tileBody(
                'API Status',
                apiStatusLabel,
                dashboardData.api_status ? `${dashboardData.api_status.summary.total_models} models available` : '',
                'key'
            )}
        </div>
    </div>

    {#if dashboardData.default_models}
        <Card title="Default Models">
            <dl class="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                {#each [['Global Default Model', dashboardData.default_models.global_default], ['Small / Fast Model', dashboardData.default_models.small_fast]] as [label, chosen] (label)}
                    <div class="min-w-0">
                        <dt class="text-xs font-semibold text-muted">{label}</dt>
                        {#if chosen?.model}
                            <dd class="mt-0.5 truncate text-sm font-semibold text-ink">{chosen.model}</dd>
                            <dd class="text-xs text-muted">Provider: <span class="capitalize">{chosen.provider}</span></dd>
                        {:else}
                            <dd class="mt-0.5 text-sm text-muted">Not configured</dd>
                        {/if}
                    </div>
                {/each}
            </dl>
        </Card>
    {/if}

    {#if dashboardData.api_status && Object.keys(dashboardData.api_status.providers).length > 0}
        <Card title="Enabled Models by Connector" padded={false}>
            <ul class="border-t border-line">
                {#each Object.entries(dashboardData.api_status.providers) as [providerName, providerStatus] (providerName)}
                    <li class="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h3 class="text-sm font-semibold text-ink capitalize">{providerName}</h3>
                            <Badge tone={statusTone(providerStatus.status)} dot>{providerStatus.status}</Badge>
                        </div>
                        {#if providerStatus.enabled_models && providerStatus.enabled_models.length > 0}
                            <p class="text-xs text-muted tabular-nums">
                                {providerStatus.enabled_models.length} models enabled{#if providerStatus.default_model} · Default: {providerStatus.default_model}{/if}
                            </p>
                            {@render modelChips(providerStatus.enabled_models, providerStatus.default_model, 8)}
                        {:else}
                            <p class="text-xs text-muted">No models enabled</p>
                        {/if}
                    </li>
                {/each}
            </ul>
        </Card>
    {/if}

    {#if dashboardData.settings.signup_key_set}
        <Card title="Organization Signup Key">
            <div class="flex flex-wrap items-center gap-3">
                <code class="min-w-0 flex-1 overflow-x-auto rounded-lg border border-line bg-canvas px-2.5 py-1.5 font-mono text-sm whitespace-nowrap text-ink" id="signup-key-display">{showSignupKey ? signupKey : '••••••••••••••••'}</code>
                <Button onclick={toggleSignupKeyVisibility}>{showSignupKey ? 'Hide' : 'Show'}</Button>
            </div>
            <p class="mt-2 text-xs text-muted">Share this key with users to allow them to sign up for your organization</p>
        </Card>
    {/if}

    <Card title="Quick Settings">
        <dl class="flex flex-col gap-2.5 text-sm">
            {#each [['Signup Enabled', dashboardData.settings.signup_enabled], ['Signup Key Set', dashboardData.settings.signup_key_set], ['API Configured', dashboardData.settings.api_configured]] as [label, on] (label)}
                <div class="flex items-center justify-between gap-3">
                    <dt class="text-muted">{label}</dt>
                    <dd><Badge tone={on ? 'success' : 'neutral'}>{on ? 'Yes' : 'No'}</Badge></dd>
                </div>
            {/each}
        </dl>
        <div class="mt-4 flex flex-col gap-1 border-t border-line pt-3 text-sm text-muted">
            {#if !dashboardData.settings.signup_key_set}
                <p>No signup key configured. Users cannot self-register for this organization.</p>
            {/if}
            {#if dashboardData.settings.lti_creator_enabled}
                <p>LTI Creator access is enabled. Users can join this organization via LTI from their LMS.</p>
            {:else}
                <p>LTI Creator access is not configured. Configure it in Settings to allow LMS-based signup.</p>
            {/if}
        </div>
    </Card>
{/if}
