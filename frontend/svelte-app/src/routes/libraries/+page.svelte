<!--
  @component Libraries page
  Top-level route for library management. Switches between list and detail
  views based on URL query params (?view=detail&id=...).
-->
<script>
    import LibrariesList from '$lib/components/libraries/LibrariesList.svelte';
    import LibraryDetail from '$lib/components/libraries/LibraryDetail.svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { onMount } from 'svelte';

    let view = $state('list');
    let libraryId = $state('');

    onMount(() => { updateStateFromUrl(); });

    function updateStateFromUrl() {
        const params = $page.url.searchParams;
        const v = params.get('view');
        const id = params.get('id');
        view = (v === 'detail' && id) ? 'detail' : 'list';
        libraryId = view === 'detail' ? id || '' : '';
    }

    $effect(() => {
        if ($page.url) updateStateFromUrl();
    });

    function handleView(event) {
        goto(`${base}/libraries?view=detail&id=${event.detail.id}`, {
            replaceState: false,
            keepFocus: true,
        });
    }
</script>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
    {#if view === 'detail' && libraryId}
        <LibraryDetail {libraryId} />
    {:else}
        <LibrariesList on:view={handleView} />
    {/if}
</div>
