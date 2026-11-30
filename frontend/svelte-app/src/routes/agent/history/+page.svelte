<script>
    import { onMount } from 'svelte';
    import { _ } from '$lib/i18n';
    import { getSessions, deleteSession } from '$lib/services/aacService';
    import { openTab } from '$lib/stores/aacStore.svelte';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { Button, Icon, PageHeader, Segmented, Spinner, inputClass, tableClass } from '$lib/ui';

    /** @type {Array<any>} */
    let sessions = $state([]);
    let loading = $state(true);
    let filter = $state('all');
    let skillFilter = $state('');
    let search = $state('');

    // --- Delete Session Confirmation Modal ---
    let showDeleteModal = $state(false);
    /** @type {any | null} */
    let sessionToDelete = $state(null);

    onMount(async () => {
        await loadSessions();
    });

    async function loadSessions() {
        loading = true;
        try {
            sessions = await getSessions();
        } catch (e) {
            sessions = [];
        }
        loading = false;
    }

    function filteredSessions() {
        let result = sessions;
        if (filter === 'today') {
            const today = new Date().toISOString().slice(0, 10);
            result = result.filter(s => (s.created_at || '').startsWith(today));
        } else if (filter === 'errors') {
            result = result.filter(s => (s.tool_errors || 0) > 0);
        } else if (filter === 'active') {
            result = result.filter(s => s.status === 'active');
        }
        if (skillFilter) {
            result = result.filter(s => s.skill_id === skillFilter);
        }
        if (search.trim()) {
            const q = search.toLowerCase();
            result = result.filter(s => (s.title || '').toLowerCase().includes(q));
        }
        return result;
    }

    function formatDate(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        const now = new Date();
        const today = now.toISOString().slice(0, 10);
        const dateStr = iso.slice(0, 10);
        const time = iso.slice(11, 16);
        if (dateStr === today) return `Today ${time}`;
        const yesterday = new Date(now - 86400000).toISOString().slice(0, 10);
        if (dateStr === yesterday) return `Yesterday ${time}`;
        return `${dateStr} ${time}`;
    }

    async function resumeSession(s) {
        openTab(s.id, s.title || 'Session', s.assistant_id, s.skill_id);
        await goto(`${base}/agent?session=${s.id}`);
    }

    async function removeSession(s) {
        sessionToDelete = s;
        showDeleteModal = true;
    }

    async function confirmDeleteSession() {
        if (!sessionToDelete) return;
        showDeleteModal = false;
        const s = sessionToDelete;
        sessionToDelete = null;
        try {
            await deleteSession(s.id);
            await loadSessions();
        } catch (_) { /* ignore */ }
    }

    // Compute unique skills for filter dropdown
    function uniqueSkills() {
        const skills = new Set();
        for (const s of sessions) {
            if (s.skill_id) skills.add(s.skill_id);
        }
        return [...skills].sort();
    }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    <PageHeader title={$_('agent.history.title', { default: 'LAMB LEGATUS sessions' })}>
        {#snippet actions()}
            <Button variant="ai" class="focus-visible:outline-ai!" href="{base}/agent"><Icon name="spark" size={16} />{$_('agent.history.backToAgent', { default: 'Back to LAMB LEGATUS' })}</Button>
        {/snippet}
    </PageHeader>

    <div class="flex flex-wrap items-center gap-3">
        <Segmented label="Filter sessions" bind:value={filter} options={[{ id: 'all', label: 'All' }, { id: 'today', label: 'Today' }, { id: 'active', label: 'Active' }, { id: 'errors', label: 'Errors' }]} />
        <select bind:value={skillFilter} aria-label="Skill" class="{inputClass} w-auto! pr-8">
            <option value="">All skills</option>
            {#each uniqueSkills() as sk}
                <option value={sk}>{sk}</option>
            {/each}
        </select>
        <input type="text" bind:value={search} placeholder="Search titles..." aria-label="Search titles" class="{inputClass} w-56! max-w-full">
    </div>

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />Loading sessions...</p>
    {:else}
        {@const filtered = filteredSessions()}
        <p class="text-sm text-muted tabular-nums"><span class="font-semibold text-ink">{filtered.length}</span> sessions</p>
        <div class={tableClass.wrap}>
            <table class={tableClass.table}>
                <thead>
                    <tr>
                        <th class={tableClass.th}>Title</th>
                        <th class={tableClass.th}>Skill</th>
                        <th class="{tableClass.th} text-right">Turns</th>
                        <th class="{tableClass.th} text-right">Tools</th>
                        <th class="{tableClass.th} text-right">Errors</th>
                        <th class={tableClass.th}>Updated</th>
                        <th class={tableClass.th}><span class="sr-only">Actions</span></th>
                    </tr>
                </thead>
                <tbody>
                    {#each filtered as s}
                        <tr class={tableClass.tr}>
                            <td class={tableClass.td}>
                                <a href="{base}/agent/history/{s.id}" class="font-semibold text-ink hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
                                    {s.title || s.id.slice(0, 8)}
                                </a>
                            </td>
                            <td class="{tableClass.td} font-mono text-xs whitespace-nowrap text-muted">{s.skill_id || '-'}</td>
                            <td class="{tableClass.td} text-right text-muted tabular-nums">{s.turn_count || 0}</td>
                            <td class="{tableClass.td} text-right text-muted tabular-nums">{s.tool_calls || 0}</td>
                            <td class="{tableClass.td} text-right tabular-nums {(s.tool_errors || 0) > 0 ? 'font-semibold text-danger' : 'text-muted'}">{s.tool_errors || 0}</td>
                            <td class="{tableClass.td} whitespace-nowrap text-muted tabular-nums">{formatDate(s.updated_at)}</td>
                            <td class="{tableClass.td} text-right">
                                <div class="flex justify-end gap-1">
                                    {#if s.status === 'active'}
                                        <Button size="sm" onclick={() => resumeSession(s)}>Resume</Button>
                                    {/if}
                                    <Button size="sm" variant="ghost" href="{base}/agent/history/{s.id}">Review</Button>
                                    <Button size="sm" variant="ghost" onclick={() => removeSession(s)}>Delete</Button>
                                </div>
                            </td>
                        </tr>
                    {/each}
                    {#if filtered.length === 0}
                        <tr class="border-t border-line"><td colspan="7" class="px-4 py-8 text-center text-sm text-muted">No sessions match your filters.</td></tr>
                    {/if}
                </tbody>
            </table>
        </div>
    {/if}
</div>

<!-- Delete Session Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteModal}
    title={$_('agent.history.deleteSessionTitle', { default: 'Delete Session' })}
    message={sessionToDelete ? `${$_('agent.history.confirmDeleteSession', { default: 'Are you sure you want to delete the session' })} "${sessionToDelete.title || sessionToDelete.id?.slice(0, 8)}"?` : ''}
    confirmText={$_('common.delete', { default: 'Delete' })}
    variant="danger"
    onconfirm={confirmDeleteSession}
    oncancel={() => { showDeleteModal = false; sessionToDelete = null; }}
/>
