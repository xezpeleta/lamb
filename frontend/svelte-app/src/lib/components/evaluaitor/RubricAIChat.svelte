<script>
  import { createEventDispatcher } from 'svelte';
  import { _, locale } from '$lib/i18n';
  import { Button, Icon, Spinner, inputClass } from '$lib/ui';

  // Props
  let { rubricId, aiGenerating } = $props();

  // Events
  const dispatch = createEventDispatcher();

  // Local state
  let messages = $state([]);
  let currentPrompt = $state('');
  let isMinimized = $state(false);

  // Add a message to the chat
  function addMessage(role, content) {
    messages.push({
      id: Date.now(),
      role,
      content,
      timestamp: new Date()
    });
  }

  // Handle sending a prompt
  async function handleSendPrompt() {
    if (!currentPrompt.trim()) return;

    const prompt = currentPrompt.trim();
    currentPrompt = '';

    // Add user message
    addMessage('user', prompt);

    try {
      if (rubricId) {
        // Modify existing rubric
        dispatch('modify', { prompt });
      } else {
        // Generate new rubric
        dispatch('generate', { prompt });
      }
    } catch (error) {
      addMessage('assistant', `Error: ${error.message}`);
    }
  }

  // Handle key press in textarea
  function handleKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSendPrompt();
    }
  }

  // Clear chat
  function clearChat() {
    messages = [];
  }

  // Toggle minimize
  function toggleMinimize() {
    isMinimized = !isMinimized;
  }

  // Example prompts - use i18n keys with English defaults
  let examplePrompts = $derived($locale ? [
    $_('rubrics.aiChat.example1', { default: 'Create a rubric for evaluating 5-paragraph essays in 8th grade English' }),
    $_('rubrics.aiChat.example2', { default: 'Make this rubric suitable for 6th graders by simplifying the language' }),
    $_('rubrics.aiChat.example3', { default: 'Add a creativity criterion to this rubric' }),
    $_('rubrics.aiChat.example4', { default: 'Convert this to a 4-point scale instead of 5-point' }),
    $_('rubrics.aiChat.example5', { default: 'Make the descriptions more specific and observable' })
  ] : [
    'Create a rubric for evaluating 5-paragraph essays in 8th grade English',
    'Make this rubric suitable for 6th graders by simplifying the language',
    'Add a creativity criterion to this rubric',
    'Convert this to a 4-point scale instead of 5-point',
    'Make the descriptions more specific and observable'
  ]);

  // Use example prompt
  function useExamplePrompt(prompt) {
    currentPrompt = prompt;
  }

  /** @param {string} key @param {string} fallback */
  const t = (key, fallback) => ($locale ? $_(key, { default: fallback }) : fallback);
</script>

<section class="flex min-w-0 flex-col rounded-xl border border-line bg-surface">
  <div class="flex items-center justify-between gap-3 px-4 py-3">
    <h2 class="flex items-center gap-2 text-sm font-bold text-ink">
      <span class="inline-flex h-6 w-6 items-center justify-center rounded-md bg-ai-soft text-ai"><Icon name="spark" size={14} /></span>
      {t('rubrics.aiChat.title', 'AI Assistant')}
    </h2>
    <Button
      variant="ghost"
      size="sm"
      iconOnly
      onclick={toggleMinimize}
      aria-expanded={!isMinimized}
      aria-label={isMinimized ? t('rubrics.aiChat.maximize', 'Maximize AI chat') : t('rubrics.aiChat.minimize', 'Minimize AI chat')}
    >
      <Icon name={isMinimized ? 'chevronDown' : 'chevronUp'} size={16} />
    </Button>
  </div>

  {#if !isMinimized}
    <div class="flex max-h-96 flex-col gap-3 overflow-y-auto border-t border-line px-4 py-3">
      {#if messages.length === 0}
        <p class="text-sm text-muted">{t('rubrics.aiChat.welcomeMessage', 'Ask me to help you create or modify this rubric. Here are some examples:')}</p>
        <ul class="flex flex-col gap-1.5">
          {#each examplePrompts as prompt}
            <li>
              <button
                type="button"
                onclick={() => useExamplePrompt(prompt)}
                class="block w-full cursor-pointer rounded-lg border border-line px-3 py-2 text-left text-xs text-ink hover:border-ai hover:bg-ai-soft focus-visible:outline-2 focus-visible:outline-accent"
              >
                "{prompt}"
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        {#each messages as message}
          <div class="flex {message.role === 'user' ? 'justify-end' : 'justify-start'}">
            <div class="max-w-[85%] rounded-lg px-3 py-2 {message.role === 'user' ? 'bg-sunken text-ink' : 'bg-ai-soft text-ink'}">
              <p class="text-sm whitespace-pre-wrap">{message.content}</p>
              <p class="mt-1 text-xs text-muted tabular-nums">{message.timestamp.toLocaleTimeString()}</p>
            </div>
          </div>
        {/each}
      {/if}

      {#if aiGenerating}
        <p class="flex items-center gap-2 self-start rounded-lg bg-ai-soft px-3 py-2 text-sm text-ai" role="status">
          <Spinner size={14} />{t('rubrics.aiChat.thinking', 'Thinking...')}
        </p>
      {/if}
    </div>

    <div class="flex flex-col gap-2 border-t border-line px-4 py-3">
      <div class="flex items-end gap-2">
        <textarea
          bind:value={currentPrompt}
          onkeydown={handleKeydown}
          placeholder={rubricId
            ? t('rubrics.aiChat.modifyPlaceholder', 'Ask me to modify this rubric...')
            : t('rubrics.aiChat.createPlaceholder', 'Describe the rubric you want to create...')}
          aria-label={rubricId
            ? t('rubrics.aiChat.modifyPlaceholder', 'Ask me to modify this rubric...')
            : t('rubrics.aiChat.createPlaceholder', 'Describe the rubric you want to create...')}
          rows="2"
          class="{inputClass} min-w-0 flex-1 resize-none"
          disabled={aiGenerating}
        ></textarea>
        <Button variant="ai" iconOnly onclick={handleSendPrompt} disabled={!currentPrompt.trim() || aiGenerating} aria-label={t('rubrics.aiChat.send', 'Send')} title={t('rubrics.aiChat.send', 'Send')}>
          {#if aiGenerating}<Spinner />{:else}<Icon name="send" />{/if}
        </Button>
      </div>
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs text-muted">{t('rubrics.aiChat.helpText', 'Press Enter to send, Shift+Enter for new line')}</p>
        {#if messages.length > 0}
          <Button variant="ghost" size="sm" onclick={clearChat} title={t('rubrics.aiChat.clearChat', 'Clear chat')}>{t('rubrics.aiChat.clear', 'Clear')}</Button>
        {/if}
      </div>
    </div>
  {/if}
</section>
