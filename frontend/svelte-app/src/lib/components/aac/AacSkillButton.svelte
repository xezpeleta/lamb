<script>
	import { createSession } from '$lib/services/aacService';
	import { showSession, sidebarBusy } from '$lib/stores/aacStore.svelte';
	import { Button, Icon, Spinner } from '$lib/ui';

	// `icon` is still accepted for callers that pass it; the button always shows the LEGATUS mark.
	/** @type {{ skill: string, context?: Record<string, string>, label?: string, icon?: string, assistantId?: number|null, language?: string, onSessionCreated?: (session: {id: string, title: string, firstMessage: string}) => void }} */
	let { skill, context = {}, label = '', icon = '', assistantId = null, language = 'English', onSessionCreated = () => {} } = $props();

	/** @type {boolean} */
	let launching = $state(false);

	/** @type {string} */
	let error = $state('');

	async function launch() {
        if ($sidebarBusy) return;
		launching = true;
		error = '';
		try {
			const session = await createSession({
				assistantId,
				skill,
				context: { ...context, language },
			});
			const title = session.title || `${skill}`;
			showSession(session.id, title, assistantId, skill, true);
			onSessionCreated({
				id: session.id,
				title,
				firstMessage: session.first_message || '',
			});
		} catch (e) {
			error = e.message;
		}
		launching = false;
	}
</script>

<Button variant="ai" class="focus-visible:outline-ai! disabled:cursor-wait" onclick={launch} disabled={launching || $sidebarBusy}>
	{#if launching}
		<Spinner />
		<span>Starting...</span>
	{:else}
		<Icon name="spark" size={16} />
		<span>{label || skill}</span>
	{/if}
</Button>

{#if error}
	<p role="alert" class="mt-1 text-xs text-danger">{error}</p>
{/if}
