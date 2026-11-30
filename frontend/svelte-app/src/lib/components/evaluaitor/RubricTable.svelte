<script>
  import { rubricStore } from '$lib/stores/rubricStore.svelte.js';
  import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
  import { Alert, Button, EmptyState, Icon, tableClass } from '$lib/ui';

  // Props
  let { isEditMode = false } = $props();

  // Local state for inline editing
  let editingCell = $state(null); // {criterionId, levelId, field}
  let editValue = $state('');
  let ignoreNextBlur = $state(false); // Flag to prevent immediate blur on focus
  
  // Delete confirmation modal state
  let showDeleteCriterionModal = $state(false);
  /** @type {string|null} */
  let criterionToDelete = $state(null);
  
  let showDeleteLevelModal = $state(false);
  /** @type {string|null} */
  let levelToDelete = $state(null);

  // Start editing a cell
  function startEditing(criterionId, levelId, field, currentValue) {
    editingCell = { criterionId, levelId, field };
    editValue = currentValue || '';
    ignoreNextBlur = true; // Set flag to ignore the first blur event
  }

  // Start editing a level cell, creating the level if it doesn't exist
  function startEditingLevel(criterion, levelTemplate, level) {
    if (!isEditMode) return;

    // If level doesn't exist, create it first
    if (!level) {
      const newLevel = {
        score: levelTemplate.score,
        label: levelTemplate.label,
        description: ''
      };
      
      rubricStore.addLevelToCriterion(criterion.id, newLevel);
      
      // After adding, find the newly created level in the updated criterion
      // We need to wait a tick for the store to update
      setTimeout(() => {
        const updatedCriterion = rubricStore.rubric.criteria.find(c => c.id === criterion.id);
        if (updatedCriterion) {
          const newlyAddedLevel = updatedCriterion.levels.find(l => l.score === levelTemplate.score);
          if (newlyAddedLevel) {
            startEditing(criterion.id, newlyAddedLevel.id, 'description', '');
          }
        }
      }, 0);
    } else {
      // Level exists, start editing directly
      startEditing(criterion.id, level.id, 'description', level.description || '');
    }
  }

  // Focus input helper
  function focusInput(node) {
    // Use setTimeout to ensure the element is fully rendered before focusing
    setTimeout(() => {
      node.focus();
      node.select();
      // Reset the ignore blur flag after a short delay
      setTimeout(() => {
        ignoreNextBlur = false;
      }, 100);
    }, 10);
  }

  // Save cell edit
  function saveCellEdit() {
    if (!editingCell) return;
    
    // Ignore the first blur event after opening the editor
    if (ignoreNextBlur) {
      return;
    }

    const { criterionId, levelId, field } = editingCell;

    // If levelId is present, we're editing a level cell, not a criterion field
    if (levelId) {
      rubricStore.updateCell(criterionId, levelId, field, editValue);
    } else {
      // Editing criterion fields (name, description, weight)
      if (field === 'name' || field === 'description') {
        rubricStore.updateCriterion(criterionId, { [field]: editValue });
      } else if (field === 'weight') {
        const weight = parseFloat(editValue);
        if (!isNaN(weight) && weight >= 0) {
          rubricStore.updateCriterion(criterionId, { weight });
        }
      }
    }

    editingCell = null;
    editValue = '';
    ignoreNextBlur = false;
  }

  // Cancel cell edit
  function cancelEdit() {
    editingCell = null;
    editValue = '';
  }

  // Handle keyboard events for input fields
  function handleKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      saveCellEdit();
    } else if (event.key === 'Escape') {
      cancelEdit();
    }
  }

  // Handle keyboard events for textarea fields
  function handleTextareaKeydown(event) {
    // Allow Enter for new lines, save only on Ctrl+Enter or Escape to cancel
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      saveCellEdit();
    } else if (event.key === 'Escape') {
      cancelEdit();
    }
  }

  // Add new criterion
  function addCriterion() {
    const newCriterion = {
      name: 'New Criterion',
      description: 'Description of the new criterion',
      weight: 10,
      levels: []
    };

    // Copy levels from first criterion if it exists
    if (rubricStore.rubric?.criteria?.length > 0) {
      const firstCriterion = rubricStore.rubric.criteria[0];
      newCriterion.levels = firstCriterion.levels.map(level => ({
        score: level.score,
        label: level.label,
        description: 'Description for this level'
      }));
    } else {
      // Default levels
      newCriterion.levels = [
        { score: 4, label: 'Exemplary', description: 'Exemplary performance' },
        { score: 3, label: 'Proficient', description: 'Proficient performance' },
        { score: 2, label: 'Developing', description: 'Developing performance' },
        { score: 1, label: 'Beginning', description: 'Beginning performance' }
      ];
    }

    rubricStore.addCriterion(newCriterion);
  }

  // Open remove criterion modal
  function removeCriterion(criterionId) {
    criterionToDelete = criterionId;
    showDeleteCriterionModal = true;
  }
  
  // Confirm remove criterion
  function confirmRemoveCriterion() {
    if (criterionToDelete) {
      rubricStore.removeCriterion(criterionToDelete);
    }
    showDeleteCriterionModal = false;
    criterionToDelete = null;
  }
  
  // Cancel remove criterion
  function cancelRemoveCriterion() {
    showDeleteCriterionModal = false;
    criterionToDelete = null;
  }

  // Add new performance level
  function addLevel() {
    const newLevel = {
      score: 5,
      label: 'Advanced',
      description: 'Advanced performance level'
    };

    rubricStore.addLevel(newLevel);
  }

  // Open remove level modal
  function removeLevel(levelId) {
    levelToDelete = levelId;
    showDeleteLevelModal = true;
  }
  
  // Confirm remove level
  function confirmRemoveLevel() {
    if (levelToDelete) {
      rubricStore.removeLevel(levelToDelete);
    }
    showDeleteLevelModal = false;
    levelToDelete = null;
  }
  
  // Cancel remove level
  function cancelRemoveLevel() {
    showDeleteLevelModal = false;
    levelToDelete = null;
  }

  // Get common level structure based on first criterion
  function getCommonLevels() {
    if (!rubricStore.rubric?.criteria?.length) return [];
    
    // Use the first criterion as the template for level structure
    const firstCriterion = rubricStore.rubric.criteria[0];
    return firstCriterion.levels || [];
  }

  // Get level for a specific criterion by score matching (more reliable than ID)
  function getCriterionLevel(criterion, targetScore) {
    return criterion.levels?.find(level => level.score === targetScore) || null;
  }

  // Calculate total weight percentage
  function getTotalWeight() {
    if (!rubricStore.rubric?.criteria?.length) return 0;
    
    return rubricStore.rubric.criteria.reduce((sum, criterion) => {
      const weight = parseFloat(criterion.weight) || 0;
      return sum + weight;
    }, 0);
  }

  // Derived state for total weight
  let totalWeight = $derived(getTotalWeight());

  // A cell the teacher can click to edit: quiet until hovered
  const editable = 'block w-full cursor-pointer rounded-md border border-transparent p-1 text-left whitespace-pre-line hover:border-line hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent';
  const cellInput = 'block w-full rounded-md border border-accent bg-surface px-2 py-1 text-sm text-ink focus:border-accent focus:ring-1 focus:ring-accent';
