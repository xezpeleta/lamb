<script>
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { goto } from '$app/navigation';
  import { createEventDispatcher } from 'svelte';
  import { user } from '$lib/stores/userStore';
  import { getAssistants, getSharedAssistants, deleteAssistant, downloadAssistant } from '$lib/services/assistantService';
  import { base } from '$app/paths';
  import { browser } from '$app/environment';
  import { _, locale } from '$lib/i18n';
  import { isKbBasedRag } from '$lib/utils/ragProcessorHelpers.js';
  
  // Import new components and utilities
  import Pagination from './common/Pagination.svelte';
  import FilterBar from './common/FilterBar.svelte';
  import ConfirmationModal from './modals/ConfirmationModal.svelte';
  import { processListData } from '$lib/utils/listHelpers';
    import { formatDateForTable, formatDateHuman } from '$lib/utils/dateHelpers';
  import { getAssistantMetadataObject } from '$lib/utils/assistantData';
  import { Alert, Badge, Button, EmptyState, Icon, Menu } from '$lib/ui';

    // State for the delete confirmation modal
    let showDeleteModal = $state(false);
    /** @type {{ id: number|null, name: string, published: boolean }} */
    let deleteTarget = $state({ id: null, name: '', published: false });
    let isDeleting = $state(false);
    // Handler to open the delete confirmation modal
    function handleDelete(assistant) {
        deleteTarget = {
            id: assistant.id,
            name: assistant.name ?? '',
            published: !!assistant.published
        };
        showDeleteModal = true;
    }

    // Handler to confirm deletion from the modal
    async function handleDeleteConfirm() {
        if (!deleteTarget.id || isDeleting) return;
        isDeleting = true;
        try {
            await deleteAssistant(deleteTarget.id);
            await loadAllAssistants(); // Refresh the list automatically
            showDeleteModal = false;
            deleteTarget = { id: null, name: '', published: false };
        } catch (err) {
            console.error('Error deleting assistant:', err);
            // Optional: show error to user
        } finally {
            isDeleting = false;
        }
    }

    // Handler to cancel deletion from the modal
    function handleDeleteCancel() {
        if (isDeleting) return;
        showDeleteModal = false;
        deleteTarget = { id: null, name: '', published: false };
    }
  
  // ✅ CORRECT: Props using $props()
  let { showShared = false } = $props();
  
  // Default text for when i18n isn't loaded yet
  let localeLoaded = $state(!!get(locale));
  const dispatch = createEventDispatcher();
  
  // All assistants (fetched once)
  /** @type {Array<any>} */
  let allAssistants = $state([]);
  
  // Filtered and paginated assistants (for display)
  /** @type {Array<any>} */
  let displayAssistants = $state([]);
  
  // Loading and error states
  let loading = $state(true);
  /** @type {string | null} */
  let error = $state(null);
  let isRefreshing = $state(false);
  
  // Filter state
  let searchTerm = $state('');
  let filterStatus = $state(''); // '', 'published', 'unpublished'
  
  // Sort state
  let sortBy = $state('updated_at');
  let sortOrder = $state('desc');
  
  // Pagination state
  let currentPage = $state(1);
  let itemsPerPage = $state(10);
  let totalPages = $state(1);
  let totalItems = $state(0);
  
  // Lifecycle and Data Loading
  let localeUnsubscribe = () => {};
  let userUnsubscribe = () => {};
  // Track mount status so the retry recursion in loadAllAssistants does not
  // resume after the component has been destroyed (e.g. logout, route change
  // mid-retry). Without this, setState fires on a destroyed component. (#352, H8)
  let isMounted = true;

  onMount(() => {
    localeUnsubscribe = locale.subscribe(value => {
      if (value) {
        localeLoaded = true;
      }
    });
    
    if (browser) {
      userUnsubscribe = user.subscribe(userData => {
        if (userData.isLoggedIn) {
          if (allAssistants.length === 0 && !loading) {
             console.log('User logged in, loading assistants...');
             loadAllAssistants();
          }
        } else {
          console.log('User logged out, clearing assistants.');
          allAssistants = [];
          displayAssistants = [];
          totalItems = 0;
          currentPage = 1;
          error = null;
          loading = false; 
        }
      });

      const initialUserData = $user;
      if(initialUserData.isLoggedIn) {
        console.log('User already logged in on mount, loading assistants...');
        loadAllAssistants();
      }
    }
    
    return () => {
      isMounted = false;
      localeUnsubscribe();
      if (userUnsubscribe) userUnsubscribe();
    };
  });

  // Load all assistants (with high limit for client-side processing)
  // retryAttempt tracks whether we've already retried (to avoid infinite loops)
  async function loadAllAssistants(retryAttempt = false) {
    if (!isMounted) return;
    loading = true;
    error = null;
    try {
      console.log(showShared ? 'Fetching shared assistants...' : 'Fetching all assistants...');
      const response = showShared
        ? await getSharedAssistants()
        : await getAssistants(100, 0); // Backend max is 100 items
      console.log('Received assistants:', response);

      if (!isMounted) return;
      allAssistants = response.assistants || [];
      applyFiltersAndPagination();
    } catch (err) {
      console.error('Error loading assistants:', err);
      if (!retryAttempt && isMounted) {
        console.log('Will retry loading assistants in 1 second...');
        loading = true;
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (!isMounted) return; // Don't recurse if unmounted while waiting
        return loadAllAssistants(true);
      }
      if (!isMounted) return;
      error = err instanceof Error ? err.message : String(err);
      allAssistants = [];
      displayAssistants = [];
      totalItems = 0;
    } finally {
      if (isMounted) loading = false;
    }
  }
  
  // Apply filters, sorting, and pagination
  function applyFiltersAndPagination() {
    const result = processListData(allAssistants, {
      search: searchTerm,
      searchFields: ['name', 'description', 'owner'],
      filters: {
        published: filterStatus === '' ? null : (filterStatus === 'published')
      },
      sortBy,
      sortOrder,
      page: currentPage,
      itemsPerPage
    });
    
    displayAssistants = result.items;
    totalItems = result.filteredCount;
    totalPages = result.totalPages;
    currentPage = result.currentPage; // Use safe page from result
  }
  
  // Refresh function
  async function handleRefresh() {
    if (isRefreshing) return;
    console.log('Manual refresh triggered...');
    isRefreshing = true;
    await loadAllAssistants();
    isRefreshing = false;
  }
  
  // --- Filter and Pagination Event Handlers ---
  
  function handleSearchChange(event) {
    searchTerm = event.detail.value;
    currentPage = 1; // Reset to first page
    applyFiltersAndPagination();
  }
  
  function handleFilterChange(event) {
    const { key, value } = event.detail;
    if (key === 'status') {
      filterStatus = value;
    }
    currentPage = 1; // Reset to first page
    applyFiltersAndPagination();
  }
  
  function handleSortChange(event) {
    sortBy = event.detail.sortBy;
    sortOrder = event.detail.sortOrder;
    applyFiltersAndPagination();
  }
  
  // Handle column header click for sorting
  function handleColumnSort(column) {
    if (sortBy === column) {
      // Toggle order if clicking same column
      sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      // Set new column with default descending order
      sortBy = column;
      sortOrder = 'desc';
    }
    applyFiltersAndPagination();
  }
  
  // Handle date column sort - toggles between created_at and updated_at
  function handleDateColumnSort() {
    if (sortBy === 'created_at' || sortBy === 'updated_at') {
      // Toggle between created_at and updated_at
      if (sortBy === 'created_at') {
        sortBy = 'updated_at';
      } else {
        sortBy = 'created_at';
      }
      // Keep the same sort order
    } else {
      // Start with updated_at (default)
      sortBy = 'updated_at';
      sortOrder = 'desc';
    }
    applyFiltersAndPagination();
  }
  
  function handlePageChange(event) {
    currentPage = event.detail.page;
    applyFiltersAndPagination();
  }
  
  function handleItemsPerPageChange(event) {
    itemsPerPage = event.detail.itemsPerPage;
    currentPage = 1; // Reset to first page
    applyFiltersAndPagination();
  }
  
  function handleClearFilters() {
    searchTerm = '';
    filterStatus = '';
    sortBy = 'updated_at';
    sortOrder = 'desc';
    currentPage = 1;
    applyFiltersAndPagination();
  }
  
  // --- Action Handlers --- 

  /**
   * Handle view button click
   * @param {number} id - The ID of the assistant to view
   */
  function handleView(id) { 
    console.log(`View assistant (navigate to detail view): ${id}`);
    const targetUrl = `${base}/assistants?view=detail&id=${id}`;
    console.log('[AssistantsList] Navigating to view:', targetUrl);
    goto(targetUrl); 
  }
  
  /**
   * Handle edit button click
   * @param {number} id - The ID of the assistant to edit
   */
  function handleEdit(id) { 
    console.log(`Edit assistant (navigate to detail view in edit mode): ${id}`);
    const targetUrl = `${base}/assistants?view=detail&id=${id}&startInEdit=true`;
    console.log('[AssistantsList] Navigating to edit:', targetUrl);
    goto(targetUrl); 
  }
  

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => (localeLoaded ? $_(key, { default: fallback }) : fallback);
  /** The name a teacher gave it, without the owner prefix the backend adds. @param {any} assistant */
  const displayName = (assistant) => (assistant.name || '-').replace(/^\d+_/, '');
  /** @param {any} assistant */
  function rowActions(assistant) {
    return [
      { id: 'view', label: t('assistants.actions.view', 'View') },
      { id: 'export', label: t('assistants.actions.export', 'Export JSON') },
      // A published assistant is unpublished first, from its own page.
      ...(assistant.published ? [] : [{ id: 'delete', label: t('assistants.actions.delete', 'Delete'), danger: true, separatorBefore: true }])
    ];
  }
  /** @param {any} assistant @param {string} action */
  function runAction(assistant, action) {
    if (action === 'view') handleView(assistant.id);
    else if (action === 'export') dispatch('export', { id: assistant.id });
    else if (action === 'delete') handleDelete(assistant);
  }
