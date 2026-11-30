<script>
  import { onMount } from 'svelte';
  import { _, locale } from '$lib/i18n';
  import { base } from '$app/paths';
  import { afterNavigate } from '$app/navigation';
  import {
    currentTab,
    currentTemplates,
    currentLoading,
    currentTotal,
    userTemplates,
    sharedTemplates,
    loadAllUserTemplates,
    loadAllSharedTemplates,
    switchTab,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    duplicateTemplate,
    toggleSharing,
    selectedTemplateIds,
    toggleTemplateSelection,
    clearSelection,
    exportSelected,
    templateError
  } from '$lib/stores/templateStore';
  
  // Import filtering/pagination components
  import Pagination from '$lib/components/common/Pagination.svelte';
  import FilterBar from '$lib/components/common/FilterBar.svelte';
  import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
  import { processListData } from '$lib/utils/listHelpers';
  import { getAssistants } from '$lib/services/assistantService';
  import { Alert, Badge, Button, Card, Dialog, EmptyState, Field, Icon, Menu, PageHeader, Spinner, Tabs, inputClass } from '$lib/ui';
  
  // View state
  let view = $state('list'); // 'list' | 'create' | 'edit' | 'view'
  let editingTemplate = $state(null);
  let showDeleteModal = $state(false);
  let templateToDelete = $state(null);
  let isDeleting = $state(false);
  let showImportModal = $state(false);
  let userAssistants = $state([]);
  
  // Form state
  let formData = $state({
    name: '',
    description: '',
    system_prompt: '',
    prompt_template: '',
    is_shared: false
  });
  
  // Client-side filtering/sorting/pagination state
  let displayTemplates = $state([]);
  let searchTerm = $state('');
  let sortBy = $state('updated_at');
  let sortOrder = $state('desc');
  let currentPage = $state(1);
  let itemsPerPage = $state(10);
  let totalPages = $state(1);
  let totalItems = $state(0);
  
  // Load templates on mount
  onMount(() => {
    loadAllUserTemplates();
  });
  
  // Apply client-side filtering/sorting/pagination
  function applyFiltersAndPagination() {
    const allTemplates = $currentTab === 'my' ? $userTemplates : $sharedTemplates;
    
    const result = processListData(allTemplates, {
      search: searchTerm,
      searchFields: ['name', 'description', 'system_prompt', 'prompt_template'],
      filters: {},
      sortBy,
      sortOrder,
      page: currentPage,
      itemsPerPage
    });
    
    displayTemplates = result.items;
    totalItems = result.filteredCount;
    totalPages = result.totalPages;
    currentPage = result.currentPage;
  }
  
  // Watch for template store changes and reapply filters
  $effect(() => {
    // Trigger when templates or tab changes
    $userTemplates;
    $sharedTemplates;
    $currentTab;
    if (view === 'list') {
      applyFiltersAndPagination();
    }
  });
  
  // Handle tab switch
  async function handleTabSwitch(tab) {
    currentTab.set(tab);
    clearSelection();
    searchTerm = ''; // Reset search on tab switch
    currentPage = 1;
    
    // Load all templates for the new tab
    if (tab === 'my') {
      await loadAllUserTemplates();
    } else {
      await loadAllSharedTemplates();
    }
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
  
  function handleCancelDeleteModal() {
    showDeleteModal = false;
    templateToDelete = null;
  }
  
  // Handle create new template
  function handleCreate() {
    formData = {
      name: '',
      description: '',
      system_prompt: '',
      prompt_template: '',
      is_shared: false
    };
    editingTemplate = null;
    view = 'create';
  }
  
  // Handle view template (clicking on template in list)
  function handleView(template) {
    editingTemplate = template;
    formData = {
      name: template.name,
      description: template.description || '',
      system_prompt: template.system_prompt || '',
      prompt_template: template.prompt_template || '',
      is_shared: template.is_shared
    };
    view = 'view';
  }
  
  // Handle edit template
  function handleEdit(template) {
    editingTemplate = template;
    formData = {
      name: template.name,
      description: template.description || '',
      system_prompt: template.system_prompt || '',
      prompt_template: template.prompt_template || '',
      is_shared: template.is_shared
    };
    view = 'edit';
  }
  
  // Event handler that finds template by ID from event        
  function handleSelectionChange(event) {
    const templateId = parseInt(event.currentTarget.dataset.templateId);
    toggleTemplateSelection(templateId);
  }
  
  function handleViewClick(event) {
    const templateId = parseInt(event.currentTarget.dataset.templateId);
    const template = $currentTemplates.find(t => t.id === templateId);
    if (template) handleView(template);
  }
  
  // Import from assistant
  async function handleImportFromAssistant() {
    // Load user's assistants
    try {
      const response = await getAssistants(100, 0);
      userAssistants = response.assistants || [];
      showImportModal = true;
    } catch (error) {
      console.error('Error loading assistants:', error);
    }
  }
  
  function handleSelectAssistant(assistant) {
    formData.system_prompt = assistant.system_prompt || '';
    formData.prompt_template = assistant.prompt_template || '';
    if (!formData.name) {
      formData.name = `Template from ${assistant.name}`;
    }
    showImportModal = false;
  }
  
  // Handle save (create or update)
  async function handleSave() {
    try {
      if (editingTemplate) {
        // Update
        await updateTemplate(editingTemplate.id, formData);
      } else {
        // Create
        await createTemplate(formData);
      }
      view = 'list';
      editingTemplate = null;
    } catch (error) {
      // Error is handled by store
    }
  }
  
  // Handle cancel
  function handleCancel() {
    view = 'list';
    editingTemplate = null;
  }
  
  // Handle delete request
  function handleDeleteRequest(template) {
    templateToDelete = template;
    showDeleteModal = true;
  }
  
  // Handle delete confirm
  async function handleDeleteConfirm() {
    if (templateToDelete) {
      isDeleting = true;
      try {
        await deleteTemplate(templateToDelete.id);
        showDeleteModal = false;
        templateToDelete = null;
      } catch (error) {
        // Error is handled by store
      } finally {
        isDeleting = false;
      }
    }
  }
  
  // Handle duplicate
  async function handleDuplicate(template) {
    try {
      await duplicateTemplate(template.id);
    } catch (error) {
      // Error is handled by store
    }
  }
  
  // Handle share toggle
  async function handleToggleSharing(template) {
    try {
      await toggleSharing(template.id, !template.is_shared);
    } catch (error) {
      // Error is handled by store
    }
  }
  
  // Handle export
  async function handleExport() {
    try {
      await exportSelected();
    } catch (error) {
      // Error is handled by store
    }
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);

  // The breadcrumb links back to this same page: a navigation to it returns to the list
  afterNavigate(() => {
    view = 'list';
    editingTemplate = null;
  });

  let allCount = $derived($currentTab === 'my' ? $userTemplates.length : $sharedTemplates.length);
  let formTitle = $derived(
    view === 'view'
      ? t('promptTemplates.viewTemplate', 'View Template')
      : editingTemplate
        ? t('promptTemplates.editTemplate', 'Edit Template')
        : t('promptTemplates.createTemplate', 'Create Template')
  );

  /** @param {any} template */
  function rowActions(template) {
    const duplicate = { id: 'duplicate', label: t('common.duplicate', 'Duplicate') };
    if (!template.is_owner) return [duplicate];
    return [
      { id: 'edit', label: t('common.edit', 'Edit') },
      duplicate,
      { id: 'share', label: template.is_shared ? 'Unshare' : 'Share' },
      { id: 'delete', label: t('common.delete', 'Delete'), danger: true, separatorBefore: true }
    ];
  }

  /** @param {any} template @param {string} action */
  function runAction(template, action) {
    if (action === 'edit') handleEdit(template);
    else if (action === 'duplicate') handleDuplicate(template);
    else if (action === 'share') handleToggleSharing(template);
    else if (action === 'delete') handleDeleteRequest(template);
  }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
  {#if view === 'list'}
    <PageHeader
      title={t('promptTemplates.title', 'Prompt Templates')}
      description={t('promptTemplates.description', 'Create and manage reusable prompt templates for your assistants')}
    >
      {#snippet actions()}
        {#if $currentTab === 'my'}
          <Button variant="primary" onclick={handleCreate}><Icon name="plus" />{t('promptTemplates.createNew', 'New Template')}</Button>
        {/if}
      {/snippet}
    </PageHeader>

    {#if $templateError}<Alert tone="danger">{$templateError}</Alert>{/if}

    <Tabs
      label={t('promptTemplates.title', 'Prompt Templates')}
      tabs={[
        { id: 'my', label: t('promptTemplates.myTemplates', 'My Templates') },
        { id: 'shared', label: t('promptTemplates.sharedTemplates', 'Shared Templates') }
      ]}
      value={$currentTab}
      onchange={handleTabSwitch}
    />

    {#if $currentTab === 'shared'}
      <Alert>
        {t('promptTemplates.sharedTabInfo', 'Note: Templates you own will not appear in this list, even if they are shared. Your own shared templates can be found in the "My Templates" tab.')}
      </Alert>
    {/if}

    <FilterBar
      searchPlaceholder={t('promptTemplates.searchPlaceholder', 'Search templates...')}
      searchValue={searchTerm}
      filters={[]}
      filterValues={{}}
      sortOptions={[
        { value: 'name', label: t('common.sortByName', 'Name') },
        { value: 'updated_at', label: t('common.sortByUpdated', 'Last Modified') },
        { value: 'created_at', label: t('common.sortByCreated', 'Created Date') }
      ]}
      {sortBy}
      {sortOrder}
      on:searchChange={handleSearchChange}
      on:sortChange={handleSortChange}
      on:clearFilters={handleClearFilters}
    />

    {#if $selectedTemplateIds.length > 0}
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sunken px-4 py-2" role="status">
        <p class="text-sm font-semibold text-ink tabular-nums">
          {$selectedTemplateIds.length} {t('promptTemplates.selected', 'selected')}
        </p>
        <div class="flex flex-wrap gap-2">
          <Button size="sm" onclick={handleExport}>
            <Icon name="download" size={14} />{t('promptTemplates.export', 'Export')} ({$selectedTemplateIds.length})
          </Button>
          <Button variant="ghost" size="sm" onclick={clearSelection}>{t('common.clearSelection', 'Clear')}</Button>
        </div>
      </div>
    {/if}

    <div class="rounded-xl border border-line bg-surface">
      <p class="border-b border-line px-5 py-2.5 text-sm text-muted tabular-nums">
        {#if searchTerm}
          Showing <span class="font-semibold text-ink">{totalItems}</span> of <span class="font-semibold text-ink">{allCount}</span> templates
        {:else}
          <span class="font-semibold text-ink">{totalItems}</span> templates
        {/if}
      </p>

      {#if $currentLoading}
        <p class="flex items-center justify-center gap-2 px-5 py-10 text-sm text-muted" role="status">
          <Spinner />{t('common.loading', 'Loading...')}
        </p>
      {:else if displayTemplates.length === 0}
        {#if allCount === 0}
          <EmptyState
            title={$currentTab === 'my'
              ? t('promptTemplates.noTemplates', 'No templates yet. Create your first template!')
              : t('promptTemplates.noShared', 'No shared templates available')}
          />
        {:else}
          <EmptyState title="No templates match your search">
            <Button onclick={handleClearFilters}>Clear search</Button>
          </EmptyState>
        {/if}
      {:else}
        <ul>
          {#each displayTemplates as template (template.id)}
            <li class="flex items-center gap-3 border-b border-line px-5 py-3 last:rounded-b-xl last:border-b-0 hover:bg-canvas">
              <input
                type="checkbox"
                checked={$selectedTemplateIds.includes(template.id)}
                onchange={handleSelectionChange}
                data-template-id={template.id}
                aria-label="{t('promptTemplates.select', 'Select')}: {template.name}"
                class="rounded border-line text-accent focus:ring-accent"
              />
              <button
                type="button"
                onclick={handleViewClick}
                data-template-id={template.id}
                class="min-w-0 flex-1 cursor-pointer rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span class="block truncate text-sm font-semibold text-ink">{template.name}</span>
                {#if template.description}<span class="block truncate text-sm text-muted">{template.description}</span>{/if}
                <span class="block truncate text-xs text-muted">
                  {#if template.owner_name}By: {template.owner_name} · {/if}Updated: {new Date(template.updated_at * 1000).toLocaleDateString()}
                </span>
              </button>
              {#if template.is_shared}<Badge tone="success" class="hidden sm:inline-flex">Shared</Badge>{/if}
              <Menu class="shrink-0" label={t('promptTemplates.actions', 'Actions')} items={rowActions(template)} onselect={(action) => runAction(template, action)} />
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
  {:else if view === 'create' || view === 'edit' || view === 'view'}
    <PageHeader title={formTitle} crumbs={[{ label: t('promptTemplates.title', 'Prompt Templates'), href: `${base}/prompt-templates` }]}>
      {#snippet actions()}
        {#if view === 'create'}
          <Button onclick={handleImportFromAssistant}>{t('promptTemplates.importFromAssistant', 'Import from Assistant')}</Button>
        {/if}
      {/snippet}
    </PageHeader>

    {#if $templateError}<Alert tone="danger">{$templateError}</Alert>{/if}

    <form class="flex w-full max-w-3xl flex-col gap-5" onsubmit={(e) => { e.preventDefault(); handleSave(); }}>
      <Card title={t('promptTemplates.detailsSection', 'Details')}>
        <div class="flex flex-col gap-4">
          <Field id="name" label={t('promptTemplates.name', 'Name')} required>
            <input type="text" id="name" bind:value={formData.name} required disabled={view === 'view'} class={inputClass} />
          </Field>

          <Field id="description" label="Description">
            <textarea
              id="description"
              bind:value={formData.description}
              rows="3"
              disabled={view === 'view'}
              class={inputClass}
              placeholder="Brief description of this template's purpose"
            ></textarea>
          </Field>

          {#if !editingTemplate || editingTemplate.is_owner}
            <label for="is_shared" class="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                id="is_shared"
                bind:checked={formData.is_shared}
                disabled={view === 'view'}
                class="rounded border-line text-accent focus:ring-accent"
              />
              {t('promptTemplates.shareWithOrg', 'Share with organization')}
            </label>
          {/if}
        </div>
      </Card>

      <Card title={t('promptTemplates.promptsSection', 'Prompts')}>
        <div class="flex flex-col gap-4">
          <Field id="system_prompt" label={t('promptTemplates.systemPrompt', 'System Prompt')}>
            <textarea
              id="system_prompt"
              bind:value={formData.system_prompt}
              rows="10"
              disabled={view === 'view'}
              class="{inputClass} font-mono"
              placeholder="Define the assistant's role and personality..."
            ></textarea>
          </Field>

          <Field id="prompt_template" label={t('promptTemplates.promptTemplate', 'Prompt Template')} help={'Use {context} and {user_input} as placeholders'}>
            <textarea
              id="prompt_template"
              bind:value={formData.prompt_template}
              rows="10"
              disabled={view === 'view'}
              class="{inputClass} font-mono"
              placeholder="e.g. Use the context to answer the question: user_input"
            ></textarea>
          </Field>
        </div>
      </Card>

      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {#if view === 'view'}
          <Button onclick={handleCancel}>Back</Button>
          {#if editingTemplate && editingTemplate.is_owner}
            <Button variant="primary" onclick={() => { view = 'edit'; }}>Edit</Button>
          {/if}
        {:else}
          <Button onclick={handleCancel}>Cancel</Button>
          <Button variant="primary" type="submit">Save</Button>
        {/if}
      </div>
    </form>
  {/if}
</div>

<!-- Delete Confirmation Modal -->
<ConfirmationModal
  bind:isOpen={showDeleteModal}
  bind:isLoading={isDeleting}
  title={t('promptTemplates.confirmDelete', 'Delete Template?')}
  message={t('promptTemplates.deleteWarning', 'This action cannot be undone. The template will be permanently deleted.')}
  confirmText={t('common.delete', 'Delete')}
  cancelText={t('common.cancel', 'Cancel')}
  variant="danger"
  onconfirm={handleDeleteConfirm}
  oncancel={handleCancelDeleteModal}
/>

<!-- Import from Assistant Modal -->
<Dialog
  open={showImportModal}
  title={t('promptTemplates.selectAssistant', 'Select Assistant to Import')}
  onclose={() => (showImportModal = false)}
  size="lg"
  id="import-from-assistant"
>
  {#if userAssistants.length === 0}
    <EmptyState title="No assistants found" />
  {:else}
    <ul class="-mx-2 flex flex-col">
      {#each userAssistants as assistant (assistant.id)}
        <li>
          <button
            type="button"
            onclick={() => handleSelectAssistant(assistant)}
            class="block w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span class="block truncate text-sm font-semibold text-ink">{assistant.name}</span>
            {#if assistant.description}<span class="block truncate text-sm text-muted">{assistant.description}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#snippet footer()}
    <Button onclick={() => (showImportModal = false)}>{t('common.cancel', 'Cancel')}</Button>
  {/snippet}
</Dialog>
