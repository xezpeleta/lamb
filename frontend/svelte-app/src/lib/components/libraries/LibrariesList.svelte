<!--
  @component LibrariesList
  Displays owned and shared libraries with search, sort, pagination,
  and actions (create, share, delete). Emits 'view' event to parent.
-->
<script>
    import { onMount, createEventDispatcher } from 'svelte';
    import { getLibraries, deleteLibrary, toggleSharing } from '$lib/services/libraryService';
    import { _ } from '$lib/i18n';
    import { user } from '$lib/stores/userStore';
    import { processListData } from '$lib/utils/listHelpers';
    import CreateLibraryModal from '$lib/components/modals/CreateLibraryModal.svelte';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import FilterBar from '$lib/components/common/FilterBar.svelte';
    import Pagination from '$lib/components/common/Pagination.svelte';
    import { Alert, Badge, Button, EmptyState, Icon, Menu, PageHeader, Spinner, Tabs } from '$lib/ui';

    const dispatch = createEventDispatcher();

    // Data
    let libraries = $state([]);
    let displayLibraries = $state([]);
    let loading = $state(true);
    let error = $state('');
    let successMessage = $state('');

    // Tabs
    let currentTab = $state('my');

    // Filter / sort / pagination
    let searchTerm = $state('');
    let sortBy = $state('created_at');
    let sortOrder = $state('desc');
    let currentPage = $state(1);
    let itemsPerPage = $state(10);
    let totalPages = $state(1);
    let totalItems = $state(0);

    // Delete modal
    let showDeleteModal = $state(false);
    let isDeleting = $state(false);
    let deleteTarget = $state({ id: '', name: '' });

    // Refs
    let createModal;

    let ownedLibraries = $derived(libraries.filter(l => l.is_owner !== false));
    let sharedLibraries = $derived(libraries.filter(l => l.is_owner === false));
    let currentTabLibraries = $derived(currentTab === 'my' ? ownedLibraries : sharedLibraries);

    onMount(async () => {
        await loadLibraries();
    });

    async function loadLibraries() {
        loading = true;
        error = '';
        try {
            if (!$user.isLoggedIn) {
                error = $_('libraries.loginRequired', { default: 'You must be logged in to view libraries.' });
                return;
            }
            libraries = await getLibraries();
            applyFiltersAndPagination();
        } catch (/** @type {unknown} */ err) {
            console.error('Error loading libraries:', err);
            error = err instanceof Error ? err.message : 'Failed to load libraries';
            libraries = [];
        } finally {
            loading = false;
        }
    }

    function applyFiltersAndPagination() {
        const result = processListData(currentTabLibraries, {
            search: searchTerm,
            searchFields: ['name', 'description', 'id'],
            filters: {},
            sortBy,
            sortOrder,
            page: currentPage,
            itemsPerPage,
        });
        displayLibraries = result.items;
        totalItems = result.filteredCount;
        totalPages = result.totalPages;
        currentPage = result.currentPage;
    }

    $effect(() => {
        currentTab;
        currentPage = 1;
        applyFiltersAndPagination();
    });

    function handleTabSwitch(tab) {
        currentTab = tab;
        searchTerm = '';
        currentPage = 1;
        applyFiltersAndPagination();
    }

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

    /** Row menu: what the teacher can do with one library. */
    function rowActions(lib) {
        /** @type {{ id: string, label: string, danger?: boolean, separatorBefore?: boolean }[]} */
        const actions = [{ id: 'view', label: $_('libraries.view', { default: 'View' }) }];
        if (currentTab === 'my') {
            actions.push({
                id: 'share',
                label: lib.is_shared
                    ? $_('libraries.sharing.makePrivate', { default: 'Make private' })
                    : $_('libraries.sharing.shareWithOrg', { default: 'Share with organization' })
            });
            actions.push({ id: 'delete', label: $_('libraries.delete', { default: 'Delete' }), danger: true, separatorBefore: true });
        }
        return actions;
    }

    function runAction(lib, action) {
        if (action === 'view') viewLibrary(lib.id);
        else if (action === 'share') handleToggleSharing(lib);
        else if (action === 'delete') requestDelete(lib);
    }

    function viewLibrary(id) {
        dispatch('view', { id });
    }

    function showSuccess(msg) {
        successMessage = msg;
        setTimeout(() => { successMessage = ''; }, 4000);
    }

    async function handleCreated(event) {
        showSuccess($_('libraries.createSuccess', { default: `Library "${event.detail.name}" created.` }));
        await loadLibraries();
    }

    function requestDelete(lib) {
        deleteTarget = { id: lib.id, name: lib.name };
        showDeleteModal = true;
    }

    async function handleDeleteConfirm() {
        isDeleting = true;
        try {
            await deleteLibrary(deleteTarget.id);
            showDeleteModal = false;
            showSuccess($_('libraries.deleteSuccess', { default: `Library "${deleteTarget.name}" deleted.` }));
            await loadLibraries();
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Delete failed';
        } finally {
            isDeleting = false;
        }
    }

    async function handleToggleSharing(lib) {
        if (!lib.is_owner && lib.is_owner !== undefined) return;
        const newState = !lib.is_shared;
        try {
            await toggleSharing(lib.id, newState);
            lib.is_shared = newState;
            const idx = libraries.findIndex(l => l.id === lib.id);
            if (idx !== -1) libraries[idx].is_shared = newState;
            applyFiltersAndPagination();
            showSuccess(newState
                ? $_('libraries.shareSuccess', { default: 'Library shared with organization.' })
                : $_('libraries.unshareSuccess', { default: 'Library is now private.' }));
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Failed to toggle sharing';
        }
    }

    function formatDate(ts) {
        if (!ts) return '';
        const d = typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts);
        return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
