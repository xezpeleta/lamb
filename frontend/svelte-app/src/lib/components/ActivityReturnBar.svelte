<script>
	/** Shown under the top bar to a teacher who came from an LMS activity: the way back to it (#562). */
	import { onMount } from 'svelte';
	import { _ } from '$lib/i18n';
	import { readActivity, activityReturnUrl } from '$lib/session/activityReturn';
	import { Button, Icon } from '$lib/ui';

	/** @type {import('$lib/session/activityReturn').ActivityReturn | null} */
	let activity = $state(null);
	let leaving = $state(false);

	onMount(() => {
		activity = readActivity();
		if (!activity) return;
		// The page may stay open past the expiry: the bar goes away then.
		const wait = Math.min(Math.max(0, activity.exp * 1000 - Date.now()) + 1000, 2 ** 31 - 1);
		const timer = setTimeout(() => { activity = readActivity(); }, wait);
		return () => clearTimeout(timer);
	});

	function back() {
		const current = readActivity();
		if (!current) {
			activity = null;
			return;
		}
		leaving = true;
		// Same window, as the activity opened LAMB Creator in it.
		window.location.assign(activityReturnUrl(current.token));
	}
</script>

{#if activity}
	<div role="status" class="flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-line bg-sunken px-4 py-1.5 text-sm text-ink">
		<span class="min-w-0 text-center [overflow-wrap:anywhere]">
			{activity.title
				? $_('ltiSession.cameFromCourse', { values: { course: activity.title }, default: 'You came from the activity in {course}' })
				: $_('ltiSession.cameFromActivity', { default: 'You came from an activity in your LMS' })}
		</span>
		<Button size="sm" onclick={back} disabled={leaving}>
			<Icon name="arrowLeft" size={14} />{$_('ltiSession.backToActivity', { default: 'Back to the activity' })}
		</Button>
	</div>
{/if}