</script>
{#if !loading && !error}
<span hidden data-aac-resource="assistants" data-aac-id="" data-aac-tab=""></span>
{/if}

<div class="flex flex-col gap-4">
    {#if loading}
        <p class="py-6 text-center text-sm text-muted" role="status">{t('assistants.loading', 'Loading assistants...')}</p>
    {:else if error}
        <Alert tone="danger" title={t('assistants.errorTitle', 'Error:')}>{error}</Alert>
    {:else}
        <FilterBar
            searchPlaceholder={t('assistants.searchPlaceholder', 'Search assistants by name, description...')}
            searchValue={searchTerm}
            filters={[
                {
                    key: 'status',
                    label: t('assistants.filters.status', 'Status'),
                    options: [
                        { value: 'published', label: t('assistants.status.published', 'Published') },
                        { value: 'unpublished', label: t('assistants.status.unpublished', 'Not Published') }
                    ]
                }
            ]}
            filterValues={{ status: filterStatus }}
            sortOptions={[
                { value: 'name', label: t('assistants.sort.name', 'Name') },
                { value: 'updated_at', label: t('assistants.sort.updated', 'Last Modified') },
                { value: 'created_at', label: t('assistants.sort.created', 'Created Date') }
            ]}
            {sortBy}
            {sortOrder}
            on:searchChange={handleSearchChange}
            on:filterChange={handleFilterChange}
            on:sortChange={handleSortChange}
            on:clearFilters={handleClearFilters}
        />

        <div class="overflow-hidden rounded-xl border border-line bg-surface">
            <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-2">
                <p class="text-sm text-muted tabular-nums">
                    {#if searchTerm || filterStatus}
                        {t('assistants.showingFiltered', 'Showing')} <span class="font-semibold text-ink">{totalItems}</span> {t('assistants.of', 'of')} <span class="font-semibold text-ink">{allAssistants.length}</span> {t('assistants.totalItems', 'assistants')}
                    {:else}
                        <span class="font-semibold text-ink">{totalItems}</span> {t('assistants.totalItems', 'assistants')}
                    {/if}
                </p>
                <Button variant="ghost" size="sm" iconOnly onclick={handleRefresh} disabled={loading || isRefreshing} title={t('common.refresh', 'Refresh')} aria-label={t('common.refresh', 'Refresh')}>
                    <Icon name="refresh" size={16} class={isRefreshing ? 'animate-spin' : ''} />
                </Button>
            </div>

            {#if displayAssistants.length === 0}
                {#if allAssistants.length === 0}
                    <EmptyState title={t('assistants.noAssistants', 'No assistants found.')} />
                {:else}
                    <EmptyState title={t('assistants.noMatches', 'No assistants match your filters')}>
                        <Button onclick={handleClearFilters}>{t('common.clearFilters', 'Clear filters')}</Button>
                    </EmptyState>
                {/if}
            {:else}
                <ul>
                    {#each displayAssistants as assistant (assistant.id)}
                        {@const config = assistant.metadata ? getAssistantMetadataObject(assistant) : {}}
                        <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:border-b-0 hover:bg-canvas">
                            <div class="min-w-0 flex-1">
                                <a
                                    href="{base}/assistants?view=detail&id={assistant.id}"
                                    class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent"
                                    title={assistant.name}
                                >{displayName(assistant)}</a>
                                <p class="truncate text-sm text-muted">{assistant.description || t('assistants.noDescription', 'No description provided')}</p>
                            </div>
                            <div class="hidden shrink-0 items-center gap-1.5 sm:flex">
                                {#if showShared}<Badge>{t('assistants.status.sharedWithYou', 'Shared with you')}</Badge>{/if}
                                {#if assistant.published}
                                    <Badge tone="success" dot>{t('assistants.status.published', 'Published')}</Badge>
                                {:else}
                                    <Badge dot>{t('assistants.status.unpublished', 'Unpublished')}</Badge>
                                {/if}
                            </div>
                            <span class="hidden w-40 shrink-0 truncate text-sm text-muted lg:block" title={t('assistants.table.llm', 'LLM')}>{config.llm || ''}</span>
                            <span class="hidden w-28 shrink-0 text-right text-sm whitespace-nowrap text-muted md:block" title="{t('assistants.sort.updated', 'Last Modified')}: {formatDateForTable(assistant.updated_at)}">{formatDateHuman(assistant.updated_at, $locale)}</span>
                            <Menu class="shrink-0" label={t('assistants.table.actions', 'Actions')} items={rowActions(assistant)} onselect={(action) => runAction(assistant, action)} />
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
                itemsPerPageOptions={[5, 10, 25, 50, 100]}
                on:pageChange={handlePageChange}
                on:itemsPerPageChange={handleItemsPerPageChange}
            />
        {/if}
    {/if}
</div>

<!-- Delete Confirmation Modal (rendered once, outside the loop) -->
<ConfirmationModal
    bind:isOpen={showDeleteModal}
    bind:isLoading={isDeleting}
    title={localeLoaded ? $_('assistants.deleteModal.title', { default: 'Delete Assistant' }) : 'Delete Assistant'}
    message={localeLoaded ? $_('assistants.deleteModal.confirmation', { values: { name: deleteTarget.name }, default: `Are you sure you want to delete the assistant "${deleteTarget.name}"? This action cannot be undone.` }) : `Are you sure you want to delete the assistant "${deleteTarget.name}"? This action cannot be undone.`}
    confirmText={localeLoaded ? $_('assistants.deleteModal.confirmButton', { default: 'Delete' }) : 'Delete'}
    variant="danger"
    onconfirm={handleDeleteConfirm}
    oncancel={handleDeleteCancel}
/>