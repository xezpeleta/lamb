<script>
	import { page } from '$app/stores';
	import OrgAdminPage from '$lib/components/orgadmin/OrgAdminPage.svelte';
	import { normalizeSection } from '$lib/utils/orgSections';

	// /org/<slug>/<section>: the organization being managed and the section shown.
	let slug = $derived($page.params.slug ?? '');
	let section = $derived(normalizeSection($page.params.section));
</script>

<!-- Another organization is another page: nothing loaded for the previous one may stay. -->
{#key slug}
	<OrgAdminPage org={slug} {section} />
{/key}
