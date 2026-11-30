<!-- src/lib/components/assistants/AssistantPromptFields.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Button, Icon, inputClass } from '$lib/ui';
	import { tick } from 'svelte';
	import { openTemplateSelectModal } from '$lib/stores/templateStore';
	import TemplateSelectModal from '$lib/components/modals/TemplateSelectModal.svelte';
	import { highlightPlaceholders } from '../logic/assistantFormUtils.svelte.js';

	let {
		systemPrompt = $bindable(''),
		promptTemplate = $bindable(''),
		ragPlaceholders = [],
		selectedPromptProcessor = '',
		templateFixed = false,
		formState,
		/** @type {(event: Event) => void} */
		oninput,
		onTemplateApplied,
		/** Which field to render: the form shows the system prompt in its first card and the template under Advanced. @type {'both' | 'system' | 'template'} */
		part = 'both'
	} = $props();

	/** @type {HTMLTextAreaElement | null} */
	let textareaRef = $state(null);

	function handleLoadTemplate() {
		openTemplateSelectModal((/** @type {any} */ template) => {
			systemPrompt = template.system_prompt || '';
			promptTemplate = template.prompt_template || '';
			onTemplateApplied?.();
		});
	}

	/** @param {string} placeholder */
	function insertPlaceholder(placeholder) {
		if (textareaRef) {
			const start = textareaRef.selectionStart;
			const end = textareaRef.selectionEnd;
			const text = promptTemplate;
			promptTemplate = text.substring(0, start) + placeholder + text.substring(end);
			textareaRef.focus();
			tick().then(() => {
				if (textareaRef) {
					textareaRef.selectionStart = textareaRef.selectionEnd =
						start + placeholder.length;
				}
			});
		}
	}
</script>

{#if part !== 'template'}
	<div class="flex flex-col gap-1.5">
		<div class="flex items-end justify-between gap-3">
			<label for="system-prompt" class="text-sm font-semibold text-ink">
				{$_('assistants.form.systemPrompt.label', { default: 'System Prompt' })}
			</label>
			{#if formState === 'create'}
				<Button size="sm" onclick={handleLoadTemplate}>
					<Icon name="file" size={14} />{$_('promptTemplates.loadTemplate', { default: 'Load Template' })}
				</Button>
			{/if}
		</div>
		<textarea
			id="system-prompt"
			name="system_prompt"
			bind:value={systemPrompt}
			oninput={oninput}
			rows="10"
			class={inputClass}
			placeholder={$_('assistants.form.systemPrompt.placeholder', { default: "Define the assistant's role and personality..." })}
		></textarea>
	</div>
{/if}

{#if part !== 'system'}
	<div class="flex flex-col gap-1.5">
		<label for="prompt_template" class="text-sm font-semibold text-ink">
			{$_('assistants.form.promptTemplate.label', { default: 'Prompt Template' })}
		</label>
		{#if templateFixed}
			<p class="text-xs text-muted" data-testid="rubric-template-fixed">
				{$_('assistants.form.promptTemplate.rubricFixed', {
					default:
						'Fixed for a rubric assistant: LAMB adds the rubric at the end of the system prompt. Write the assignment and every other instruction in the system prompt.'
				})}
			</p>
		{/if}
		<div class="flex flex-wrap items-center gap-1.5" class:hidden={templateFixed}>
			<span class="text-xs text-muted">{$_('insert_placeholder') || 'Insert placeholder:'}:</span>
			{#each ragPlaceholders as placeholder (placeholder)}
				<button
					type="button"
					class="cursor-pointer rounded-md bg-sunken px-2 py-0.5 font-mono text-xs text-ink hover:bg-line focus-visible:outline-2 focus-visible:outline-accent"
					onclick={() => insertPlaceholder(placeholder)}
				>
					{placeholder}
				</button>
			{/each}
		</div>
		<textarea
			bind:this={textareaRef}
			bind:value={promptTemplate}
			oninput={oninput}
			id="prompt_template"
			rows={templateFixed ? 1 : 6}
			readonly={templateFixed}
			class="{inputClass} font-mono {templateFixed ? 'bg-sunken text-muted' : ''}"
			placeholder={$_('assistants.form.promptTemplate.placeholder', { default: 'e.g. Use the {context} to answer the question: {user_input}' })}
		></textarea>
		{#if promptTemplate}
			<div class="rounded-lg bg-canvas px-3 py-2">
				<div class="mb-1 text-xs text-muted">{$_('preview') || 'Preview with highlighted placeholders:'}</div>
				<div class="prompt-preview font-mono text-xs whitespace-pre-wrap text-ink" data-testid="prompt-preview">
					{@html highlightPlaceholders(promptTemplate, ragPlaceholders)}
				</div>
			</div>
		{/if}
		{#if selectedPromptProcessor === 'template_validator_processor'}
			<p class="text-xs text-muted">
				{$_('assistants.form.promptTemplate.help', { default: 'This processor requires a valid prompt template.' })}
			</p>
		{/if}
	</div>
{/if}

{#if part !== 'template'}
	<TemplateSelectModal />
{/if}

<style>
	/* highlightPlaceholders() marks placeholders with a span: paint it with the tokens. */
	.prompt-preview :global(span) {
		background: var(--color-accent-soft);
		color: var(--color-accent);
		border-radius: 0.25rem;
		padding: 0 0.25rem;
		font-weight: 600;
	}
</style>
