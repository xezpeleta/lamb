<script>
  import { _, locale } from '$lib/i18n';
  import { renderMarkdownWithMath } from '$lib/utils/renderMarkdown.js';
  import { Alert, Button, Field, Icon, Segmented, inputClass } from '$lib/ui';

  // Props
  let { 
    rubricData = null,
    markdown = '',
    explanation = '',
    promptUsed = '',
    rawResponse = '',
    allowManualEdit = false,
    onaccept = () => {},
    onregenerate = () => {},
    oncancel = () => {},
    onjsonUpdated = () => {}
  } = $props();

  // State
  let activeTab = $state('markdown'); // 'markdown', 'raw', 'json'
  let editableJson = $state('');
  let jsonError = $state('');
  let showPromptDebug = $state(false);

  // Initialize editable JSON when rubricData changes
  $effect(() => {
    if (rubricData) {
      editableJson = JSON.stringify(rubricData, null, 2);
      jsonError = '';
    }
  });

  // Handle JSON editing
  function validateAndUpdateJson() {
    try {
      const parsed = JSON.parse(editableJson);
      jsonError = '';
      onjsonUpdated({ detail: { rubric: parsed } });
    } catch (e) {
      jsonError = `Invalid JSON: ${e.message}`;
    }
  }

  // Handle accept action
  function handleAccept() {
    if (activeTab === 'json') {
      // Validate JSON before accepting
      try {
        const parsed = JSON.parse(editableJson);
        onaccept({ detail: { rubric: parsed } });
      } catch (e) {
        jsonError = `Cannot accept: Invalid JSON - ${e.message}`;
        return;
      }
    } else {
      onaccept({ detail: { rubric: rubricData } });
    }
  }

  // Handle regenerate
  function handleRegenerate() {
    onregenerate();
  }

  // Handle cancel
  function handleCancel() {
    oncancel();
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);
</script>

<div class="flex flex-col gap-4">
  {#if explanation}
    <p class="rounded-lg bg-ai-soft px-4 py-3 text-sm text-ink">
      <strong class="font-semibold text-ai">{t('rubrics.ai.explanation', 'AI Explanation:')}</strong> {explanation}
    </p>
  {/if}

  <Segmented
    class="self-start"
    label={t('rubrics.ai.previewTitle', 'AI Generated Rubric Preview')}
    options={[
      { id: 'markdown', label: t('rubrics.ai.markdownTab', 'Markdown Preview') },
      { id: 'raw', label: t('rubrics.ai.rawMarkdownTab', 'Raw Markdown') },
      { id: 'json', label: t('rubrics.ai.jsonTab', 'JSON (Editable)') }
    ]}
    bind:value={activeTab}
  />

  {#if activeTab === 'markdown'}
    <div class="prose prose-sm max-w-none overflow-x-auto rounded-lg border border-line bg-canvas p-4">
      {@html renderMarkdownWithMath(markdown)}
    </div>
  {:else if activeTab === 'raw'}
    <pre class="overflow-x-auto rounded-lg border border-line bg-sunken p-4 font-mono text-xs text-ink">{markdown}</pre>
  {:else if activeTab === 'json'}
    <Field id="json-editor" label={t('rubrics.ai.editJsonLabel', 'Edit JSON (changes will be used when you accept)')}>
      <textarea id="json-editor" bind:value={editableJson} class="{inputClass} h-96 font-mono text-xs" spellcheck="false"></textarea>
    </Field>
    <div class="flex flex-wrap items-center justify-between gap-2">
      {#if jsonError}
        <p class="text-sm text-danger" role="alert">{jsonError}</p>
      {:else}
        <p class="flex items-center gap-1.5 text-sm text-success"><Icon name="check" size={15} />{t('rubrics.ai.jsonValid', 'JSON is valid')}</p>
      {/if}
      <Button size="sm" onclick={validateAndUpdateJson}>{t('rubrics.ai.validateJson', 'Validate JSON')}</Button>
    </div>
  {/if}

  <!-- Manual edit (when the AI response could not be parsed) -->
  {#if allowManualEdit && rawResponse}
    <Alert tone="warn" title={t('rubrics.ai.manualEditRequired', 'Manual Edit Required')}>
      {t('rubrics.ai.manualEditHelp', 'The AI response could not be automatically parsed. Please review and edit the JSON in the JSON tab.')}
    </Alert>
    <details class="text-sm">
      <summary class="cursor-pointer font-semibold text-ink">{t('rubrics.ai.showRawResponse', 'Show Raw AI Response')}</summary>
      <pre class="mt-2 overflow-x-auto rounded-lg border border-line bg-sunken p-3 font-mono text-xs text-ink">{rawResponse}</pre>
    </details>
  {/if}

  {#if promptUsed}
    <details class="text-sm" bind:open={showPromptDebug}>
      <summary class="cursor-pointer font-semibold text-muted hover:text-ink">{t('rubrics.ai.showPrompt', 'Show Prompt Sent to LLM (Advanced)')}</summary>
      <pre class="mt-2 rounded-lg border border-line bg-sunken p-3 font-mono text-xs whitespace-pre-wrap text-ink">{promptUsed}</pre>
    </details>
  {/if}

  <div class="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
    <Button onclick={handleCancel}>{t('common.cancel', 'Cancel')}</Button>
    <Button variant="ai" onclick={handleRegenerate}><Icon name="refresh" size={16} />{t('rubrics.ai.regenerate', 'Regenerate')}</Button>
    <Button variant="primary" onclick={handleAccept} disabled={!rubricData || (activeTab === 'json' && !!jsonError)}>
      <Icon name="check" size={16} />{t('rubrics.ai.acceptAndSave', 'Accept and Save Rubric')}
    </Button>
  </div>
</div>
