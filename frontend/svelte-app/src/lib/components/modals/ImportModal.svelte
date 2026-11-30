<!--
  @component ImportModal
  Modal for importing content into a library from URL, YouTube, or ZIP file.
  Emits 'imported' event on success.
-->
<script>
    import axios from 'axios';
    import { createEventDispatcher, tick } from 'svelte';
    import { importUrl, importYouTube, importLibrary } from '$lib/services/libraryService';
    import { _ } from '$lib/i18n';
    import { Alert, Button, Dialog, Field, Segmented, Spinner, inputClass } from '$lib/ui';

    const MAX_ZIP_SIZE = 500 * 1024 * 1024;

    const dispatch = createEventDispatcher();

    /** @type {string} */
    let libraryId = '';
    let isOpen = $state(false);
    let isSubmitting = $state(false);
    let error = $state('');

    let importType = $state('url');
    let url = $state('');
    let videoUrl = $state('');
    let language = $state('en');
    let title = $state('');
    /** @type {File|null} */
    let zipFile = $state(null);

    /**
     * Open the modal for a specific library.
     * @param {string} id - Library ID.
     */
    export async function open(id) {
        libraryId = id;
        isOpen = true;
        resetForm();
        await tick();
        focusFirstInput();
    }

    function focusFirstInput() {
        if (importType === 'url') {
            document.getElementById('import-url')?.focus();
        } else if (importType === 'youtube') {
            document.getElementById('import-yt-url')?.focus();
        } else if (importType === 'zip') {
            document.getElementById('import-zip')?.focus();
        }
    }

    function close() {
        if (isSubmitting) return;
        isOpen = false;
        resetForm();
    }

    function resetForm() {
        importType = 'url';
        url = '';
        videoUrl = '';
        language = 'en';
        title = '';
        zipFile = null;
        error = '';
        isSubmitting = false;
    }

    function isValidHttpUrl(value) {
        try {
            const parsed = new URL(value);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
            return false;
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        isSubmitting = true;
        error = '';

        try {
            if (importType === 'url') {
                if (!url.trim() || !isValidHttpUrl(url.trim())) {
                    error = $_('libraries.importModal.invalidUrl', { default: 'A valid HTTP(S) URL is required.' });
                    isSubmitting = false;
                    return;
                }
                const result = await importUrl(libraryId, { url: url.trim(), title: title.trim() || undefined });
                isOpen = false;
                dispatch('imported', { type: 'url', itemId: result.item_id });
            } else if (importType === 'youtube') {
                if (!videoUrl.trim() || !isValidHttpUrl(videoUrl.trim())) {
                    error = $_('libraries.importModal.invalidYoutubeUrl', { default: 'A valid YouTube URL is required.' });
                    isSubmitting = false;
                    return;
                }
                const result = await importYouTube(libraryId, { videoUrl: videoUrl.trim(), language, title: title.trim() || undefined });
                isOpen = false;
                dispatch('imported', { type: 'youtube', itemId: result.item_id });
            } else if (importType === 'zip') {
                if (!zipFile) {
                    error = $_('libraries.importModal.zipRequired', { default: 'A ZIP file is required.' });
                    isSubmitting = false;
                    return;
                }
                if (zipFile.size > MAX_ZIP_SIZE) {
                    error = $_('libraries.importModal.zipTooLarge', { default: 'ZIP file exceeds 500 MB limit.' });
                    isSubmitting = false;
                    return;
                }
                const result = await importLibrary(zipFile);
                isOpen = false;
                dispatch('imported', { type: 'zip', libraryId: result.library_id, libraryName: result.library_name });
            }
            resetForm();
        } catch (/** @type {unknown} */ err) {
            error = axios.isAxiosError(err) && err.response?.data?.detail
                ? err.response.data.detail
                : $_('libraries.importModal.importFailed', { default: 'Import failed. Please try again.' });
            isSubmitting = false;
        }
    }

    function handleZipSelect(event) {
        const files = event.target?.files;
        zipFile = files?.[0] || null;
    }
</script>

<Dialog open={isOpen} title={$_('libraries.importModal.title', { default: 'Import Content' })} onclose={close} busy={isSubmitting} id="import-modal">
    <form id="import-modal-form" onsubmit={handleSubmit} class="flex flex-col gap-4">
        {#if error}
            <Alert tone="danger">{error}</Alert>
        {/if}

        <fieldset class="flex flex-col gap-1.5">
            <legend class="mb-1.5 text-sm font-semibold text-ink">
                {$_('libraries.importModal.typeLabel', { default: 'Import type' })}
            </legend>
            <Segmented
                class="self-start"
                label={$_('libraries.importModal.typeLabel', { default: 'Import type' })}
                options={[
                    { id: 'url', label: $_('libraries.importModal.typeUrl', { default: 'URL' }) },
                    { id: 'youtube', label: $_('libraries.importModal.typeYouTube', { default: 'YouTube' }) },
                    { id: 'zip', label: $_('libraries.importModal.typeZip', { default: 'ZIP Archive' }) }
                ]}
                value={importType}
                onchange={(id) => { importType = id; error = ''; }}
            />
        </fieldset>

        {#if importType === 'url'}
            <Field id="import-url" label="URL" required>
                <input type="url" id="import-url" bind:value={url} class={inputClass} placeholder="https://example.com/document" disabled={isSubmitting} required />
            </Field>
            <Field id="import-url-title" label={$_('libraries.importModal.titleLabel', { default: 'Title (optional)' })}>
                <input type="text" id="import-url-title" bind:value={title} class={inputClass} disabled={isSubmitting} />
            </Field>
        {:else if importType === 'youtube'}
            <Field id="import-yt-url" label={$_('libraries.importModal.youtubeUrl', { default: 'YouTube URL' })} required>
                <input type="url" id="import-yt-url" bind:value={videoUrl} class={inputClass} placeholder="https://www.youtube.com/watch?v=..." disabled={isSubmitting} required />
            </Field>
            <Field id="import-yt-lang" label={$_('libraries.importModal.language', { default: 'Transcript language' })}>
                <input type="text" id="import-yt-lang" bind:value={language} class="{inputClass} max-w-32" placeholder="en" disabled={isSubmitting} />
            </Field>
            <Field id="import-yt-title" label={$_('libraries.importModal.titleLabel', { default: 'Title (optional)' })}>
                <input type="text" id="import-yt-title" bind:value={title} class={inputClass} disabled={isSubmitting} />
            </Field>
        {:else if importType === 'zip'}
            <Field id="import-zip" label={$_('libraries.importModal.zipFile', { default: 'ZIP file' })} required help={$_('libraries.importModal.zipHint', { default: 'Import a previously exported library.' })}>
                <input
                    type="file"
                    id="import-zip"
                    accept=".zip"
                    onchange={handleZipSelect}
                    class="block w-full text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink"
                    disabled={isSubmitting}
                />
            </Field>
        {/if}
    </form>
    {#snippet footer()}
        <Button onclick={close} disabled={isSubmitting}>{$_('common.cancel', { default: 'Cancel' })}</Button>
        <Button variant="primary" type="submit" form="import-modal-form" disabled={isSubmitting}>
            {#if isSubmitting}
                <Spinner />{$_('libraries.importModal.importing', { default: 'Importing...' })}
            {:else}
                {$_('libraries.importModal.importButton', { default: 'Import' })}
            {/if}
        </Button>
    {/snippet}
</Dialog>
