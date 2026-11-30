<!-- src/lib/components/assistants/AssistantDescriptionField.svelte -->
<script>
	import { _ } from '$lib/i18n';
	import { Button, Icon, Spinner, inputClass } from '$lib/ui';
	import { apiFetch } from '$lib/services/apiClient';

	const GENERATE_DESCRIPTION_TIMEOUT_MS = 15000;

	let {
		value = $bindable(''),
		/** @type {{ name: string, system_prompt: string, prompt_template: string, connector: string, llm: string, rag_processor: string }} */
		generationContext = {},
		/** @type {(event: Event) => void} */
		oninput
	} = $props();

	let generatingDescription = $state(false);
	let descriptionError = $state('');

	async function handleGenerateDescription() {
		descriptionError = '';
		if (!generationContext.name?.trim()) {
			descriptionError = $_('assistants.form.description.nameRequired', {
				default: 'Please provide an assistant name first'
			});
			return;
		}
		generatingDescription = true;
		try {
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), GENERATE_DESCRIPTION_TIMEOUT_MS);

			const response = await apiFetch('/assistant/generate_assistant_description', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: generationContext.name,
					instructions: generationContext.system_prompt || '',
					prompt_template: generationContext.prompt_template || '',
					connector: generationContext.connector || '',
					llm: generationContext.llm || '',
					rag_processor: generationContext.rag_processor || ''
				}),
				signal: controller.signal
			});

			clearTimeout(timeoutId);
			if (!response.ok) {
				const errorText = await response.text();
				throw new Error(`API error: ${response.status} - ${errorText || 'Unknown error'}`);
			}
			const data = await response.json();
			if (data.description) {
				let processedDescription = data.description.trim().replace(/^["']|["']$/g, '');
				if (processedDescription.length > 500) {
					processedDescription = processedDescription.substring(0, 497) + '...';
				}
				value = processedDescription;
			} else {
				throw new Error(data.error || 'Failed to generate description');
			}
		} catch (err) {
			if (err instanceof Error && err.name === 'AbortError') {
				descriptionError = $_('assistants.form.description.timeout', {
					default: 'Request timed out. Please try again.'
				});
			} else {
				descriptionError =
					err instanceof Error
						? err.message
						: $_('assistants.form.description.error', {
								default: 'Failed to generate description'
							});
			}
		} finally {
			generatingDescription = false;
		}
	}
</script>

<div class="flex flex-col gap-1.5">
	<div class="flex items-end justify-between gap-3">
		<label for="assistant-description" class="text-sm font-semibold text-ink">
			{$_('assistants.form.description.label', { default: 'Description' })}
		</label>
		<Button variant="ai" size="sm" onclick={handleGenerateDescription} disabled={generatingDescription}>
			{#if generatingDescription}<Spinner size={13} />{:else}<Icon name="spark" size={14} />{/if}
			{generatingDescription
				? $_('assistants.form.description.generating', { default: 'Generating...' })
				: $_('assistants.form.description.generateButton', { default: 'Generate' })}
		</Button>
	</div>
	<textarea
		id="assistant-description"
		name="description"
		bind:value
		oninput={oninput}
		rows="3"
		maxlength="500"
		class={inputClass}
		placeholder={$_('assistants.form.description.placeholder', { default: 'A brief summary of the assistant' })}
	></textarea>
	{#if descriptionError}
		<p role="alert" class="text-xs text-danger">{descriptionError}</p>
	{:else}
		<p class="text-xs text-muted">
			{$_('assistants.form.description.help', { default: 'Click Generate after filling in name and prompts.' })}
		</p>
	{/if}
</div>