</script>

<section class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h2 class="text-sm font-bold text-ink">Rubric Criteria</h2>
    {#if isEditMode}
      <div class="flex flex-wrap gap-2">
        <Button size="sm" onclick={addCriterion}><Icon name="plus" size={14} />Add Criterion</Button>
        <Button size="sm" onclick={addLevel}><Icon name="plus" size={14} />Add Level</Button>
      </div>
    {/if}
  </div>

  {#if rubricStore.rubric?.criteria?.length}
    <div class={tableClass.wrap}>
      <table class={tableClass.table}>
        <thead>
          <tr>
            <th scope="col" class="{tableClass.th} min-w-56">Criterion</th>
            <th scope="col" class={tableClass.th}>Weight</th>
            {#each getCommonLevels() as levelTemplate}
              <th scope="col" class="{tableClass.th} min-w-52">
                <span class="flex items-center justify-between gap-2">
                  <span>{levelTemplate.label || 'Level'} <span class="tabular-nums">({levelTemplate.score || '?'})</span></span>
                  {#if isEditMode && getCommonLevels().length > 2}
                    <button
                      type="button"
                      onclick={() => removeLevel(levelTemplate.id)}
                      class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-danger focus-visible:outline-2 focus-visible:outline-accent"
                      title="Remove this level"
                      aria-label="Remove this level: {levelTemplate.label || 'Level'}"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  {/if}
                </span>
              </th>
            {/each}
            {#if isEditMode}
              <th scope="col" class={tableClass.th}><span class="sr-only">Actions</span></th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each rubricStore.rubric?.criteria || [] as criterion, criterionIndex}
            <tr class={tableClass.tr}>
              <!-- Criterion name and description -->
              <td class="px-4 py-3 align-top text-ink">
                <div class="flex flex-col gap-1">
                  {#if editingCell?.criterionId === criterion.id && editingCell?.field === 'name' && !editingCell?.levelId}
                    <input
                      type="text"
                      bind:value={editValue}
                      onkeydown={handleKeydown}
                      onblur={saveCellEdit}
                      class={cellInput}
                      use:focusInput
                      placeholder="Enter criterion name (Enter to save, Esc to cancel)"
                    />
                  {:else if isEditMode}
                    <button type="button" onclick={() => startEditing(criterion.id, null, 'name', criterion.name)} class="{editable} font-semibold text-ink">
                      {criterion.name || 'Unnamed Criterion'}
                    </button>
                  {:else}
                    <p class="font-semibold text-ink">{criterion.name || 'Unnamed Criterion'}</p>
                  {/if}

                  {#if editingCell?.criterionId === criterion.id && editingCell?.field === 'description' && !editingCell?.levelId}
                    <textarea
                      bind:value={editValue}
                      onkeydown={handleTextareaKeydown}
                      onblur={saveCellEdit}
                      rows="2"
                      class={cellInput}
                      use:focusInput
                      placeholder="Enter criterion description (Ctrl+Enter to save, Esc to cancel)"
                    ></textarea>
                  {:else if isEditMode}
                    <button type="button" onclick={() => startEditing(criterion.id, null, 'description', criterion.description)} class="{editable} text-muted">
                      {criterion.description || 'No description'}
                    </button>
                  {:else}
                    <p class="whitespace-pre-line text-muted">{criterion.description || 'No description'}</p>
                  {/if}
                </div>
              </td>

              <!-- Weight -->
              <td class="px-4 py-3 align-top whitespace-nowrap text-ink tabular-nums">
                {#if editingCell?.criterionId === criterion.id && editingCell?.field === 'weight' && !editingCell?.levelId}
                  <input
                    type="number"
                    min="0"
                    max="100"
                    bind:value={editValue}
                    onkeydown={handleKeydown}
                    onblur={saveCellEdit}
                    class="{cellInput} w-20"
                    use:focusInput
                    placeholder="%"
                  />
                {:else if isEditMode}
                  <button type="button" onclick={() => startEditing(criterion.id, null, 'weight', criterion.weight?.toString())} class="{editable} font-semibold">
                    {criterion.weight || 0}%
                  </button>
                {:else}
                  <span class="font-semibold">{criterion.weight || 0}%</span>
                {/if}
              </td>

              <!-- Performance levels -->
              {#each getCommonLevels() as levelTemplate}
                {@const level = getCriterionLevel(criterion, levelTemplate.score)}
                <td class="px-4 py-3 align-top text-ink">
                  {#if editingCell?.criterionId === criterion.id && editingCell?.levelId === level?.id && editingCell?.field === 'description'}
                    <textarea
                      bind:value={editValue}
                      onkeydown={handleTextareaKeydown}
                      onblur={saveCellEdit}
                      rows="4"
                      class={cellInput}
                      use:focusInput
                      placeholder="Enter level description (Ctrl+Enter to save, Esc to cancel)"
                    ></textarea>
                  {:else if isEditMode}
                    <button type="button" onclick={() => startEditingLevel(criterion, levelTemplate, level)} class="{editable} min-h-14 {level?.description ? '' : 'text-muted'}">
                      {level?.description || 'No description'}
                    </button>
                  {:else}
                    <p class="whitespace-pre-line {level?.description ? '' : 'text-muted'}">{level?.description || 'No description'}</p>
                  {/if}
                </td>
              {/each}

              {#if isEditMode}
                <td class="px-4 py-3 text-right align-top">
                  {#if rubricStore.rubric?.criteria?.length > 1}
                    <Button variant="ghost" size="sm" iconOnly onclick={() => removeCriterion(criterion.id)} title="Remove criterion" aria-label="Remove criterion: {criterion.name || criterionIndex + 1}">
                      <Icon name="trash" size={15} />
                    </Button>
                  {/if}
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr class="border-t border-line bg-canvas">
            <th scope="row" class="px-4 py-2.5 text-left text-sm font-semibold text-ink">Total</th>
            <td class="px-4 py-2.5 text-sm font-semibold whitespace-nowrap tabular-nums {totalWeight === 100 ? 'text-accent' : totalWeight > 100 ? 'text-danger' : 'text-warn'}">
              <span class="inline-flex items-center gap-1.5">
                {totalWeight.toFixed(1)}%
                <Icon name={totalWeight === 100 ? 'check' : 'warning'} size={15} />
              </span>
            </td>
            <td class="px-4 py-2.5 text-xs {totalWeight > 100 ? 'text-danger' : 'text-warn'}" colspan={getCommonLevels().length + (isEditMode ? 1 : 0)}>
              {#if totalWeight !== 100}{totalWeight > 100 ? 'Exceeds 100%' : 'Should equal 100%'}{/if}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  {:else}
    <div class="rounded-xl border border-line bg-surface">
      <EmptyState title="No criteria yet" description="Get started by adding your first criterion.">
        <Button onclick={addCriterion}><Icon name="plus" />Add Criterion</Button>
      </EmptyState>
    </div>
  {/if}

  {#if rubricStore.error}<Alert tone="danger">{rubricStore.error}</Alert>{/if}
</section>

<!-- Remove Criterion Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteCriterionModal}
    title="Remove Criterion"
    message="Are you sure you want to remove this criterion? This will delete all associated performance level descriptions."
    confirmText="Remove"
    variant="danger"
    onconfirm={confirmRemoveCriterion}
    oncancel={cancelRemoveCriterion}
/>

<!-- Remove Level Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteLevelModal}
    title="Remove Performance Level"
    message="Are you sure you want to remove this performance level from all criteria? This action cannot be undone."
    confirmText="Remove"
    variant="danger"
    onconfirm={confirmRemoveLevel}
    oncancel={cancelRemoveLevel}
/>