</script>

<div class="flex flex-col gap-5">
    <PageHeader
        title={$_('libraries.pageTitle', { default: 'Libraries' })}
        description={$_('libraries.pageDescription', { default: 'Manage your document libraries.' })}
    >
        {#snippet actions()}
            <Button variant="primary" onclick={() => createModal.open()}>
                <Icon name="plus" />{$_('libraries.createNew', { default: 'New Library' })}
            </Button>
        {/snippet}
    </PageHeader>

    <Tabs
        label={$_('libraries.pageTitle', { default: 'Libraries' })}
        tabs={[
            { id: 'my', label: $_('libraries.myLibraries', { default: 'My Libraries' }) },
            { id: 'shared', label: $_('libraries.sharedLibraries', { default: 'Shared' }) }
        ]}
        value={currentTab}
        onchange={handleTabSwitch}
    />

    {#if successMessage}
        <Alert tone="success">{successMessage}</Alert>
    {/if}

    {#if currentTabLibraries.length > 0}
        <FilterBar
            searchPlaceholder={$_('libraries.searchPlaceholder', { default: 'Search libraries...' })}
            searchValue={searchTerm}
            filters={[]}
            filterValues={{}}
            sortOptions={[
                { value: 'name', label: $_('libraries.name', { default: 'Name' }) },
                { value: 'created_at', label: $_('libraries.createdAt', { default: 'Created' }) }
            ]}
            {sortBy}
            {sortOrder}
            on:searchChange={handleSearchChange}
            on:sortChange={handleSortChange}
            on:clearFilters={handleClearFilters}
        />
    {/if}

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
            <Spinner />{$_('libraries.loading', { default: 'Loading libraries...' })}
        </p>
    {:else if error}
        <Alert tone="danger">
            {error}
            {#snippet actions()}
                <Button size="sm" onclick={() => loadLibraries()}>{$_('common.retry', { default: 'Retry' })}</Button>
            {/snippet}
        </Alert>
    {:else}
        <div class="rounded-xl border border-line bg-surface">
            {#if displayLibraries.length === 0}
                {#if currentTabLibraries.length === 0}
                    <EmptyState
                        title={currentTab === 'my'
                            ? $_('libraries.noOwned', { default: 'You have no libraries yet. Create one to get started!' })
                            : $_('libraries.noShared', { default: 'No shared libraries available.' })}
                    />
                {:else}
                    <EmptyState title={$_('libraries.noResults', { default: 'No libraries match your search.' })}>
                        <Button onclick={handleClearFilters}>{$_('common.clearFilters', { default: 'Clear filters' })}</Button>
                    </EmptyState>
                {/if}
            {:else}
                <ul>
                    {#each displayLibraries as lib (lib.id)}
                        <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 first:rounded-t-xl last:rounded-b-xl last:border-b-0 hover:bg-canvas">
                            <div class="min-w-0 flex-1">
                                <button
                                    type="button"
                                    onclick={() => viewLibrary(lib.id)}
                                    class="block max-w-full cursor-pointer truncate text-left text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent"
                                    title={lib.name}
                                >
                                    {lib.name}
                                </button>
                                <p class="truncate text-sm text-muted">
                                    {#if lib.item_count != null}<span class="tabular-nums">{$_('libraries.itemCount', { values: { count: lib.item_count }, default: `${lib.item_count} items` })}</span>{#if lib.description}{' · '}{/if}{/if}{lib.description || ''}
                                </p>
                            </div>
                            <div class="hidden shrink-0 items-center gap-1.5 sm:flex">
                                {#if currentTab === 'my'}
                                    {#if lib.is_shared}
                                        <Badge tone="success">{$_('libraries.sharing.shared', { default: 'Shared' })}</Badge>
                                    {:else}
                                        <Badge>{$_('libraries.sharing.private', { default: 'Private' })}</Badge>
                                    {/if}
                                {:else if lib.owner_name || lib.owner_email}
                                    <span class="max-w-40 truncate text-sm text-muted" title={$_('libraries.owner', { default: 'Owner' })}>{lib.owner_name || lib.owner_email}</span>
                                {/if}
                            </div>
                            <span class="hidden w-28 shrink-0 text-sm whitespace-nowrap text-muted tabular-nums md:block" title={$_('libraries.createdAt', { default: 'Created' })}>{formatDate(lib.created_at)}</span>
                            <Menu class="shrink-0" label={$_('libraries.actions', { default: 'Actions' })} items={rowActions(lib)} onselect={(action) => runAction(lib, action)} />
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>

        {#if totalPages > 1}
            <Pagination
                {currentPage}
                {totalPages}
                {totalItems}
                {itemsPerPage}
                on:pageChange={handlePageChange}
                on:itemsPerPageChange={handleItemsPerPageChange}
            />
        {/if}
    {/if}
</div>

<CreateLibraryModal bind:this={createModal} on:created={handleCreated} />

<ConfirmationModal
    bind:isOpen={showDeleteModal}
    bind:isLoading={isDeleting}
    title={$_('libraries.deleteModal.title', { default: 'Delete Library' })}
    message={$_('libraries.deleteModal.message', { default: `Are you sure you want to delete "${deleteTarget.name}"? All content will be permanently removed.` })}
    confirmText={$_('libraries.deleteModal.confirm', { default: 'Delete' })}
    variant="danger"
    onconfirm={handleDeleteConfirm}
    oncancel={() => { showDeleteModal = false; }}
/>
