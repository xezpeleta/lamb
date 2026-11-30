<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { page } from '$app/stores';
  import { rubricStore } from '$lib/stores/rubricStore.svelte.js';
  import {
    fetchRubric,
    createRubric,
    updateRubric,
    aiGenerateRubric,
    aiModifyRubric
  } from '$lib/services/rubricService';
  import RubricTable from './RubricTable.svelte';
  import RubricMetadataForm from './RubricMetadataForm.svelte';
  import RubricAIChat from './RubricAIChat.svelte';
  import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
  import { Alert, Badge, Button, Dialog, Field, Icon, Menu, PageHeader, Spinner, inputClass } from '$lib/ui';

  // Props
  let { rubricId } = $props();

  // Local state
  let loading = $state(true);
  let saving = $state(false);
  let error = $state(null);
  // True when the rubric itself could not be loaded (as opposed to a save/validation error)
  let loadFailed = $state(false);
  let showAIChat = $state(false);
  let aiGenerating = $state(false);
  let successMessage = $state(null);
  let showSaveAsModal = $state(false);
  let saveAsTitle = $state('');

  // Check if this is a new rubric (generated from template)
  let isNewRubric = $state(false);

  // Check if we're in edit mode - default to false (view mode)
  let isEditMode = $state(false);
  
  // Discard changes confirmation modal
  let showDiscardModal = $state(false);

  // Check URL params for edit mode
  $effect(() => {
    const urlParams = new URLSearchParams($page.url.search);
    if (urlParams.has('edit')) {
      isEditMode = urlParams.get('edit') === 'true';
    }
  });

  // Enter edit mode
  function enterEditMode() {
    isEditMode = true;
  }

  // Open discard changes modal
  function cancelEdit() {
    showDiscardModal = true;
  }
  
  // Confirm discard changes
  function confirmDiscard() {
    loadRubric(); // Reload from backend to discard changes
    isEditMode = false;
    showDiscardModal = false;
  }
  
  // Cancel discard
  function cancelDiscard() {
    showDiscardModal = false;
  }

  // Load rubric data
  async function loadRubric() {
    if (!rubricId) {
      error = 'No rubric ID provided';
      loadFailed = true;
      loading = false;
      return;
    }

    try {
      loading = true;
      const rubricData = await fetchRubric(rubricId);
      rubricStore.loadRubric(rubricData.rubric_data);
      loadFailed = false;
    } catch (err) {
      loadFailed = true;
      error = err.message || 'Failed to load rubric';
      console.error('Error loading rubric:', err);
    } finally {
      loading = false;
    }
  }

  // Save rubric
  async function saveRubric() {
    const rubricData = rubricStore.getRubricData();
    if (!rubricData) {
      error = 'No rubric data to save';
      return;
    }

    // Validate rubric
    const validation = rubricStore.validate();
    if (!validation.isValid) {
      error = `Validation errors: ${validation.errors.join(', ')}`;
      return;
    }

    try {
      saving = true;
      error = null;
      successMessage = null;

      // Prepare full rubric data for API
      const fullRubricData = {
        ...rubricData,
        rubricId: rubricId,
        metadata: {
          ...rubricData.metadata,
          modifiedAt: new Date().toISOString()
        }
      };

      await updateRubric(rubricId, fullRubricData);

      // Show success message
      successMessage = 'Rubric updated';
      
      // Exit edit mode
      isEditMode = false;
      
      // Reload rubric to ensure we have the latest data
      await loadRubric();
      
      // Clear success message after 3 seconds
      setTimeout(() => {
        successMessage = null;
      }, 3000);
    } catch (err) {
      error = err.message || 'Failed to save rubric';
      console.error('Error saving rubric:', err);
    } finally {
      saving = false;
    }
  }

  // Save as new version
  async function saveAsNewVersion() {
    const rubricData = rubricStore.getRubricData();
    if (!rubricData) {
      error = 'No rubric data to save';
      return;
    }

    // Validate rubric
    const validation = rubricStore.validate();
    if (!validation.isValid) {
      error = `Validation errors: ${validation.errors.join(', ')}`;
      return;
    }

    // Show modal to ask for new title
    saveAsTitle = `${rubricData.title} (Copy)`;
    showSaveAsModal = true;
  }

  // Confirm save as with the new title
  async function confirmSaveAs() {
    if (!saveAsTitle.trim()) {
      error = 'Please enter a title for the new rubric';
      return;
    }

    const rubricData = rubricStore.getRubricData();
    
    try {
      saving = true;
      error = null;
      successMessage = null;

      // Create new rubric with the specified title
      const versionedData = {
        ...rubricData,
        title: saveAsTitle,
        metadata: {
          ...rubricData.metadata,
          createdAt: new Date().toISOString(),
          modifiedAt: new Date().toISOString()
        }
      };

      const response = await createRubric(versionedData);

      console.log('Create rubric response:', response);

      // Extract rubric ID from response
      // Backend returns: { success: true, rubric: { rubric_id: "...", ... } }
      const newRubricId = response.rubric?.rubric_id || response.rubricId || response.id;

      console.log('New rubric ID:', newRubricId);
      console.log('Current rubric ID (should be different):', rubricId);

      if (!newRubricId) {
        console.error('Failed to extract rubric ID from response:', response);
        throw new Error('Failed to get new rubric ID from response');
      }

      // Close modal
      showSaveAsModal = false;
      saveAsTitle = '';

      // Show success message
      successMessage = 'Rubric saved as new version';

      // Wait a moment for success message to be visible, then navigate to new rubric in VIEW mode
      // Use window.location.href to force a full page reload and ensure we're in view mode
      setTimeout(() => {
        console.log('Navigating to new rubric:', `/evaluaitor/${newRubricId}`);
        window.location.href = `/evaluaitor/${newRubricId}`;
      }, 1500);

    } catch (err) {
      error = err.message || 'Failed to create new version';
      console.error('Error creating new version:', err);
    } finally {
      saving = false;
    }
  }

  // Cancel save as
  function cancelSaveAs() {
    showSaveAsModal = false;
    saveAsTitle = '';
    error = null;
  }

  // Handle AI generation
  async function handleAIGenerate(prompt) {
    try {
      aiGenerating = true;
      error = null;

      const response = await aiGenerateRubric(prompt);

      // Load the generated rubric into the store
      rubricStore.loadRubric(response.rubric_data);

      // Mark as new rubric (not saved yet)
      isNewRubric = true;

      showAIChat = false;

      console.log('AI generation completed:', response.explanation);
    } catch (err) {
      error = err.message || 'Failed to generate rubric with AI';
      console.error('Error generating rubric:', err);
    } finally {
      aiGenerating = false;
    }
  }

  // Handle AI modification
  async function handleAIModify(prompt) {
    const currentRubricData = rubricStore.getRubricData();
    if (!currentRubricData) {
      error = 'No rubric to modify';
      return;
    }

    try {
      aiGenerating = true;
      error = null;

      const response = await aiModifyRubric(rubricId, prompt);

      // Show changes preview (you could add a modal here)
      const changes = rubricStore.getChanges(response.rubric_data);

      // For now, just apply the changes directly
      rubricStore.replaceRubric(response.rubric_data);

      console.log('AI modification completed:', response.explanation);
      console.log('Changes:', changes);
    } catch (err) {
      error = err.message || 'Failed to modify rubric with AI';
      console.error('Error modifying rubric:', err);
    } finally {
      aiGenerating = false;
    }
  }

  // Handle undo/redo
  function handleUndo() {
    rubricStore.undo();
  }

  function handleRedo() {
    rubricStore.redo();
  }

  // Handle back navigation
  function handleBack() {
    goto('/evaluaitor');
  }

  // Initialize
  onMount(() => {
    loadRubric();
  });

  // Reactive effects
  $effect(() => {
    // Update document title when rubric title changes
    if (rubricStore.rubric?.title) {
      document.title = `${rubricStore.rubric.title} - Evaluaitor`;
    }
  });

  /** @param {string} action */
  function runMenuAction(action) {
    if (action === 'save-as') saveAsNewVersion();
  }
