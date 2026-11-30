<script>
    import { onMount } from 'svelte';
    import { Alert, Badge, Button, EmptyState, Icon, tableClass } from '$lib/ui';
    import { axios, getApiUrl, orgParam, useTimeouts } from '../orgAdminApi.js';
    import { sectionHead, loadingLine } from './sectionParts.svelte';

    /**
     * The LTI activities of an organization.
     * @type {{ org: string }}
     */
    let { org } = $props();

    const later = useTimeouts();

    // --- LTI Activities State ---
    let ltiActivities = $state([]);
    let isLoadingLtiActivities = $state(false);
    let ltiActivitiesError = $state(null);
    let ltiActivitiesSuccess = $state(null);

    async function fetchLtiActivities() {
        isLoadingLtiActivities = true;
        ltiActivitiesError = null;
        try {
            const token = localStorage.getItem('userToken');
            if (!token) throw new Error('Not authenticated');
            const params = orgParam(org);
            const url = getApiUrl(`/lti-activities${params}`);
            const response = await axios.get(url, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            ltiActivities = response.data.activities || [];
        } catch (err) {
            ltiActivitiesError = err?.response?.data?.detail || err.message || 'Failed to load LTI activities';
        } finally {
            isLoadingLtiActivities = false;
        }
    }

    async function toggleActivityStatus(activity) {
        ltiActivitiesError = null;
        ltiActivitiesSuccess = null;
        const newStatus = activity.status === 'active' ? 'disabled' : 'active';
        try {
            const token = localStorage.getItem('userToken');
            if (!token) throw new Error('Not authenticated');
            const params = orgParam(org);
            await axios.put(getApiUrl(`/lti-activities/${activity.id}${params}`), 
                { status: newStatus },
                { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }
            );
            // Update local state
            const idx = ltiActivities.findIndex(a => a.id === activity.id);
            if (idx >= 0) {
                ltiActivities[idx] = { ...ltiActivities[idx], status: newStatus };
                ltiActivities = [...ltiActivities]; // trigger reactivity
            }
            ltiActivitiesSuccess = `Activity "${activity.activity_name || activity.resource_link_id}" ${newStatus === 'active' ? 'enabled' : 'disabled'}.`;
            later(() => { ltiActivitiesSuccess = null; }, 3000);
        } catch (err) {
            ltiActivitiesError = err?.response?.data?.detail || err.message || 'Failed to update activity';
        }
    }

    onMount(() => {
        fetchLtiActivities();
    });
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
    {@render sectionHead('LTI Activities', 'Manage LTI activities configured through the unified LTI endpoint. Each activity represents an LTI placement in an LMS course with its own set of assistants.')}
    <Button onclick={fetchLtiActivities}><Icon name="refresh" size={16} />Refresh</Button>
</div>

{#if isLoadingLtiActivities}
    {@render loadingLine('Loading activities...')}
{:else}
    {#if ltiActivitiesError}
        <Alert tone="danger" title="Error:">{ltiActivitiesError}</Alert>
    {/if}
    {#if ltiActivitiesSuccess}
        <Alert tone="success">{ltiActivitiesSuccess}</Alert>
    {/if}

    {#if ltiActivities.length === 0}
        <div class="rounded-xl border border-line bg-surface">
            <EmptyState title="No LTI activities yet" description="Activities are created when an instructor launches the unified LTI tool for the first time." />
        </div>
    {:else}
        <div class={tableClass.wrap}>
            <table class={tableClass.table}>
                <thead>
                    <tr>
                        <th scope="col" class={tableClass.th}>Activity</th>
                        <th scope="col" class={tableClass.th}>Course</th>
                        <th scope="col" class={tableClass.th}>Assistants</th>
                        <th scope="col" class={tableClass.th}>Owner</th>
                        <th scope="col" class={tableClass.th}>Options</th>
                        <th scope="col" class={tableClass.th}>Status</th>
                        <th scope="col" class={tableClass.th}>Created</th>
                        <th scope="col" class="{tableClass.th} text-right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {#each ltiActivities as activity (activity.id)}
                        <tr class={tableClass.tr}>
                            <td class={tableClass.td}>
                                <div class="font-semibold text-ink">{activity.activity_name || '(unnamed)'}</div>
                                <div class="max-w-[200px] truncate font-mono text-xs text-muted" title={activity.resource_link_id}>{activity.resource_link_id}</div>
                            </td>
                            <td class={tableClass.td}>{activity.context_title || activity.context_id || '-'}</td>
                            <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{activity.assistant_count || 0} assistant{(activity.assistant_count || 0) !== 1 ? 's' : ''}</td>
                            <td class={tableClass.td}>{activity.owner_name || activity.owner_email || activity.configured_by_name || activity.configured_by_email || '-'}</td>
                            <td class="{tableClass.td} whitespace-nowrap">
                                {#if activity.chat_visibility_enabled}
                                    <span title="Instructors can view anonymized chat transcripts"><Badge>Chat visible</Badge></span>
                                {:else}
                                    <span class="text-xs text-muted">—</span>
                                {/if}
                            </td>
                            <td class="{tableClass.td} whitespace-nowrap">
                                <Badge tone={activity.status === 'active' ? 'success' : 'neutral'} dot>{activity.status}</Badge>
                            </td>
                            <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{activity.created_at ? new Date(activity.created_at * 1000).toLocaleDateString() : '-'}</td>
                            <td class="{tableClass.td} text-right whitespace-nowrap">
                                <Button variant="ghost" size="sm" onclick={() => toggleActivityStatus(activity)}>{activity.status === 'active' ? 'Disable' : 'Enable'}</Button>
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}
{/if}
