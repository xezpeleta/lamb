<script>
  import { onMount } from 'svelte';
  import { _, locale } from '$lib/i18n';
  import { Badge, Button, Dialog, EmptyState, Icon, Segmented, Spinner, inputClass } from '$lib/ui';
  import {
    currentTab,
    currentTemplates,
    currentLoading,
    userTemplates,
    sharedTemplates,
    loadUserTemplates,
    loadSharedTemplates,
    templateSelectModalOpen,
    closeTemplateSelectModal,
    selectTemplateFromModal
  } from '$lib/stores/templateStore';
  
  // Props
  let {
    onSelect = (/** @type {any} */ template) => {}
  } = $props();
  
  // Local state
  let searchQuery = $state('');
  /** @type {any | null} */
  let selectedTemplate = $state(null);
  
  // Load templates when modal opens. Dedupe across re-runs of the effect so
  // the same open state doesn't keep firing fetches if other reactive deps
  // change while the modal is open. The store-level sequence guards already
  // protect against in-flight races, but skipping the duplicate work here
  // saves bandwidth. (#353, M3)
  let lastLoadedOpen = false;
  $effect(() => {
    if ($templateSelectModalOpen && !lastLoadedOpen) {
      lastLoadedOpen = true;
      loadUserTemplates();
      loadSharedTemplates();
    } else if (!$templateSelectModalOpen) {
      lastLoadedOpen = false;
    }
  });
  
  // Filtered templates based on search
  let filteredUserTemplates = $derived(
    searchQuery
      ? $userTemplates.filter(t =>
          t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()))
        )
      : $userTemplates
  );
  
  let filteredSharedTemplates = $derived(
    searchQuery
      ? $sharedTemplates.filter(t =>
          t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()))
        )
      : $sharedTemplates
  );
  
  // Handle apply
  function handleApply() {
    if (selectedTemplate) {
      selectTemplateFromModal(selectedTemplate);
      onSelect(selectedTemplate);
      handleClose();
    }
  }
  
  // Handle close
  function handleClose() {
    closeTemplateSelectModal();
    selectedTemplate = null;
    searchQuery = '';
  }
  
  // Tab handlers
  function handleMyTabClick() {
    currentTab.set('my');
  }
  
  function handleSharedTabClick() {
    currentTab.set('shared');
  }
  
  // Template selection handler
  function handleTemplateClick(event) {
    const templateId = parseInt(event.currentTarget.dataset.templateId);
    const template = [...filteredUserTemplates, ...filteredSharedTemplates].find(t => t.id === templateId);
    if (template) {
      selectedTemplate = template;
    }
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);
  let visibleTemplates = $derived($currentTab === 'my' ? filteredUserTemplates : filteredSharedTemplates);
</script>

<Dialog open={$templateSelectModalOpen} title={t('promptTemplates.selectTemplate', 'Select Prompt Template')} onclose={handleClose} size="lg" id="template-select">
  <div class="flex flex-col gap-3">
    <input
      type="text"
      bind:value={searchQuery}
      aria-label={t('promptTemplates.search', 'Search templates...')}
      placeholder={t('promptTemplates.search', 'Search templates...')}
      class={inputClass}
    />
    <Segmented
      class="self-start"
      label={t('promptTemplates.selectTemplate', 'Select Prompt Template')}
      options={[
        { id: 'my', label: `${t('promptTemplates.myTemplates', 'My Templates')} (${filteredUserTemplates.length})` },
        { id: 'shared', label: `${t('promptTemplates.sharedTemplates', 'Shared Templates')} (${filteredSharedTemplates.length})` }
      ]}
      value={$currentTab}
      onchange={(id) => (id === 'my' ? handleMyTabClick() : handleSharedTabClick())}
    />

    {#if $currentLoading}
      <p class="flex items-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{t('common.loading', 'Loading...')}</p>
    {:else if visibleTemplates.length === 0}
      <EmptyState
        title={searchQuery
          ? t('promptTemplates.noResults', 'No templates found')
          : $currentTab === 'my'
            ? t('promptTemplates.noTemplates', 'No templates yet')
            : t('promptTemplates.noShared', 'No shared templates available')}
      />
    {:else}
      <ul class="rounded-lg border border-line">
        {#each visibleTemplates as template (template.id)}
          {@const chosen = selectedTemplate?.id === template.id}
          <li class="border-b border-line last:border-b-0">
            <button
              type="button"
              onclick={handleTemplateClick}
              data-template-id={template.id}
              aria-pressed={chosen}
              class="flex w-full cursor-pointer items-start gap-3 px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent {chosen ? 'bg-accent-soft' : 'hover:bg-canvas'}"
            >
              <span class="min-w-0 flex-1">
                <span class="block text-sm font-semibold text-ink">{template.name}</span>
                {#if template.description}
                  <span class="block text-sm text-muted">{template.description}</span>
                {/if}
                <span class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {#if $currentTab === 'my' && template.is_shared}<Badge>Shared</Badge>{/if}
                  {#if $currentTab === 'shared' && template.owner_name}<span>By: {template.owner_name}</span>{/if}
                  <span class="tabular-nums">Updated: {new Date(template.updated_at * 1000).toLocaleDateString()}</span>
                </span>
              </span>
              {#if chosen}<Icon name="check" class="mt-0.5 text-accent" />{/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  {#snippet footer()}
    <Button onclick={handleClose}>{t('common.cancel', 'Cancel')}</Button>
    <Button variant="primary" onclick={handleApply} disabled={!selectedTemplate}>{t('promptTemplates.applyTemplate', 'Apply Template')}</Button>
  {/snippet}
</Dialog>
