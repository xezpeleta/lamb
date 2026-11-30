<script>
    import KnowledgeBasesList from '$lib/components/KnowledgeBasesList.svelte';
    import KnowledgeBaseDetail from '$lib/components/KnowledgeBaseDetail.svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { onMount } from 'svelte';
    
    // Page state using Svelte 5 runes
    let view = $state('list');
    let kbId = $state('');
    
    // Debug logging
    onMount(() => {
        console.log('KnowledgeBases page mounted');
        // Initialize state from URL on mount
        updateStateFromUrl();
    });
    
    // Function to update state based on URL params
    function updateStateFromUrl() {
        const params = $page.url.searchParams;
        const currentView = params.get('view');
        const currentId = params.get('id');
        
        view = (currentView === 'detail' && currentId) ? 'detail' : 'list';
        kbId = (view === 'detail') ? currentId || '' : '';
        
        console.log('State updated from URL - view:', view, 'kbId:', kbId);
    }
    
    // Update state whenever URL changes
    $effect(() => {
        // Rerun state update logic when page store changes
        if ($page.url) {
            updateStateFromUrl();
        }
    });
    
    /**
     * Handle view event from KnowledgeBasesList
     * @param {CustomEvent<{id: string}>} event - The view event with KB ID
     */
    function handleView(event) {
        const id = event.detail.id;
        console.log('View event received for KB:', id);
        
        // Use goto to navigate, let the $effect handle state update
        goto(`${base}/knowledgebases?view=detail&id=${id}`, { 
            replaceState: false, // Add to browser history
            keepFocus: true
        });
    }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    {#if view === 'detail' && kbId}
        {#key kbId + ':' + $page.url.searchParams.get('aacRequest')}<KnowledgeBaseDetail kbId={kbId} />{/key}
    {:else}
        <KnowledgeBasesList on:view={handleView} />
    {/if}
</div>
