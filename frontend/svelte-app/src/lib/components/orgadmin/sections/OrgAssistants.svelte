<script>
    import { onMount, onDestroy } from 'svelte';
    import { user } from '$lib/stores/userStore';
    import AssistantSharingModal from '$lib/components/assistants/AssistantSharingModal.svelte';
    import { getLambApiUrl } from '$lib/config';
    import { Alert, Badge, Button, EmptyState, Icon, inputClass, tableClass } from '$lib/ui';
    import { axios, API_BASE } from '../orgAdminApi.js';
    import { sectionHead, loadingLine } from './sectionParts.svelte';

    /**
     * The assistants of an organization and who they are shared with.
     * @type {{ org: string }}
     */
    let { org } = $props();

    // Track mount status so async fetches that resolve after the user
    // navigates away don't write state to a destroyed component. (#353, M4)
    let isMounted = true;
    onDestroy(() => {
        isMounted = false;
    });

    // Assistants management state
    /** @type {any[]} */
    let orgAssistants = $state([]);
    let isLoadingAssistants = $state(false);
    /** @type {string | null} */
    let assistantsError = $state(null);
    let assistantsSearchQuery = $state('');
    let assistantsFilterPublished = $state('all');
    
    // Assistant sharing state
    let assistantShareCounts = $state({}); // Map of assistant_id -> share count
    let showSharingModal = $state(false);
    let modalAssistant = $state(null); // Assistant being shared in modal

    // Assistants management functions
    async function fetchAssistants() {
        if (isLoadingAssistants) {
            console.log("Already loading assistants, skipping duplicate request");
            return;
        }

        isLoadingAssistants = true;
        assistantsError = null;
        
        try {
            const headers = {
                'Authorization': `Bearer ${$user.token}`,
                'Content-Type': 'application/json'
            };
            
            // Scope to the organization a system admin opened, like the other tabs (#97).
            const params = org ? `?org=${encodeURIComponent(org)}` : '';
            const response = await axios.get(`${API_BASE}/org-admin/assistants${params}`, { headers });
            if (!isMounted) return;
            orgAssistants = response.data.assistants || [];

            // Load share counts for all assistants
            await loadAssistantShareCounts();
        } catch (err) {
            if (!isMounted) return;
            if (err instanceof Error && err.message.startsWith('Session expired')) return;
            console.error('Error fetching assistants:', err);
            assistantsError = err.response?.data?.detail || 'Failed to fetch assistants';
        } finally {
            if (isMounted) isLoadingAssistants = false;
        }
    }

    async function loadAssistantShareCounts() {
        // Load share counts for all assistants
        const counts = {};
        
        for (const assistant of orgAssistants) {
            try {
                const response = await axios.get(
                    getLambApiUrl(`/creator/lamb/assistant-sharing/shares/${assistant.id}`),
                    {
                        headers: {
                            'Authorization': `Bearer ${$user.token}`
                        }
                    }
                );
                
                const shares = response.data || [];
                counts[assistant.id] = shares.length;
            } catch (error) {
                console.error(`Error loading shares for assistant ${assistant.id}:`, error);
                counts[assistant.id] = 0;
            }
        }
        
        assistantShareCounts = counts;
    }

    function openAssistantSharingModal(assistant) {
        modalAssistant = assistant;
        showSharingModal = true;
    }

    function closeAssistantSharingModal() {
        showSharingModal = false;
        modalAssistant = null;
    }

    function handleSharingModalSaved() {
        // Reload share counts after sharing changes
        loadAssistantShareCounts();
    }

    function formatDate(timestamp) {
        if (!timestamp) return 'N/A';
        return new Date(timestamp * 1000).toLocaleDateString();
    }

    let filteredAssistants = $derived(orgAssistants.filter(asst => {
        const matchesSearch = !assistantsSearchQuery ||
            asst.name.toLowerCase().includes(assistantsSearchQuery.toLowerCase()) ||
            asst.owner.toLowerCase().includes(assistantsSearchQuery.toLowerCase()) ||
            (asst.description && asst.description.toLowerCase().includes(assistantsSearchQuery.toLowerCase()));
        const matchesPublished =
            assistantsFilterPublished === 'all' ||
            (assistantsFilterPublished === 'published' && asst.published) ||
            (assistantsFilterPublished === 'unpublished' && !asst.published);
        return matchesSearch && matchesPublished;
    }));

    onMount(() => {
        fetchAssistants();
    });
</script>

