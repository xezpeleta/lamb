<script>
  import { _, locale } from '$lib/i18n';
  import { aiGenerateRubric, createRubric } from '$lib/services/rubricService';
  import RubricPreview from './RubricPreview.svelte';
  import { Alert, Button, Dialog, Field, Icon, Spinner, inputClass } from '$lib/ui';

  // Props
  let { 
    show = false,
    onclose = () => {},
    onrubricCreated = () => {}
  } = $props();

  // State
  let currentStep = $state('input'); // 'input', 'preview', 'error'
  let userPrompt = $state('');
  let isGenerating = $state(false);
  let error = $state('');
  
  // AI response data
  let generatedRubric = $state(null);
  let markdown = $state('');
  let explanation = $state('');
  let promptUsed = $state('');
  let rawResponse = $state('');
  let allowManualEdit = $state(false);

  // Advanced mode
  let showAdvanced = $state(false);
  let editablePrompt = $state('');
  let useCustomPrompt = $state(false);

  // Get current language from locale
  let currentLanguage = $derived($locale || 'en');

  // Handle generate
  async function handleGenerate() {
    if (!userPrompt.trim()) {
      error = $locale ? $_('rubrics.ai.promptRequired', { default: 'Please enter a prompt' }) : 'Please enter a prompt';
      return;
    }

    isGenerating = true;
    error = '';

    try {
      const result = await aiGenerateRubric(userPrompt, currentLanguage);
      
      if (result.success) {
        // Success - show preview
        generatedRubric = result.rubric;
        markdown = result.markdown || '';
        explanation = result.explanation || '';
        promptUsed = result.prompt_used || '';
        currentStep = 'preview';
      } else {
        // Failure - show error with manual edit option
        error = result.error || 'Unknown error';
        rawResponse = result.raw_response || '';
        allowManualEdit = result.allow_manual_edit || false;
        
        if (allowManualEdit) {
          // Try to extract some JSON for manual editing
          generatedRubric = result.rubric || {};
          markdown = result.markdown || '';
          currentStep = 'preview'; // Show preview with error state
        } else {
          currentStep = 'error';
        }
      }
    } catch (err) {
      error = err.message || ($locale ? $_('rubrics.ai.generationError', { default: 'Failed to generate rubric' }) : 'Failed to generate rubric');
      currentStep = 'error';
    } finally {
      isGenerating = false;
    }
  }

  // Handle regenerate
  function handleRegenerate() {
    currentStep = 'input';
    generatedRubric = null;
    markdown = '';
    explanation = '';
    error = '';
  }

  // Handle accept and save
  async function handleAccept(event) {
    const rubricToSave = event.detail.rubric;
    
    isGenerating = true;
    error = '';

    try {
      // Save rubric to database
      const result = await createRubric(rubricToSave);
      
      if (result.success || result.rubric) {
        // Success! Close modal and notify parent
        handleClose();
        onrubricCreated({
          detail: {
            rubricId: result.rubric?.rubricId || result.rubricId
          }
        });
      } else {
        throw new Error(result.error || 'Failed to save rubric');
      }
    } catch (err) {
      error = err.message || ($locale ? $_('rubrics.ai.saveError', { default: 'Failed to save rubric' }) : 'Failed to save rubric');
      currentStep = 'error';
    } finally {
      isGenerating = false;
    }
  }

  // Handle cancel
  function handleCancel() {
    handleClose();
  }

  // Reset and close
  function handleClose() {
    currentStep = 'input';
    userPrompt = '';
    generatedRubric = null;
    markdown = '';
    explanation = '';
    error = '';
    rawResponse = '';
    isGenerating = false;
    showAdvanced = false;
    onclose();
  }

  // Handle JSON update from preview
  function handleJsonUpdated(event) {
    generatedRubric = event.detail.rubric;
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);

  let dialogTitle = $derived(
    currentStep === 'preview'
      ? t('rubrics.ai.previewTitle', 'AI Generated Rubric Preview')
      : currentStep === 'error'
        ? t('rubrics.ai.errorTitle', 'Generation Failed')
        : t('rubrics.ai.generateTitle', 'Generate Rubric with AI')
  );