</script>

{#if !loading && !error && rubricStore.rubric}
<span hidden data-aac-resource="rubric" data-aac-id={rubricId} data-aac-tab="view"></span>
{/if}

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
  <PageHeader
    title={rubricStore.rubric?.title || 'Loading...'}
    description={rubricStore.rubric?.description || ''}
    crumbs={[{ label: 'Evaluaitor', href: `${base}/evaluaitor` }]}
  >
    {#snippet meta()}
      {#if isEditMode || isNewRubric}
        <Badge tone="success" dot>Editing Rubric</Badge>
      {:else}
        <Badge>View Only</Badge>
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if isEditMode || isNewRubric}
        <Button variant="ghost" iconOnly onclick={handleUndo} disabled={!rubricStore.canUndo} title="Undo" aria-label="Undo">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h10a6 6 0 016 6v2M4 10l5 5M4 10l5-5" /></svg>
        </Button>
        <Button variant="ghost" iconOnly onclick={handleRedo} disabled={!rubricStore.canRedo} title="Redo" aria-label="Redo">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10H10a6 6 0 00-6 6v2M20 10l-5 5M20 10l-5-5" /></svg>
        </Button>
        {#if !isNewRubric}
          <Button onclick={cancelEdit} disabled={saving || loading}>Cancel</Button>
        {/if}
        <Button variant="primary" onclick={saveRubric} disabled={saving || loading}>
          {#if saving}
            <Spinner />{isNewRubric ? 'Saving...' : 'Updating...'}
          {:else}
            <Icon name="check" />{isNewRubric ? 'Save' : 'Update Rubric'}
          {/if}
        </Button>
        {#if !isNewRubric}
          <Menu
            label="More actions"
            items={[{ id: 'save-as', label: 'Save as New Version', disabled: saving || loading }]}
            onselect={runMenuAction}
          />
        {/if}
      {:else}
        <Button variant="primary" onclick={enterEditMode}><Icon name="edit" />Edit</Button>
      {/if}
    {/snippet}
  </PageHeader>

  {#if successMessage}
    <Alert tone="success">
      {successMessage}
      {#snippet actions()}
        <Button variant="ghost" size="sm" iconOnly onclick={() => (successMessage = null)} aria-label="Dismiss success message">
          <Icon name="close" size={14} />
        </Button>
      {/snippet}
    </Alert>
  {/if}

  {#if error}
    <Alert tone="danger" title="Error">
      {error}
      {#snippet actions()}
        {#if loadFailed}
          <Button size="sm" onclick={() => goto('/evaluaitor')}>Back to Rubrics</Button>
        {:else}
          <Button variant="ghost" size="sm" iconOnly onclick={() => (error = null)} aria-label="Dismiss error message">
            <Icon name="close" size={14} />
          </Button>
        {/if}
      {/snippet}
    </Alert>
  {/if}

  {#if loading}
    <p class="flex items-center justify-center gap-2 py-10 text-sm text-muted" role="status"><Spinner />Loading rubric...</p>
  {:else if !loadFailed}
    <div class="grid grid-cols-1 items-start gap-6 {showAIChat ? 'xl:grid-cols-[minmax(0,1fr)_20rem]' : ''}">
      <div class="flex min-w-0 flex-col gap-6">
        <RubricMetadataForm {isEditMode} />
        <RubricTable {isEditMode} />
      </div>

      {#if showAIChat}
        <RubricAIChat
          {rubricId}
          {aiGenerating}
          onGenerate={handleAIGenerate}
          onModify={handleAIModify}
        />
      {/if}
    </div>
  {/if}
</div>

<Dialog open={showSaveAsModal} title="Save as New Rubric" onclose={cancelSaveAs} busy={saving} id="save-as-rubric">
  <Field id="rubric-title" label="Rubric Title" help="A new rubric will be created with this title.">
    <input
      id="rubric-title"
      type="text"
      bind:value={saveAsTitle}
      class={inputClass}
      placeholder="Enter new rubric title"
      onkeydown={(e) => {
        if (e.key === 'Enter') {
          confirmSaveAs();
        } else if (e.key === 'Escape') {
          cancelSaveAs();
        }
      }}
    />
  </Field>
  {#snippet footer()}
    <Button onclick={cancelSaveAs} disabled={saving}>Cancel</Button>
    <Button variant="primary" onclick={confirmSaveAs} disabled={saving || !saveAsTitle.trim()}>
      {#if saving}<Spinner />Creating...{:else}Create Rubric{/if}
    </Button>
  {/snippet}
</Dialog>

<!-- Discard Changes Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDiscardModal}
    title="Discard Changes"
    message="Are you sure you want to discard all changes and exit edit mode? Any unsaved changes will be lost."
    confirmText="Discard"
    variant="warning"
    onconfirm={confirmDiscard}
    oncancel={cancelDiscard}
/>
