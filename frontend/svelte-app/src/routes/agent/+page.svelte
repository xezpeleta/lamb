<script>
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { base } from '$app/paths';
    import { sidebarOpen, sidebarBusy, showSession } from '$lib/stores/aacStore.svelte';
    import { createSession } from '$lib/services/aacService';
    import { Spinner } from '$lib/ui';
    onMount(async () => {
        const id = $page.url.searchParams.get('session');
        if ($page.url.searchParams.get('new') === 'true' && !$sidebarBusy) {
            sidebarOpen.set(true);
            window.dispatchEvent(new CustomEvent('aac-new-conversation'));
        } else if (id) showSession(id);
        else sidebarOpen.set(true);
        goto(`${base}/assistants`, { replaceState: true });
    });
</script>

<p class="flex items-center justify-center gap-2 py-10 text-sm text-muted" role="status"><Spinner />Opening AAC alongside your workspace…</p>