{@render sectionHead('Organization Assistants', 'View and manage user access to all assistants in your organization')}

<div class="flex flex-wrap items-end gap-3">
    <div class="relative min-w-48 flex-1">
        <Icon name="search" size={16} class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
        <input type="text" placeholder="Search assistants..." aria-label="Search assistants..." bind:value={assistantsSearchQuery} class="{inputClass} pl-8" />
    </div>
    <div class="flex items-center gap-2">
        <label for="filter-published" class="text-sm font-semibold text-ink">Filter:</label>
        <select id="filter-published" bind:value={assistantsFilterPublished} class="{inputClass} w-auto">
            <option value="all">All Assistants</option>
            <option value="published">Published Only</option>
            <option value="unpublished">Unpublished Only</option>
        </select>
    </div>
    <Button onclick={fetchAssistants} disabled={isLoadingAssistants}>
        <Icon name="refresh" size={16} class={isLoadingAssistants ? 'animate-spin' : ''} />{isLoadingAssistants ? 'Loading...' : 'Refresh'}
    </Button>
</div>

{#if assistantsError}
    <Alert tone="danger">{assistantsError}</Alert>
{/if}

{#if isLoadingAssistants}
    {@render loadingLine('Loading assistants...')}
{:else if filteredAssistants.length === 0}
    <div class="rounded-xl border border-line bg-surface">
        {#if assistantsSearchQuery || assistantsFilterPublished !== 'all'}
            <EmptyState title="No assistants match your search criteria.">
                <Button onclick={() => { assistantsSearchQuery = ''; assistantsFilterPublished = 'all'; }}>Clear Filters</Button>
            </EmptyState>
        {:else}
            <EmptyState title="No assistants found in your organization." />
        {/if}
    </div>
{:else}
    <div class={tableClass.wrap}>
        <table class={tableClass.table}>
            <thead>
                <tr>
                    <th scope="col" class={tableClass.th}>Name</th>
                    <th scope="col" class="{tableClass.th} hidden xl:table-cell">Owner</th>
                    <th scope="col" class={tableClass.th}>Status</th>
                    <th scope="col" class="{tableClass.th} hidden sm:table-cell">Shared</th>
                    <th scope="col" class="{tableClass.th} text-right">Actions</th>
                </tr>
            </thead>
            <tbody>
                {#each filteredAssistants as assistant (assistant.id)}
                    <tr class={tableClass.tr}>
                        <td class={tableClass.td}>
                            <div class="font-semibold [overflow-wrap:anywhere]">{assistant.name}</div>
                            {#if assistant.description}
                                <div class="line-clamp-2 text-xs text-muted" title={assistant.description}>{assistant.description}</div>
                            {/if}
                            <!-- Owner has its own column on wide screens; the creation date is here always. -->
                            <div class="text-xs text-muted">
                                <span class="[overflow-wrap:anywhere] xl:hidden">{assistant.owner}{' · '}</span><span class="tabular-nums">Created {formatDate(assistant.created_at)}</span>
                            </div>
                        </td>
                        <td class="{tableClass.td} hidden text-muted xl:table-cell"><span class="[overflow-wrap:anywhere]">{assistant.owner}</span></td>
                        <td class="{tableClass.td} whitespace-nowrap">
                            {#if assistant.published}
                                <Badge tone="success" dot>Published</Badge>
                            {:else}
                                <Badge dot>Unpublished</Badge>
                            {/if}
                        </td>
                        <td class="{tableClass.td} hidden text-muted tabular-nums sm:table-cell">
                            {#if assistantShareCounts[assistant.id] !== undefined}
                                {#if assistantShareCounts[assistant.id] === 0}
                                    Not shared
                                {:else}
                                    <span class="font-medium text-ink">Shared with {assistantShareCounts[assistant.id]} {assistantShareCounts[assistant.id] === 1 ? 'user' : 'users'}</span>
                                {/if}
                            {:else}
                                —
                            {/if}
                        </td>
                        <td class="{tableClass.td} text-right">
                            <Button variant="ghost" size="sm" iconOnly title="Manage Sharing" aria-label="Manage Sharing" onclick={() => openAssistantSharingModal(assistant)}><Icon name="share" size={15} /></Button>
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    </div>
{/if}

<!-- Assistant Sharing Modal -->
{#if showSharingModal && modalAssistant}
    <AssistantSharingModal
        assistant={modalAssistant}
        token={$user.token}
        onClose={closeAssistantSharingModal}
        onSaved={handleSharingModalSaved}
    />
{/if}
