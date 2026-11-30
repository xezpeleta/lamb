<script>
	/** Shown while an administrator acts as a creator (#523). */
	import { onMount } from 'svelte';
	import { locale } from 'svelte-i18n';
	import { get } from 'svelte/store';
	import { user } from '$lib/stores/userStore';
	import { currentTakeover } from '$lib/services/takeoverService';
	import { returnFromTakeover } from '$lib/session/takeover';
	import { takeoverText, fill, when } from '$lib/utils/takeoverText';
	import { Button } from '$lib/ui';

	const text = $derived(takeoverText($locale));
	/** @type {any} */
	let info = $state(null);
	let leaving = $state(false);

	onMount(async () => {
		try {
			info = await currentTakeover(get(user).token || '');
			// Ended in another tab or expired: go back to the administrator's own account.
			if (!info?.active) await returnFromTakeover(false);
		} catch {
			await returnFromTakeover(false);
		}
	});

	async function back() {
		leaving = true;
		await returnFromTakeover(true);
	}
</script>

{#if info?.active}
	<div role="status" class="sticky top-0 z-[60] flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-warn/30 bg-warn-soft px-4 py-1.5 text-sm text-warn">
		<span class="min-w-0 [overflow-wrap:anywhere]">
			<strong class="font-semibold">{fill(text.acting, { name: info.user?.name || '', email: info.user?.email || '' })}</strong>
			· {fill(text.until, { time: when(info.expires_at, $locale, true) })}
		</span>
		<Button size="sm" onclick={back} disabled={leaving}>{text.back}</Button>
	</div>
{/if}
