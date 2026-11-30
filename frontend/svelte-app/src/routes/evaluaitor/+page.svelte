<script>
  import { onMount, onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import { page } from '$app/stores';
  import { user } from '$lib/stores/userStore';
  import { _, locale } from '$lib/i18n';
  import RubricsList from '$lib/components/evaluaitor/RubricsList.svelte';
  import RubricForm from '$lib/components/evaluaitor/RubricForm.svelte';
  import RubricAIGenerationModal from '$lib/components/evaluaitor/RubricAIGenerationModal.svelte';
  import { Button, Icon, PageHeader } from '$lib/ui';

  // State Management
  /** @type {'list' | 'create'} */
  let currentView = $state('list');
  let showAIModal = $state(false);

  // URL Handling
  /** @type {Function|null} */
  let unsubscribePage = null;

  // Redirect to login if not authenticated
  $effect(() => {
    if (!$user.isLoggedIn) {
      window.location.href = '/';
    }
  });

  // Handle rubric creation success
  function handleRubricCreated(event) {
    // Add check for event.detail
    if (event.detail && typeof event.detail.rubricId === 'string') {
      const newRubricId = event.detail.rubricId;
      console.log(`Rubric created with ID: ${newRubricId}, navigating to list.`);
      // Navigate back to the list view
      currentView = 'list';
      goto(`${base}/evaluaitor`, { replaceState: true });
    } else {
      console.error('handleRubricCreated received event without expected detail:', event);
    }
  }

  // Handle AI generation modal
  function openAIModal() {
    showAIModal = true;
  }

  function closeAIModal() {
    showAIModal = false;
  }

  function handleAIRubricCreated(event) {
    showAIModal = false;
    // Navigate back to the list view
    if (event.detail && event.detail.rubricId) {
      const newRubricId = event.detail.rubricId;
      console.log(`AI-generated rubric created: ${newRubricId}, navigating to list.`);
      currentView = 'list';
      goto(`${base}/evaluaitor`, { replaceState: true });
    }
  }

  // Lifecycle
  onMount(() => {
    unsubscribePage = page.subscribe(currentPage => {
      const viewParam = currentPage.url.searchParams.get('view');
      console.log(`[+page.svelte] URL Params: view=${viewParam}`);

      if (viewParam === 'create') {
        if (currentView !== 'create') {
          console.log("URL indicates 'create' view.");
          currentView = 'create';
        }
      } else if (currentView !== 'list') {
        console.log("URL indicates 'list' view.");
        currentView = 'list';
      }
    });
  });

  onDestroy(() => {
    if (unsubscribePage) {
      unsubscribePage();
    }
  });

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);
</script>

<svelte:head>
  <title>Evaluaitor - Educational Rubrics</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
  {#if currentView === 'list'}
    <PageHeader
      title={t('evaluaitor.title', 'Evaluaitor')}
      description={t('evaluaitor.description', 'Rubrics to assess student work, yours and the ones shared as templates.')}
    >
      {#snippet actions()}
        <Button variant="ai" onclick={openAIModal}><Icon name="spark" />{t('rubrics.ai.generateButton', 'Generate with AI')}</Button>
        <Button
          variant="primary"
          onclick={() => {
            currentView = 'create';
            goto(`${base}/evaluaitor?view=create`, { replaceState: true });
          }}
        >
          <Icon name="plus" />{t('evaluaitor.createRubricTab', 'Create Rubric')}
        </Button>
      {/snippet}
    </PageHeader>

    <RubricsList
      on:duplicate={(event) => console.log('Duplicate rubric:', event.detail)}
      on:delete={(event) => console.log('Delete rubric:', event.detail)}
      on:export={(event) => console.log('Export rubric:', event.detail)}
      on:toggleVisibility={(event) => console.log('Toggle visibility:', event.detail)}
    />
  {:else if currentView === 'create'}
    <PageHeader
      title={t('rubrics.form.createTitle', 'Create New Rubric')}
      description={t('rubrics.form.description', 'Define your assessment criteria and performance levels')}
      crumbs={[{ label: t('evaluaitor.title', 'Evaluaitor'), href: `${base}/evaluaitor` }]}
    >
      {#snippet actions()}
        <Button variant="ai" onclick={openAIModal}><Icon name="spark" />{t('rubrics.ai.generateButton', 'Generate with AI')}</Button>
      {/snippet}
    </PageHeader>

    <RubricForm on:formSuccess={handleRubricCreated} on:openAIModal={openAIModal} />
  {/if}
</div>

<!-- AI Generation Modal -->
<RubricAIGenerationModal
  show={showAIModal}
  onclose={closeAIModal}
  onrubricCreated={handleAIRubricCreated}
/>
