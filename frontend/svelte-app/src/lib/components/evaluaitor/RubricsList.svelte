<script>
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { createEventDispatcher } from 'svelte';
  import { _, locale } from '$lib/i18n';
  import { getApiUrl } from '$lib/config';
  import {
    fetchRubrics,
    fetchPublicRubrics,
    fetchShowcaseRubrics,
    createRubric,
    duplicateRubric,
    deleteRubric,
    exportRubricJSON,
    exportRubricMarkdown,
    importRubric,
    toggleRubricVisibility
  } from '$lib/services/rubricService';
  
  // Import filtering/pagination components
  import Pagination from '../common/Pagination.svelte';
  import FilterBar from '../common/FilterBar.svelte';
  import { processListData } from '$lib/utils/listHelpers';
  import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
  import { Alert, Badge, Button, EmptyState, Icon, Menu, Spinner, Tabs } from '$lib/ui';

  // Create dispatcher for events
  const dispatch = createEventDispatcher();

  // State
  let allRubrics = $state([]);
  let displayRubrics = $state([]);
  let loading = $state(true);
  let error = $state(null);
  let activeTab = $state('my-rubrics'); // 'my-rubrics' | 'templates'
  
  // Filter/sort state
  let searchTerm = $state('');
  let sortBy = $state('updated_at');
  let sortOrder = $state('desc');
  
  // Pagination state
  let currentPage = $state(1);
  let itemsPerPage = $state(10);
  let totalPages = $state(1);
  let totalItems = $state(0);

  // Tag every load so a slow earlier fetch (e.g. 'my-rubrics') resolving
  // after a tab switch can't overwrite the now-current 'templates' list.
  // Also gate writes behind isMounted so unmount mid-fetch is safe. (#353, M3)
  let isMounted = true;
  let loadSeq = 0;
  onDestroy(() => { isMounted = false; });

  // Load all rubrics based on active tab
  async function loadRubrics() {
    const mySeq = ++loadSeq;
    loading = true;
    error = null;

    try {
      // Fetch all rubrics (backend max is 100 items)
      let response;
      const tabAtRequest = activeTab;
      if (tabAtRequest === 'my-rubrics') {
        response = await fetchRubrics(100, 0, {});
      } else {
        response = await fetchPublicRubrics(100, 0, {});
      }

      if (!isMounted || mySeq !== loadSeq) return;
      // The active tab might have changed AGAIN while we awaited; only commit
      // if the request matches the current tab.
      if (tabAtRequest !== activeTab) return;

      allRubrics = response.rubrics || [];
      applyFiltersAndPagination();
    } catch (err) {
      if (!isMounted || mySeq !== loadSeq) return;
      if (err instanceof Error && err.message.startsWith('Session expired')) return;
      error = err.message || `Failed to load ${activeTab === 'my-rubrics' ? 'rubrics' : 'templates'}`;
      console.error(`Error loading ${activeTab}:`, err);
      allRubrics = [];
      displayRubrics = [];
    } finally {
      if (isMounted && mySeq === loadSeq) loading = false;
    }
  }
  
  // Apply filters, sorting, and pagination
  function applyFiltersAndPagination() {
    const result = processListData(allRubrics, {
      search: searchTerm,
      searchFields: ['title', 'description'],
      filters: {},
      sortBy,
      sortOrder,
      page: currentPage,
      itemsPerPage
    });
    
    displayRubrics = result.items;
    totalItems = result.filteredCount;
    totalPages = result.totalPages;
    currentPage = result.currentPage;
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
    sortBy = 'updated_at';
    sortOrder = 'desc';
    currentPage = 1;
    applyFiltersAndPagination();
  }

  // Handle rubric actions
  function handleView(rubric) {
    goto(`/evaluaitor/${rubric.rubric_id}`);
  }

  function handleEdit(rubric) {
    goto(`/evaluaitor/${rubric.rubric_id}?edit=true`);
  }

  // Delete: ask first, then delete and reload the list
  let showDeleteModal = $state(false);
  let isDeleting = $state(false);
  /** @type {any} */
  let rubricToDelete = $state(null);

  function handleDelete(rubric) {
    rubricToDelete = rubric;
    showDeleteModal = true;
  }

  async function handleDeleteConfirm() {
    if (!rubricToDelete) return;
    const rubric = rubricToDelete;
    isDeleting = true;
    try {
      await deleteRubric(rubric.rubric_id);
      dispatch('delete', { id: rubric.rubric_id, title: rubric.title });
      showDeleteModal = false;
      rubricToDelete = null;
      loadRubrics();
    } catch (err) {
      console.error('Error deleting rubric:', err);
      showDeleteModal = false;
      error = err instanceof Error ? err.message : 'Failed to delete rubric';
    } finally {
      isDeleting = false;
    }
  }

  function handleDeleteCancel() {
    showDeleteModal = false;
    rubricToDelete = null;
  }

  async function handleExport(rubric) {
    try {
      // Export both JSON and Markdown formats
      await handleExportJSON(rubric);
      await handleExportMarkdown(rubric);
    } catch (error) {
      console.error('Export failed:', error);
      // You could show a toast notification here
    }
  }

  async function handleExportJSON(rubric) {
    try {
      const token = localStorage.getItem('userToken');
      if (!token) {
        throw new Error('Not authenticated');
      }

      const apiUrl = getApiUrl(`/rubrics/${rubric.rubric_id}/export/json`);
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export rubric as JSON');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      // Get filename from Content-Disposition header or create default
      const disposition = response.headers.get('Content-Disposition');
      const filename = disposition ?
        disposition.split('filename=')[1]?.replace(/"/g, '') :
        `rubric-${rubric.rubric_id}.json`;

      // Trigger download
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

    } catch (error) {
      console.error('JSON export failed:', error);
      throw error;
    }
  }

  async function handleExportMarkdown(rubric) {
    try {
      const token = localStorage.getItem('userToken');
      if (!token) {
        throw new Error('Not authenticated');
      }

      const apiUrl = getApiUrl(`/rubrics/${rubric.rubric_id}/export/markdown`);
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to export rubric as Markdown');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      // Get filename from Content-Disposition header or create default
      const disposition = response.headers.get('Content-Disposition');
      const filename = disposition ?
        disposition.split('filename=')[1]?.replace(/"/g, '') :
        `rubric-${rubric.rubric_id}.md`;

      // Trigger download
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

    } catch (error) {
      console.error('Markdown export failed:', error);
      throw error;
    }
  }

  async function handleToggleVisibility(rubric) {
    try {
      const newVisibility = !rubric.is_public;
      console.log(`Toggling rubric ${rubric.rubric_id} visibility to ${newVisibility ? 'public' : 'private'}`);
      
      await toggleRubricVisibility(rubric.rubric_id, newVisibility);
      
      // Update local state
      rubric.is_public = newVisibility;
      
      console.log(`Rubric visibility updated successfully to ${newVisibility ? 'public' : 'private'}`);
      
      // Refresh the list to ensure consistency
      loadRubrics();
    } catch (error) {
      console.error('Error toggling visibility:', error);
      // You could show a toast notification here
    }
  }

  async function handleCreateCopy(rubric) {
    try {
      const newRubric = await duplicateRubric(rubric.rubric_id);
      // Navigate to the new rubric for editing
      goto(`/evaluaitor/${newRubric.rubric.rubricId}?edit=true`);
    } catch (error) {
      console.error('Error creating copy:', error);
      // You could show a toast notification here
    }
  }

  function switchTab(tab) {
    if (tab !== activeTab) {
      activeTab = tab;
      searchTerm = ''; // Reset search on tab switch
      currentPage = 1;
      loadRubrics();
    }
  }

  function handleRefresh() {
    loadRubrics();
  }

  // Initialize
  onMount(() => {
    loadRubrics();
  });

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);

  /** @param {any} rubric */
  function rowActions(rubric) {
    const view = { id: 'view', label: t('rubrics.actions.view', 'View') };
    const exportItem = { id: 'export', label: t('rubrics.actions.export', 'Export (JSON & Markdown)') };
    if (activeTab !== 'my-rubrics') {
      return [view, exportItem, { id: 'copy', label: t('rubrics.actions.createCopy', 'Create Copy') }];
    }
    return [
      view,
      { id: 'edit', label: t('rubrics.actions.edit', 'Edit') },
      exportItem,
      {
        id: 'visibility',
        label: rubric.is_public ? t('rubrics.actions.makePrivate', 'Make Private') : t('rubrics.actions.makePublic', 'Make Public')
      },
      { id: 'delete', label: t('rubrics.actions.delete', 'Delete'), danger: true, separatorBefore: true }
    ];
  }

  /** @param {any} rubric @param {string} action */
  function runAction(rubric, action) {
    if (action === 'view') handleView(rubric);
    else if (action === 'edit') handleEdit(rubric);
    else if (action === 'export') handleExport(rubric);
    else if (action === 'visibility') handleToggleVisibility(rubric);
    else if (action === 'copy') handleCreateCopy(rubric);
    else if (action === 'delete') handleDelete(rubric);
  }
</script>

<div class="flex flex-col gap-4">
  <Tabs
    label={t('rubrics.title', 'Evaluaitor')}
    tabs={[
      { id: 'my-rubrics', label: t('rubrics.tabs.myRubrics', 'My Rubrics') },
      { id: 'templates', label: t('rubrics.tabs.templates', 'Templates') }
    ]}
    value={activeTab}
    onchange={switchTab}
  />

  {#if activeTab === 'templates'}
    <Alert>
      {t('rubrics.templatesTabInfo', 'Note: Rubrics you own will not appear in this list, even if they are public. Your own public rubrics can be found in the "My Rubrics" tab.')}
    </Alert>
  {/if}

  {#if loading}
    <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
      <Spinner />{t('rubrics.loading', 'Loading rubrics...')}
    </p>
  {:else if error}
    <Alert tone="danger" title={t('rubrics.errorTitle', 'Error:')}>
      {error}
      {#snippet actions()}
        <Button size="sm" onclick={handleRefresh}>{t('common.refresh', 'Refresh')}</Button>
      {/snippet}
    </Alert>
  {:else}
    <FilterBar
      searchPlaceholder={t('rubrics.searchPlaceholder', 'Search rubrics by title, description...')}
      searchValue={searchTerm}
      filters={[]}
      filterValues={{}}
      sortOptions={[
        { value: 'title', label: t('common.sortByName', 'Title') },
        { value: 'updated_at', label: t('common.sortByUpdated', 'Last Modified') },
        { value: 'created_at', label: t('common.sortByCreated', 'Created Date') }
      ]}
      {sortBy}
      {sortOrder}
      on:searchChange={handleSearchChange}
      on:sortChange={handleSortChange}
      on:clearFilters={handleClearFilters}
    />

    <div class="rounded-xl border border-line bg-surface">
      <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-2">
        <p class="text-sm text-muted tabular-nums">
          {#if searchTerm}
            {t('rubrics.showingFiltered', 'Showing')} <span class="font-semibold text-ink">{totalItems}</span>
            {t('rubrics.of', 'of')} <span class="font-semibold text-ink">{allRubrics.length}</span>
            {t('rubrics.totalItems', 'rubrics')}
          {:else}
            <span class="font-semibold text-ink">{totalItems}</span> {t('rubrics.totalItems', 'rubrics')}
          {/if}
        </p>
        <Button variant="ghost" size="sm" iconOnly onclick={handleRefresh} disabled={loading} title={t('common.refresh', 'Refresh')} aria-label={t('common.refresh', 'Refresh')}>
          <Icon name="refresh" size={16} />
        </Button>
      </div>

      {#if displayRubrics.length === 0}
        {#if allRubrics.length === 0}
          <EmptyState title={t('rubrics.noRubrics', 'No rubrics found.')} />
        {:else}
          <EmptyState title={t('rubrics.noMatches', 'No rubrics match your search')}>
            <Button onclick={handleClearFilters}>{t('common.clearFilters', 'Clear search')}</Button>
          </EmptyState>
        {/if}
      {:else}
        <ul>
          {#each displayRubrics as rubric (rubric.id)}
            {@const context = [rubric.subject, rubric.gradeLevel].filter(Boolean).join(' · ')}
            <li class="relative flex items-center gap-4 border-b border-line px-5 py-3 last:rounded-b-xl last:border-b-0 hover:bg-canvas">
              <div class="min-w-0 flex-1">
                <a
                  href="{base}/evaluaitor/{rubric.rubric_id}"
                  class="block truncate text-sm font-semibold text-ink after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-accent"
                  title={rubric.title}
                >{rubric.title}</a>
                <p class="truncate text-sm text-muted">{rubric.description || t('rubrics.noDescription', 'No description provided')}</p>
                {#if context}<p class="truncate text-xs text-muted md:hidden">{context}</p>{/if}
              </div>
              <span class="hidden w-44 shrink-0 truncate text-sm text-muted md:block" title={context}>{context}</span>
              <div class="hidden shrink-0 sm:block">
                {#if rubric.is_showcase}
                  <Badge tone="warn" dot>{t('rubrics.status.showcase', 'Showcase')}</Badge>
                {:else if rubric.is_public}
                  <Badge tone="success" dot>{t('rubrics.status.public', 'Public')}</Badge>
                {:else}
                  <Badge dot>{t('rubrics.status.private', 'Private')}</Badge>
                {/if}
              </div>
              <span class="hidden w-24 shrink-0 text-sm whitespace-nowrap text-muted tabular-nums lg:block" title={t('rubrics.lastModified', 'Modified')}>
                {new Date(rubric.updated_at * 1000).toLocaleDateString()}
              </span>
              <Menu class="shrink-0" label={t('rubrics.table.actions', 'Actions')} items={rowActions(rubric)} onselect={(action) => runAction(rubric, action)} />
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
        itemsPerPageOptions={[5, 10, 25, 50]}
        on:pageChange={handlePageChange}
        on:itemsPerPageChange={handleItemsPerPageChange}
      />
    {/if}
  {/if}
</div>

<ConfirmationModal
  bind:isOpen={showDeleteModal}
  bind:isLoading={isDeleting}
  title={t('rubrics.deleteModal.title', 'Delete Rubric')}
  message={$locale
    ? $_('rubrics.deleteModal.confirmation', { values: { name: rubricToDelete?.title ?? '' }, default: 'Are you sure you want to delete the rubric "{name}"? This action cannot be undone.' })
    : `Are you sure you want to delete the rubric "${rubricToDelete?.title ?? ''}"? This action cannot be undone.`}
  confirmText={t('rubrics.actions.delete', 'Delete')}
  variant="danger"
  onconfirm={handleDeleteConfirm}
  oncancel={handleDeleteCancel}
/>