</script>

{#snippet stepFooter()}
    {#if currentStep === 'input'}
      <Button onclick={handleClose} disabled={isGenerating}>{t('common.cancel', 'Cancel')}</Button>
      <Button variant="ai" onclick={handleGenerate} disabled={isGenerating || !userPrompt.trim()}>
        {#if isGenerating}
          <Spinner />{t('rubrics.ai.generating', 'Generating...')}
        {:else}
          <Icon name="spark" />{t('rubrics.ai.generateButton', 'Generate with AI')}
        {/if}
      </Button>
    {:else if currentStep === 'error'}
      <Button onclick={handleClose}>{t('common.cancel', 'Cancel')}</Button>
      <Button variant="ai" onclick={handleRegenerate}>{t('rubrics.ai.tryAgain', 'Try Again')}</Button>
    {/if}
{/snippet}

<Dialog open={show} title={dialogTitle} onclose={handleClose} busy={isGenerating} size={currentStep === 'preview' ? 'xl' : 'lg'} id="rubric-ai-generation"
  footer={currentStep === 'preview' ? undefined : stepFooter}
>
  {#if currentStep === 'input'}
    <div class="flex flex-col gap-4">
      <p class="flex items-start gap-2 rounded-lg bg-ai-soft px-4 py-3 text-sm text-ink">
        <Icon name="spark" size={16} class="mt-0.5 text-ai" />
        {t('rubrics.ai.generateDescription', 'Describe the rubric you want to create, and AI will generate it for you.')}
      </p>

      <Field
        id="ai-prompt"
        label={t('rubrics.ai.promptLabel', 'Describe your rubric')}
        help="{t('rubrics.ai.languageNote', 'Language')}: {currentLanguage.toUpperCase()}"
      >
        <textarea
          id="ai-prompt"
          bind:value={userPrompt}
          rows="6"
          class={inputClass}
          placeholder={t('rubrics.ai.promptPlaceholder', 'e.g., Create a rubric for evaluating 5-paragraph argumentative essays for 9th grade English students')}
          disabled={isGenerating}
        ></textarea>
      </Field>

      <details class="text-sm" bind:open={showAdvanced}>
        <summary class="cursor-pointer font-semibold text-muted hover:text-ink">{t('rubrics.ai.advancedOptions', 'Advanced Options')}</summary>
        <div class="mt-2 flex flex-col gap-1 rounded-lg border border-line bg-canvas px-4 py-3">
          <p class="text-sm text-ink">{t('rubrics.ai.advancedHelp', 'Advanced users can view and edit the complete prompt template that will be sent to the LLM.')}</p>
          <p class="text-xs text-muted">{t('rubrics.ai.advancedWarning', 'Note: Editing the prompt may affect generation quality. Only modify if you understand the rubric JSON structure.')}</p>
        </div>
      </details>

      {#if error}<Alert tone="danger">{error}</Alert>{/if}
    </div>
  {:else if currentStep === 'preview'}
    <RubricPreview
      rubricData={generatedRubric}
      {markdown}
      {explanation}
      {promptUsed}
      {rawResponse}
      {allowManualEdit}
      onaccept={handleAccept}
      onregenerate={handleRegenerate}
      oncancel={handleCancel}
      onjsonUpdated={handleJsonUpdated}
    />
  {:else if currentStep === 'error'}
    <div class="flex flex-col gap-4">
      <Alert tone="danger">{error}</Alert>
      {#if rawResponse}
        <details class="text-sm">
          <summary class="cursor-pointer font-semibold text-ink">{t('rubrics.ai.showRawResponse', 'Show Raw AI Response')}</summary>
          <pre class="mt-2 overflow-x-auto rounded-lg border border-line bg-sunken p-3 font-mono text-xs text-ink">{rawResponse}</pre>
        </details>
      {/if}
    </div>
  {/if}

</Dialog>
