<!--
  @component LibraryDetail
  Shows library metadata, item list, file upload, and import actions.
  Receives libraryId as a prop from the page.
-->
<script>
    import { onMount, onDestroy } from 'svelte';
    import {
        getLibrary, getItems, uploadFile, deleteItem,
        getItemStatus, exportLibrary, toggleSharing,
    } from '$lib/services/libraryService';
    import { _ } from '$lib/i18n';
    import { user } from '$lib/stores/userStore';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import ImportModal from '$lib/components/modals/ImportModal.svelte';
    import { base } from '$app/paths';
    import { Alert, Badge, Button, Card, EmptyState, Field, Icon, Menu, PageHeader, Spinner, inputClass, tableClass } from '$lib/ui';

    let { libraryId = '' } = $props();

    // Library data
    /** @type {any} */
    let library = $state(null);
    let items = $state([]);
    let totalItems = $state(0);
    let loading = $state(true);
    let error = $state('');
    let successMessage = $state('');

    // Upload state
    /** @type {File|null} */
    let selectedFile = $state(null);
    let fileTitle = $state('');
    let uploading = $state(false);

    // Polling
    let pendingItemIds = $state(new Set());
    let pollInterval = $state(null);
    let pollFailures = 0;

    // Delete item modal
    let showDeleteItemModal = $state(false);
    let isDeletingItem = $state(false);
    let deleteItemTarget = $state({ id: '', title: '' });

    // Import modal ref
    let importModal;

    let isOwner = $derived(library?.is_owner ?? false);

    // --- Resilience plumbing (#352, M4-M7) ---
    // - isMounted prevents setState writes after the user navigates away
    // - currentLoadId tags every loadData() invocation so a stale fetch that
    //   resolves AFTER a newer one cannot overwrite current state
    // - successTimer is tracked so we can clear it on unmount
    let isMounted = true;
    let currentLoadId = 0;
    /** @type {ReturnType<typeof setTimeout>|null} */
    let successTimer = null;

    onMount(() => {
        return () => {
            // Legacy return-from-onMount cleanup; full cleanup is in onDestroy.
            if (pollInterval) clearInterval(pollInterval);
        };
    });

    onDestroy(() => {
        isMounted = false;
        if (pollInterval) clearInterval(pollInterval);
        if (successTimer) clearTimeout(successTimer);
    });

    $effect(() => {
        // Re-load data whenever libraryId changes (including the initial value)
        if (libraryId) {
            loadData();
        }
    });

    async function loadData() {
        // Tag this run; if a newer call starts before we finish, our writes
        // are dropped on resolution to prevent stale data from clobbering
        // the current view (#352, M4).
        const myLoadId = ++currentLoadId;

        if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
        loading = true;
        error = '';
        try {
            const [lib, itemsData] = await Promise.all([
                getLibrary(libraryId),
                getItems(libraryId, { limit: 100 }),
            ]);
            if (!isMounted || myLoadId !== currentLoadId) return;
            library = lib;
            items = itemsData.items || [];
            totalItems = itemsData.total || items.length;
            startPollingIfNeeded();
        } catch (/** @type {unknown} */ err) {
            if (!isMounted || myLoadId !== currentLoadId) return;
            // Session-expired errors are already redirecting elsewhere.
            if (err instanceof Error && err.message.startsWith('Session expired')) return;
            console.error('Error loading library:', err);
            // Prefer the server's reason, e.g. 'Unable to connect to Library Manager' on a 503 (#350).
            const detail = /** @type {any} */ (err)?.response?.data?.detail;
            error = typeof detail === 'string' ? detail : err instanceof Error ? err.message : 'Failed to load library';
        } finally {
            if (isMounted && myLoadId === currentLoadId) loading = false;
        }
    }

    function startPollingIfNeeded() {
        if (pollInterval) clearInterval(pollInterval);
        pollFailures = 0;
        const pending = items.filter(i => i.status === 'processing' || i.status === 'pending');
        if (pending.length === 0) return;
        pendingItemIds = new Set(pending.map(i => i.id));
        pollInterval = setInterval(pollPendingItems, 3000);
    }

    async function pollPendingItems() {
        if (!isMounted) return;
        if (pendingItemIds.size === 0) {
            clearInterval(pollInterval);
            pollInterval = null;
            return;
        }
        let sawError = false;
        for (const itemId of [...pendingItemIds]) {
            try {
                const status = await getItemStatus(libraryId, itemId);
                if (!isMounted) return;
                if (status.status === 'ready' || status.status === 'failed') {
                    pendingItemIds.delete(itemId);
                    pendingItemIds = new Set(pendingItemIds);
                    const idx = items.findIndex(i => i.id === itemId);
                    if (idx !== -1) {
                        items[idx] = { ...items[idx], status: status.status };
                        items = [...items];
                    }
                }
            } catch (e) {
                // Session-expired aborts the whole poll loop — stop polling so
                // we don't keep hammering after the redirect kicks in.
                if (e instanceof Error && e.message.startsWith('Session expired')) {
                    clearInterval(pollInterval);
                    pollInterval = null;
                    return;
                }
                sawError = true;
            }
        }
        if (sawError) {
            // After 5 consecutive cycles where every probe errored, stop and
            // surface a banner. Previously errors were silently swallowed and
            // items appeared "processing" forever (#352, M5).
            pollFailures += 1;
            if (pollFailures >= 5) {
                clearInterval(pollInterval);
                pollInterval = null;
                error = 'Lost connection while checking item status. Reload to retry.';
                return;
            }
        } else {
            pollFailures = 0;
        }
        if (pendingItemIds.size === 0 && pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
    }

    function showSuccess(msg) {
        successMessage = msg;
        // Clear any previous pending timer so rapid successes don't accumulate
        // and so unmount doesn't fire setState on a destroyed component (#352, M6).
        if (successTimer) clearTimeout(successTimer);
        successTimer = setTimeout(() => {
            if (isMounted) successMessage = '';
            successTimer = null;
        }, 4000);
    }

    const SIMPLE_IMPORT_EXTENSIONS = new Set(['txt', 'md', 'html', 'htm']);

    function pluginForFile(file) {
        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        return SIMPLE_IMPORT_EXTENSIONS.has(ext) ? 'simple_import' : 'markitdown_import';
    }

    function handleFileSelect(event) {
        const files = event.target?.files;
        selectedFile = files?.[0] || null;
        if (selectedFile && !fileTitle) {
            fileTitle = selectedFile.name;
        }
    }

    async function handleUpload() {
        if (!selectedFile) return;
        const MAX_FILE_SIZE = 500 * 1024 * 1024;
        if (selectedFile.size > MAX_FILE_SIZE) {
            error = $_('libraries.fileTooLarge', { default: 'File exceeds 500 MB limit.' });
            return;
        }
        uploading = true;
        error = '';
        try {
            const result = await uploadFile(libraryId, selectedFile, {
                title: fileTitle.trim() || selectedFile.name,
                pluginName: pluginForFile(selectedFile),
            });
            selectedFile = null;
            fileTitle = '';
            showSuccess($_('libraries.uploadSuccess', { default: 'File uploaded. Processing...' }));
            await loadData();
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Upload failed';
        } finally {
            uploading = false;
        }
    }

    // Import callback
    async function handleImported() {
        showSuccess($_('libraries.importSuccess', { default: 'Import started.' }));
        await loadData();
    }

    // Delete item
    function requestDeleteItem(item) {
        deleteItemTarget = { id: item.id, title: item.title };
        showDeleteItemModal = true;
    }

    async function handleDeleteItemConfirm() {
        isDeletingItem = true;
        try {
            await deleteItem(libraryId, deleteItemTarget.id);
            showDeleteItemModal = false;
            showSuccess($_('libraries.itemDeleteSuccess', { default: 'Item deleted.' }));
            await loadData();
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Delete failed';
        } finally {
            isDeletingItem = false;
        }
    }

    // Export
    async function handleExport() {
        try {
            await exportLibrary(libraryId, `${library?.name || 'library'}.zip`);
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Export failed';
        }
    }

    // Sharing
    async function handleToggleSharing() {
        if (!library) return;
        try {
            await toggleSharing(libraryId, !library.is_shared);
            library.is_shared = !library.is_shared;
            library = { ...library };
            showSuccess(library.is_shared
                ? $_('libraries.shareSuccess', { default: 'Library shared.' })
                : $_('libraries.unshareSuccess', { default: 'Library is now private.' }));
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Failed to toggle sharing';
        }
    }

    function formatDate(ts) {
        if (!ts) return '';
        const d = typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts);
        return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }

    function formatSize(bytes) {
        if (!bytes) return '';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    /** @returns {'success' | 'warn' | 'danger' | 'neutral'} */
    function statusTone(status) {
        switch (status) {
            case 'ready': return 'success';
            case 'processing': case 'pending': return 'warn';
            case 'failed': return 'danger';
            default: return 'neutral';
        }
    }

    let moreActions = $derived([
        { id: 'export', label: $_('libraries.export', { default: 'Export' }) },
        ...(isOwner
            ? [{
                id: 'share',
                label: library?.is_shared
                    ? $_('libraries.sharing.makePrivate', { default: 'Make private' })
                    : $_('libraries.sharing.shareWithOrg', { default: 'Share with organization' })
            }]
            : [])
    ]);

    function runMoreAction(action) {
        if (action === 'export') handleExport();
        else if (action === 'share') handleToggleSharing();
    }
</script>

<div class="flex flex-col gap-5">
    <PageHeader
        title={library?.name || $_('libraries.detailTitle', { default: 'Library Details' })}
        description={library?.description || ''}
        crumbs={[{ label: $_('libraries.pageTitle', { default: 'Libraries' }), href: `${base}/libraries` }]}
    >
        {#snippet meta()}
            {#if library}
                {#if library.is_shared}
                    <Badge tone="success">{$_('libraries.sharing.shared', { default: 'Shared' })}</Badge>
                {:else}
                    <Badge>{$_('libraries.sharing.private', { default: 'Private' })}</Badge>
                {/if}
            {/if}
        {/snippet}
        {#snippet actions()}
            {#if library}
                <Menu label={$_('libraries.actions', { default: 'Actions' })} items={moreActions} onselect={runMoreAction} />
            {/if}
        {/snippet}
    </PageHeader>

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
            <Spinner />{$_('libraries.loading', { default: 'Loading...' })}
        </p>
    {:else if error && !library}
        <Alert tone="danger">{error}</Alert>
    {:else if library}
        {#if successMessage}
            <Alert tone="success">{successMessage}</Alert>
        {/if}
        {#if error}
            <Alert tone="danger">{error}</Alert>
        {/if}

        {#if isOwner || library.is_shared}
            <Card title={$_('libraries.addContent', { default: 'Add Content' })}>
                <div class="flex max-w-3xl flex-col gap-4">
                    <div class="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                        <Field id="upload-file" label={$_('libraries.uploadFile', { default: 'Upload file' })}>
                            <input
                                id="upload-file"
                                type="file"
                                onchange={handleFileSelect}
                                class="block w-full cursor-pointer text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink hover:file:border-muted disabled:opacity-50"
                                disabled={uploading}
                            />
                        </Field>
                        <Field id="upload-title" label={$_('libraries.titleOptional', { default: 'Title' })}>
                            <input id="upload-title" type="text" bind:value={fileTitle} maxlength="200" class={inputClass} disabled={uploading} />
                        </Field>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <Button variant="primary" onclick={handleUpload} disabled={!selectedFile || uploading}>
                            {#if uploading}
                                <Spinner />{$_('libraries.uploading', { default: 'Uploading...' })}
                            {:else}
                                <Icon name="upload" />{$_('libraries.upload', { default: 'Upload' })}
                            {/if}
                        </Button>
                        <Button onclick={() => importModal.open(libraryId)}>
                            {$_('libraries.importContent', { default: 'Import URL / YouTube' })}
                        </Button>
                    </div>
                </div>
            </Card>
        {/if}

        <section class="overflow-hidden rounded-xl border border-line bg-surface">
            <div class="flex items-center gap-2 px-5 py-3">
                <h2 class="text-sm font-bold text-ink">{$_('libraries.items.title', { default: 'Items' })}</h2>
                <span class="text-sm text-muted tabular-nums">{totalItems}</span>
            </div>

            {#if items.length === 0}
                <div class="border-t border-line">
                    <EmptyState title={$_('libraries.items.empty', { default: 'No items yet. Upload a file or import content to get started.' })} />
                </div>
            {:else}
                <div class="overflow-x-auto">
                    <table class={tableClass.table}>
                        <thead>
                            <tr class="border-t border-line">
                                <th scope="col" class={tableClass.th}>{$_('libraries.items.titleCol', { default: 'Title' })}</th>
                                <th scope="col" class="{tableClass.th} hidden lg:table-cell">{$_('libraries.items.source', { default: 'Source' })}</th>
                                <th scope="col" class="{tableClass.th} hidden lg:table-cell">{$_('libraries.items.size', { default: 'Size' })}</th>
                                <th scope="col" class={tableClass.th}>{$_('libraries.items.status', { default: 'Status' })}</th>
                                <th scope="col" class="{tableClass.th} hidden sm:table-cell">{$_('libraries.items.created', { default: 'Created' })}</th>
                                {#if isOwner}
                                    <th scope="col" class="{tableClass.th} text-right">{$_('libraries.actions', { default: 'Actions' })}</th>
                                {/if}
                            </tr>
                        </thead>
                        <tbody>
                            {#each items as item (item.id)}
                                <tr class={tableClass.tr}>
                                    <td class={tableClass.td}>
                                        <div class="line-clamp-2 font-semibold break-words" title={item.title}>{item.title}</div>
                                        {#if item.original_filename}
                                            <div class="line-clamp-1 text-xs [overflow-wrap:anywhere] text-muted" title={item.original_filename}>{item.original_filename}</div>
                                        {/if}
                                        <!-- Source, size and date have their own columns on wider screens. -->
                                        <div class="text-xs text-muted tabular-nums lg:hidden">{item.source_type} · {formatSize(item.file_size)}<span class="sm:hidden">{' · '}{formatDate(item.created_at)}</span></div>
                                    </td>
                                    <td class="{tableClass.td} hidden whitespace-nowrap text-muted lg:table-cell">{item.source_type}</td>
                                    <td class="{tableClass.td} hidden whitespace-nowrap text-muted tabular-nums lg:table-cell">{formatSize(item.file_size)}</td>
                                    <td class={tableClass.td}>
                                        <Badge tone={statusTone(item.status)} dot={item.status !== 'processing'}>
                                            {#if item.status === 'processing'}<Spinner size={11} />{/if}{item.status}
                                        </Badge>
                                    </td>
                                    <td class="{tableClass.td} hidden whitespace-nowrap text-muted tabular-nums sm:table-cell">{formatDate(item.created_at)}</td>
                                    {#if isOwner}
                                        <td class="{tableClass.td} text-right">
                                            <Button variant="ghost" size="sm" iconOnly title={$_('libraries.delete', { default: 'Delete' })} aria-label={$_('libraries.delete', { default: 'Delete' })} onclick={() => requestDeleteItem(item)}>
                                                <Icon name="trash" size={15} />
                                            </Button>
                                        </td>
                                    {/if}
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            {/if}
        </section>

        <p class="px-1 text-xs text-muted">
            {$_('libraries.owner', { default: 'Owner' })}: {library.owner_name || library.owner_email || '-'}
            · {$_('libraries.createdAt', { default: 'Created' })}: <span class="tabular-nums">{formatDate(library.created_at)}</span>
            · ID <span class="font-mono break-all">{library.id}</span>
        </p>
    {/if}
</div>

<ImportModal bind:this={importModal} on:imported={handleImported} />

<ConfirmationModal
    bind:isOpen={showDeleteItemModal}
    bind:isLoading={isDeletingItem}
    title={$_('libraries.deleteItemModal.title', { default: 'Delete Item' })}
    message={$_('libraries.deleteItemModal.message', { default: `Are you sure you want to delete "${deleteItemTarget.title}"?` })}
    confirmText={$_('libraries.deleteItemModal.confirm', { default: 'Delete' })}
    variant="danger"
    onconfirm={handleDeleteItemConfirm}
    oncancel={() => { showDeleteItemModal = false; }}
/>
