<script>
	import { _ } from '$lib/i18n';
	import { Button, Icon, Spinner } from '$lib/ui';
	import { getApiUrl } from '$lib/config';
	/** @type {{definition?: any, isAdvancedMode?: boolean, systemPrompt?: string, processor?: string, onchange?: () => void}} */
	let { definition = $bindable(null), isAdvancedMode = false, systemPrompt = '', processor = '', onchange } = $props();
	/** @type {string | null} */
	let preview = $state(null);
	let error = $state('');
	let loading = $state(false);
	/** @type {any[]} */
	let items = $derived(Array.isArray(definition?.items) ? definition.items : []);
	let active = $derived(items.filter((item) => item.enabled).length);
	let supported = $derived(!definition || (definition.version === 1 && Array.isArray(definition.items)));
	$effect(() => { systemPrompt; processor; definition; preview = null; });
	/** @param {any[]} next */
	function change(next) {
		definition = { version: 1, items: next };
		preview = null;
		error = '';
		onchange?.();
	}
	function add() {
		change([...items, { id: crypto.randomUUID(), type: 'random', enabled: true,
			target: 'system_prompt', run_on: 'conversation_start', options: {} }]);
	}
	/** @param {number} index @param {number} direction */
	function move(index, direction) {
		const next = [...items];
		[next[index], next[index + direction]] = [next[index + direction], next[index]];
		change(next);
	}
	async function sample() {
		loading = true;
		error = '';
		preview = null;
		try {
			const response = await fetch(getApiUrl('/assistant/prompt-filters/preview'), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('userToken')}` },
				body: JSON.stringify({ system_prompt: systemPrompt, metadata: { prompt_processor: processor, prompt_filters: definition } })
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.detail || $_('assistants.form.filters.previewError'));
			preview = result.system_prompt;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally { loading = false; }
	}
</script>

{#if isAdvancedMode}
	<fieldset class="flex flex-col gap-3">
		<legend class="mb-1.5 text-sm font-semibold text-ink">{$_('assistants.form.filters.title')}</legend>
		<p class="text-xs text-muted">
			{$_('assistants.form.filters.description')}
			<code class="ml-1 rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink">{'{{RANDOM:25-70}}'}</code>
		</p>
		{#if !supported}
			<p role="alert" class="rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">{$_('assistants.form.filters.unsupported')}</p>
		{:else}
			{#if items.length}
				<ol class="rounded-lg border border-line">
					{#each items as item, index (item.id)}
						<li class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-3 py-2 last:border-b-0">
							<label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
								<input type="checkbox" class="rounded border-line text-accent focus:ring-accent" checked={item.enabled} onchange={(event) => change(items.map((entry, i) => i === index ? {...entry, enabled: event.currentTarget.checked} : entry))} />
								<span>{index + 1}. {item.type === 'random' ? $_('assistants.form.filters.random') : item.type}</span>
							</label>
							<div class="flex flex-wrap gap-1">
								<Button variant="ghost" size="sm" disabled={index === 0} onclick={() => move(index, -1)} aria-label={`${$_('assistants.form.filters.up')} ${index + 1}`}>{$_('assistants.form.filters.up')}</Button>
								<Button variant="ghost" size="sm" disabled={index === items.length - 1} onclick={() => move(index, 1)} aria-label={`${$_('assistants.form.filters.down')} ${index + 1}`}>{$_('assistants.form.filters.down')}</Button>
								<Button variant="ghost" size="sm" onclick={() => change(items.filter((_, i) => i !== index))} aria-label={`${$_('assistants.form.filters.remove')} ${index + 1}`}>{$_('assistants.form.filters.remove')}</Button>
							</div>
						</li>
					{/each}
				</ol>
			{/if}
			<div class="flex flex-wrap gap-2">
				<Button size="sm" disabled={items.length >= 20} onclick={add}><Icon name="plus" size={14} />{$_('assistants.form.filters.add')}</Button>
				<Button size="sm" disabled={loading || !active} onclick={sample}>{#if loading}<Spinner size={13} />{/if}{$_('assistants.form.filters.preview')}</Button>
			</div>
		{/if}
		{#if error}<p role="alert" class="text-sm text-danger">{error}</p>{/if}
		{#if preview !== null}
			<p class="text-xs text-muted">{$_('assistants.form.filters.sampleOnly')}</p>
			<pre class="rounded-lg bg-canvas p-3 font-mono text-xs break-words whitespace-pre-wrap text-ink" aria-label={$_('assistants.form.filters.preview')}>{preview}</pre>
		{/if}
	</fieldset>
{:else if active || !supported}
	<p class="text-sm text-muted">{$_('assistants.form.filters.active', {values: {count: active}})}</p>
{/if}
