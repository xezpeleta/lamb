<script>
    import { onMount } from 'svelte';
    import { getUserKnowledgeBases, getSharedKnowledgeBases, deleteKnowledgeBase, toggleKBSharing } from '$lib/services/knowledgeBaseService';
    import { _ } from '$lib/i18n';
    import { user } from '$lib/stores/userStore';
    import CreateKnowledgeBaseModal from '$lib/components/modals/CreateKnowledgeBaseModal.svelte';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { createEventDispatcher } from 'svelte';
    import { Alert, Badge, Button, EmptyState, Icon, PageHeader, Spinner, Tabs, tableClass } from '$lib/ui';
    
    // Import filtering/pagination components
    import Pagination from './common/Pagination.svelte';
    import FilterBar from './common/FilterBar.svelte';
    import { processListData } from '$lib/utils/listHelpers';
    
    /**
     * @typedef {Object} KnowledgeBase
     * @property {string} id
     * @property {string} name
     * @property {string} [description]
     * @property {string} owner
     * @property {number} created_at
     * @property {Object} [metadata]
     * @property {string} [metadata.access_control]
     * @property {boolean} [is_owner] - Whether user owns this KB
     * @property {boolean} [is_shared] - Whether KB is shared
     * @property {boolean} [can_modify] - Whether user can modify KB
     * @property {string} [shared_by] - Name of user who shared this KB
     */
    
    // Tab state
    let currentTab = $state('my'); // 'my' | 'shared'
    
    // State management
    /** @type {KnowledgeBase[]} */
    let allKnowledgeBases = $state([]);
    /** @type {KnowledgeBase[]} */
    let ownedKnowledgeBases = $state([]);
    /** @type {KnowledgeBase[]} */
    let sharedKnowledgeBases = $state([]);
    /** @type {KnowledgeBase[]} */
    let displayKnowledgeBases = $state([]);
    let loading = $state(true);
    let error = $state('');
    let serverOffline = $state(false);
    let successMessage = $state('');
    
    // Filter/sort state
    let searchTerm = $state('');
    let sortBy = $state('created_at');
    let sortOrder = $state('desc');
    
    // Pagination state
    let currentPage = $state(1);
    let itemsPerPage = $state(10);
    let totalPages = $state(1);
    let totalItems = $state(0);
    
    // Component references
    /** @type {CreateKnowledgeBaseModal} */
    let createModal;
    
    // State for the delete confirmation modal
    let showDeleteModal = $state(false);
    /** @type {{ id: string|null, name: string }} */
    let deleteTarget = $state({ id: null, name: '' });
    let isDeleting = $state(false);
    
    // Event dispatcher to communicate with parent
    const dispatch = createEventDispatcher();
    
    // Load knowledge bases on component mount
    onMount(async () => {
        await loadKnowledgeBases();
    });
    
    // Function to load knowledge bases from API
    async function loadKnowledgeBases() {
        // Reset states
        loading = true;
        error = '';
        serverOffline = false;
        
        try {
            // Check if user is logged in
            if (!$user.isLoggedIn) {
                error = "You must be logged in to view knowledge bases.";
                loading = false;
                return;
            }
            
            // Fetch owned and shared KBs separately. Track errors per side
            // so the UI can distinguish "you really have no KBs" from "the
            // request failed". Previously both errors were swallowed and the
            // user saw an empty list with no indication anything went wrong
            // (#352, H10).
            const [ownedResult, sharedResult] = await Promise.allSettled([
                getUserKnowledgeBases(),
                getSharedKnowledgeBases(),
            ]);

            ownedKnowledgeBases = ownedResult.status === 'fulfilled' ? (ownedResult.value || []) : [];
            sharedKnowledgeBases = sharedResult.status === 'fulfilled' ? (sharedResult.value || []) : [];

            // If both halves failed, surface the error so the user knows
            // to retry or check connectivity. If only one failed, log it
            // and keep the partial list visible.
            if (ownedResult.status === 'rejected' && sharedResult.status === 'rejected') {
                const ownedErr = ownedResult.reason;
                error = ownedErr instanceof Error ? ownedErr.message : 'Failed to load knowledge bases';
                if (ownedErr instanceof Error && ownedErr.message.includes('server offline')) {
                    serverOffline = true;
                }
            } else {
                if (ownedResult.status === 'rejected') {
                    console.warn('Error fetching owned KBs:', ownedResult.reason);
                }
                if (sharedResult.status === 'rejected') {
                    console.warn('Error fetching shared KBs:', sharedResult.reason);
                }
            }

            allKnowledgeBases = [...ownedKnowledgeBases, ...sharedKnowledgeBases];
            console.log(`Owned: ${ownedKnowledgeBases.length}, Shared: ${sharedKnowledgeBases.length}`);

            // Apply filters and pagination after data is loaded
            applyFiltersAndPagination();

        } catch (/** @type {unknown} */ err) {
            console.error('Error loading knowledge bases:', err);
            error = err instanceof Error ? err.message : 'Failed to load knowledge bases';
            
            // Check if server is offline based on error message
            if (err instanceof Error && err.message.includes('server offline')) {
                serverOffline = true;
            }
            allKnowledgeBases = [];
            ownedKnowledgeBases = [];
            sharedKnowledgeBases = [];
            displayKnowledgeBases = [];
        } finally {
            loading = false;
        }
    }
    
    // Get current tab's KBs
    let currentTabKBs = $derived(
        currentTab === 'my' ? ownedKnowledgeBases : sharedKnowledgeBases
    );
    
    // Apply filters, sorting, and pagination
    function applyFiltersAndPagination() {
        // Get the current tab's KBs array (derived value is reactive)
        const kbList = currentTab === 'my' ? ownedKnowledgeBases : sharedKnowledgeBases;
        const result = processListData(kbList, {
            search: searchTerm,
            searchFields: ['name', 'description', 'id'],
            filters: {},
            sortBy,
            sortOrder,
            page: currentPage,
            itemsPerPage
        });
        
        displayKnowledgeBases = result.items;
        totalItems = result.filteredCount;
        totalPages = result.totalPages;
        currentPage = result.currentPage;
    }
    
    // Handle tab switch
    function handleTabSwitch(tab) {
        currentTab = tab;
        searchTerm = '';
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    // Filter/Sort/Pagination event handlers
    function handleSearchChange(event) {
        searchTerm = event.detail.value;
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    function handleSortChange(event) {
        sortBy = event.detail.sortBy;
        sortOrder = event.detail.sortOrder;
        applyFiltersAndPagination();
    }
    
    function handlePageChange(event) {
        currentPage = event.detail.page;
        applyFiltersAndPagination();
    }
    
    function handleItemsPerPageChange(event) {
        itemsPerPage = event.detail.itemsPerPage;
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    function handleClearFilters() {
        searchTerm = '';
        sortBy = 'created_at';
        sortOrder = 'desc';
        currentPage = 1;
        applyFiltersAndPagination();
    }
    
    /**
     * Format timestamp to readable date
     * @param {number} timestamp - Unix timestamp in seconds
     * @returns {string} Formatted date string
     */
    function formatDate(timestamp) {
        if (!timestamp) return 'N/A';
        const date = new Date(timestamp * 1000);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }
    
    // Show the create modal
    function showCreateModal() {
        createModal.open();
    }
    
    /**
     * Navigate to knowledge base detail view by dispatching an event to parent
     * @param {string} id - Knowledge base ID
     */
    function viewKnowledgeBase(id) {
        dispatch('view', { id });
    }

    // Handler to open the delete confirmation modal
    function handleDeleteKnowledgeBase(kb) {
        if (!kb) return;
        deleteTarget = {
            id: kb.id,
            name: kb.name ?? ''
        };
        showDeleteModal = true;
    }

    // Handler to confirm deletion from the modal
    async function handleDeleteConfirm() {
        if (!deleteTarget.id || isDeleting) return;
        isDeleting = true;
        try {
            await deleteKnowledgeBase(deleteTarget.id);
            // Optimistic removal
            allKnowledgeBases = allKnowledgeBases.filter(k => k.id !== deleteTarget.id);
            ownedKnowledgeBases = ownedKnowledgeBases.filter(k => k.id !== deleteTarget.id);
            sharedKnowledgeBases = sharedKnowledgeBases.filter(k => k.id !== deleteTarget.id);
            applyFiltersAndPagination();
            showDeleteModal = false;
            deleteTarget = { id: null, name: '' };
            successMessage = $_('knowledgeBases.list.deleteSuccess', { default: 'Knowledge base deleted.' });
            setTimeout(() => { successMessage = ''; }, 4000);
        } catch (e) {
            console.error('Error deleting knowledge base:', e);
            error = e instanceof Error ? e.message : 'Deletion failed';
            setTimeout(() => { error = ''; }, 8000);
        } finally {
            isDeleting = false;
        }
    }

    // Handler to cancel deletion from the modal
    function handleDeleteCancel() {
        if (isDeleting) return;
        showDeleteModal = false;
        deleteTarget = { id: null, name: '' };
    }
    
    async function handleToggleSharing(kb) {
        if (!kb || !kb.is_owner) return;
        
        const newSharingState = !kb.is_shared;
        
        try {
            await toggleKBSharing(kb.id, newSharingState);
            
            // Optimistic update
            kb.is_shared = newSharingState;
            
            // Update local arrays
            const index = allKnowledgeBases.findIndex(k => k.id === kb.id);
            if (index !== -1) {
                allKnowledgeBases[index].is_shared = newSharingState;
            }
            
            // Re-split arrays
            ownedKnowledgeBases = allKnowledgeBases.filter(k => k.is_owner === true);
            sharedKnowledgeBases = allKnowledgeBases.filter(k => k.is_owner === false && k.is_shared === true);
            
            // Update display
            applyFiltersAndPagination();
            
            successMessage = newSharingState 
                ? $_('knowledgeBases.list.shareSuccess', { default: `"${kb.name}" is now shared with your organization.` })
                : $_('knowledgeBases.list.unshareSuccess', { default: `"${kb.name}" is now private.` });
            setTimeout(() => { successMessage = ''; }, 4000);
        } catch (e) {
            // Extract error message from response
            const errorMsg = e instanceof Error ? e.message : 
                (e.response?.data?.detail || e.response?.data?.message || 'Failed to toggle sharing');
            error = errorMsg;
            setTimeout(() => { error = ''; }, 8000);
        }
    }
    
    /**
     * Handle successful knowledge base creation event
     * @param {CustomEvent<{id: string, name: string, message?: string}>} event - The creation event
     */
    async function handleKnowledgeBaseCreated(event) {
        const { id, name, message } = event.detail;
        
        // Show success message
        successMessage = message || $_('knowledgeBases.createSuccess', { 
            values: { name }, 
            default: `Knowledge base "${name}" created successfully!` 
        });
        
        // Hide message after 5 seconds
        setTimeout(() => {
            successMessage = '';
        }, 5000);
        
        // Refresh the list - catch errors to avoid showing error after successful creation
        try {
            await loadKnowledgeBases();
        } catch (err) {
            // KB was created successfully, just log refresh error without showing to user
            console.warn('KB created successfully but list refresh failed:', err);
            // Keep the success message visible
        }
    }
</script>

<div class="flex flex-col gap-5">
    <PageHeader
        title={$_('knowledgeBases.pageTitle', { default: 'Knowledge Bases' })}
        description={$_('knowledgeBases.pageDescription', { default: 'Manage your knowledge bases for use with learning assistants.' })}
    >
        {#snippet actions()}
            <Button variant="primary" onclick={showCreateModal}>
                <Icon name="plus" />{$_('knowledgeBases.list.createButton', { default: 'Create Knowledge Base' })}
            </Button>
        {/snippet}
    </PageHeader>

    {#if successMessage}
        <Alert tone="success">{successMessage}</Alert>
    {/if}

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
            <Spinner />{$_('knowledgeBases.list.loading', { default: 'Loading knowledge bases...' })}
        </p>
    {:else if error}
        <Alert tone="danger" title={serverOffline ? $_('knowledgeBases.list.serverOffline', { default: 'Knowledge Base Server Offline' }) : ''}>
            {#if serverOffline}
                {$_('knowledgeBases.list.tryAgainLater', { default: 'Please try again later or contact an administrator.' })}
            {:else}
                {error}
            {/if}
            {#snippet actions()}
                <Button size="sm" onclick={() => loadKnowledgeBases()}>{$_('knowledgeBases.list.retry', { default: 'Retry' })}</Button>
            {/snippet}
        </Alert>
    {:else}
        <Tabs
            label={$_('knowledgeBases.list.title', { default: 'Knowledge Bases' })}
            tabs={[
                { id: 'my', label: $_('knowledgeBases.list.myKBs', { default: 'My Knowledge Bases' }) },
                { id: 'shared', label: $_('knowledgeBases.list.sharedKBs', { default: 'Shared Knowledge Bases' }) }
            ]}
            value={currentTab}
            onchange={handleTabSwitch}
        />

        {#if currentTab === 'shared'}
            <Alert>{$_('knowledgeBases.list.sharedTabInfo', { default: 'Note: Knowledge bases you own will not appear in this list, even if they are shared. Your own shared knowledge bases can be found in the "My Knowledge Bases" tab.' })}</Alert>
        {/if}

        <FilterBar
            searchPlaceholder={$_('knowledgeBases.searchPlaceholder', { default: 'Search knowledge bases...' })}
            searchValue={searchTerm}
            filters={[]}
            filterValues={{}}
            sortOptions={[
                { value: 'name', label: $_('common.sortByName', { default: 'Name' }) },
                { value: 'created_at', label: $_('common.sortByCreated', { default: 'Created Date' }) }
            ]}
            {sortBy}
            {sortOrder}
            on:searchChange={handleSearchChange}
            on:sortChange={handleSortChange}
            on:clearFilters={handleClearFilters}
        />

        {#if displayKnowledgeBases.length === 0}
            <div class="rounded-xl border border-line bg-surface">
                {#if currentTabKBs.length === 0}
                    <EmptyState
                        title={currentTab === 'my'
                            ? $_('knowledgeBases.list.noOwned', { default: 'You have no knowledge bases yet. Create one to get started!' })
                            : $_('knowledgeBases.list.noShared', { default: 'No shared knowledge bases available.' })}
                    />
                {:else}
                    <EmptyState title={$_('knowledgeBases.list.noMatches', { default: 'No knowledge bases match your search' })}>
                        <Button onclick={handleClearFilters}>{$_('knowledgeBases.list.clearSearch', { default: 'Clear search' })}</Button>
                    </EmptyState>
                {/if}
            </div>
        {:else}
            <!-- A real table: each knowledge base is one <tr>, its name a <button> (end-to-end tests find rows that way). -->
            <div class={tableClass.wrap}>
                <table class={tableClass.table}>
                    <thead>
                        <tr>
                            <th scope="col" class={tableClass.th}>{$_('knowledgeBases.list.nameColumn', { default: 'Name' })}</th>
                            <th scope="col" class="{tableClass.th} hidden md:table-cell">{$_('knowledgeBases.list.createdColumn', { default: 'Created' })}</th>
                            <th scope="col" class={tableClass.th}>{$_('knowledgeBases.list.statusColumn', { default: 'Status' })}</th>
                            <th scope="col" class="{tableClass.th} text-right">{$_('knowledgeBases.list.actionsColumn', { default: 'Actions' })}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each displayKnowledgeBases as kb (kb.id)}
                            <tr class={tableClass.tr}>
                                <td class={tableClass.td}>
                                    <button
                                        type="button"
                                        onclick={() => viewKnowledgeBase(kb.id)}
                                        class="cursor-pointer text-left text-sm font-semibold [overflow-wrap:anywhere] text-ink hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                                    >
                                        {kb.name}
                                    </button>
                                    <p class="line-clamp-2 text-sm break-words text-muted">
                                        {kb.description || $_('knowledgeBases.detail.noDescription', { default: 'No description provided.' })}
                                    </p>
                                    {#if kb.shared_by && !kb.is_owner}
                                        <p class="text-xs break-words text-muted">
                                            {$_('knowledgeBases.list.sharedBy', { values: { name: kb.shared_by }, default: `Shared by ${kb.shared_by}` })}
                                        </p>
                                    {/if}
                                </td>
                                <td class="{tableClass.td} hidden whitespace-nowrap text-muted tabular-nums md:table-cell">{formatDate(kb.created_at)}</td>
                                <td class={tableClass.td}>
                                    {#if kb.is_owner}
                                        {#if kb.is_shared}
                                            <Badge tone="success">{$_('knowledgeBases.list.shared', { default: 'Shared' })}</Badge>
                                        {:else}
                                            <Badge>{$_('knowledgeBases.list.private', { default: 'Private' })}</Badge>
                                        {/if}
                                    {:else}
                                        <Badge>{$_('knowledgeBases.list.readOnly', { default: 'Read-Only' })}</Badge>
                                    {/if}
                                </td>
                                <td class="{tableClass.td} text-right">
                                    <div class="flex flex-wrap items-center justify-end gap-1 sm:flex-nowrap">
                                        {#if kb.is_owner}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                iconOnly
                                                onclick={() => handleToggleSharing(kb)}
                                                title={kb.is_shared ? $_('knowledgeBases.list.makePrivate', { default: 'Make private' }) : $_('knowledgeBases.list.shareWithOrg', { default: 'Share with organization' })}
                                                aria-label={kb.is_shared
                                                    ? $_('knowledgeBases.list.unshareButton', { default: 'Unshare' })
                                                    : $_('knowledgeBases.list.shareButton', { default: 'Share' })}
                                            >
                                                <Icon name={kb.is_shared ? 'lock' : 'share'} size={15} />
                                            </Button>
                                            <Button variant="ghost" size="sm" iconOnly title={$_('knowledgeBases.list.editButton', { default: 'Edit' })} aria-label={$_('knowledgeBases.list.editButton', { default: 'Edit' })} onclick={() => viewKnowledgeBase(kb.id)}>
                                                <Icon name="edit" size={15} />
                                            </Button>
                                            <Button variant="ghost" size="sm" iconOnly title={$_('knowledgeBases.list.deleteButton', { default: 'Delete' })} aria-label={$_('knowledgeBases.list.deleteButton', { default: 'Delete' })} onclick={() => handleDeleteKnowledgeBase(kb)}>
                                                <Icon name="trash" size={15} />
                                            </Button>
                                        {:else}
                                            <Button variant="ghost" size="sm" iconOnly title={$_('knowledgeBases.list.viewButton', { default: 'View' })} aria-label={$_('knowledgeBases.list.viewButton', { default: 'View' })} onclick={() => viewKnowledgeBase(kb.id)}>
                                                <Icon name="eye" size={15} />
                                            </Button>
                                        {/if}
                                    </div>
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>

            {#if totalItems > 0}
                <Pagination
                    {currentPage}
                    {totalPages}
                    {totalItems}
                    {itemsPerPage}
                    itemsPerPageOptions={[5, 10, 25, 50]}
                    on:pageChange={handlePageChange}
                    on:itemsPerPageChange={handleItemsPerPageChange}
                />
            {/if}
        {/if}
    {/if}
</div>

<CreateKnowledgeBaseModal bind:this={createModal} on:created={handleKnowledgeBaseCreated} />

<!-- Delete Confirmation Modal (rendered once, outside the loop) -->
<ConfirmationModal
    bind:isOpen={showDeleteModal}
    bind:isLoading={isDeleting}
    title={$_('knowledgeBases.deleteModal.title', { default: 'Delete Knowledge Base' })}
    message={$_('knowledgeBases.deleteModal.confirmation', { values: { name: deleteTarget.name }, default: `Are you sure you want to delete the knowledge base "${deleteTarget.name}" and all its data? This action cannot be undone.` })}
    confirmText={$_('knowledgeBases.deleteModal.confirmButton', { default: 'Delete' })}
    variant="danger"
    onconfirm={handleDeleteConfirm}
    oncancel={handleDeleteCancel}
/>
