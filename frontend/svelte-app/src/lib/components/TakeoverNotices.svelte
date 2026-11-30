<script>
	/** Tells a creator that an administrator acted on their account (#523). */
	import { onMount } from 'svelte';
	import { locale } from 'svelte-i18n';
	import { takeoverNotices, dismissTakeoverNotices } from '$lib/services/takeoverService';
	import { takeoverText, fill, when } from '$lib/utils/takeoverText';
	import { Button } from '$lib/ui';

	const text = $derived(takeoverText($locale));
	/** @type {any[]} */
	let notices = $state([]);

	onMount(async () => {
		try { notices = (await takeoverNotices()).notices || []; } catch { notices = []; }
	});

	async function dismiss() {
		const ended = notices.filter(n => !n.active).map(n => n.id);
		try { await dismissTakeoverNotices(ended); } catch { /* shown again next time */ }
		notices = notices.filter(n => n.active);
	}
</script>

{#if notices.length}
	<div role="status" class="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-warn/30 bg-warn-soft px-4 py-1.5 text-sm text-warn">
		<div class="min-w-0 [overflow-wrap:anywhere]">
			<strong class="font-semibold">{text.noticeTitle}</strong>
			<ul class="inline">
				{#each notices as n (n.id)}
					<li class="inline">{n.active
						? fill(text.noticeActive, { actor: n.actor_name, email: n.actor_email, start: when(n.started_at, $locale) })
						: fill(text.noticeEnded, { actor: n.actor_name, email: n.actor_email, start: when(n.started_at, $locale), end: when(n.ended_at, $locale) })}{' '}</li>
				{/each}
			</ul>
			<span>{text.noticeWhy}</span>
		</div>
		{#if notices.some(n => !n.active)}<Button size="sm" onclick={dismiss}>{text.dismiss}</Button>{/if}
	</div>
{/if}
