<script>
	import { openTabs, activeTabId, setActiveTab, closeTab } from '$lib/stores/aacStore.svelte';
	import { get } from 'svelte/store';
	import { Icon } from '$lib/ui';

	/** @type {{ onTabChange?: (id: string|null) => void, onBackToMain?: () => void }} */
	let { onTabChange = () => {}, onBackToMain = () => {} } = $props();

	function handleTabClick(id) {
		setActiveTab(id);
		onTabChange(id);
	}

	function handleClose(e, id) {
		e.stopPropagation();
		closeTab(id);
		onTabChange(get(activeTabId));
	}

	function handleBack() {
		onBackToMain();
	}
</script>

{#if $openTabs.length > 0}
	<div class="flex items-center gap-4 overflow-x-auto border-b border-line bg-surface px-3">
		<!-- Main view tab -->
		<button
			type="button"
			onclick={handleBack}
			aria-current={!$activeTabId ? 'page' : undefined}
			class="-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ai {!$activeTabId ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}"
		>
			<Icon name="assistant" size={16} />Assistant
		</button>

		<!-- Session tabs -->
		{#each $openTabs as tab}
			<span class="-mb-px inline-flex items-center gap-0.5 border-b-2 {$activeTabId === tab.id ? 'border-ai text-ai' : 'border-transparent text-muted hover:text-ink'}">
				<button
					type="button"
					onclick={() => handleTabClick(tab.id)}
					aria-current={$activeTabId === tab.id ? 'page' : undefined}
					class="inline-flex cursor-pointer items-center gap-1.5 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ai"
				>
					<Icon name="spark" size={16} />
					<span class="max-w-[150px] truncate">{tab.title || 'Session'}</span>
				</button>
				<button
					type="button"
					onclick={(e) => handleClose(e, tab.id)}
					class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-ai"
					title="Close session"
					aria-label="Close session"
				>
					<Icon name="close" size={12} />
				</button>
			</span>
		{/each}
	</div>
{/if}
