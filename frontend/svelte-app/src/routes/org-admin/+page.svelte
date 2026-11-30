<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import { page } from '$app/stores';
	import { user } from '$lib/stores/userStore';
	import { apiFetch } from '$lib/services/apiClient';
	import { orgUrl, sectionFromLegacyParams } from '$lib/utils/orgSections';
	import { Alert, Spinner } from '$lib/ui';

	// The old address of organization administration (/org-admin?org=&view=&section=). Links that
	// still use it land here and are sent to /org/<slug>/<section>.
	let failed = $state('');

	onMount(async () => {
		const params = $page.url.searchParams;
		const section = sectionFromLegacyParams(params);
		let slug = params.get('org') || $user.data?.organization?.slug || '';
		if (!slug) {
			// A session stored before the profile carried the slug: ask which organization this is.
			try {
				const response = await apiFetch('/admin/org-admin/dashboard');
				if (response.ok) slug = (await response.json())?.organization?.slug || '';
			} catch (_) {
				slug = '';
			}
		}
		if (slug) goto(orgUrl(base, slug, section), { replaceState: true });
		else failed = 'Your organization could not be found. Sign in again, or ask an administrator.';
	});
</script>

{#if failed}
	<Alert tone="danger">{failed}</Alert>
{:else}
	<p class="flex items-center justify-center gap-2 py-10 text-sm text-muted" role="status"><Spinner />…</p>
{/if}
