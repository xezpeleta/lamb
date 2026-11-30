<script>
    import { publishModalOpen, selectedAssistant, publishingStatus, resetPublishingStatus } from '$lib/stores/assistantPublish';
    import { publishAssistant } from '$lib/services/assistantService'; // Import service function
    import { _, locale } from '$lib/i18n'; // Import i18n
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';

    let localeLoaded = $state(false);
    let form = $state(); // Use $state for form ref
    let groupName = $state('');
    let oauthConsumerName = $state('');

    // Track the post-success close timer so we can clear it if the user
    // closes the modal manually within the 1.5s window — otherwise the
    // timeout fires handleClose() on a destroyed component. (#353, H3)
    /** @type {ReturnType<typeof setTimeout>|null} */
    let closeTimer = null;

    const dispatch = createEventDispatcher();

    // Check locale loaded state
    onMount(() => {
        const unsubscribe = locale.subscribe(value => {
            if (value) localeLoaded = true;
        });
        return unsubscribe;
    });

    onDestroy(() => {
        if (closeTimer) clearTimeout(closeTimer);
    });

    // Derive from selectedAssistant store
    $effect(() => {
        if ($selectedAssistant) {
            groupName = `assistant_${$selectedAssistant.id}`;
            oauthConsumerName = `${$selectedAssistant.id}_consumer`;
        } else {
            groupName = '';
            oauthConsumerName = '';
        }
    });

    function handleClose() {
        if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
        $publishModalOpen = false;
        resetPublishingStatus(); // Reset status on close
    }

    /** @param {SubmitEvent} event */
    async function handleSubmit(event) {
        event.preventDefault();
        if (!$selectedAssistant) return; // Check the object

        publishingStatus.set({ loading: true, error: null, success: false });

        try {
            // Pass ID and Name to the service function
            await publishAssistant($selectedAssistant.id, $selectedAssistant.name, groupName, oauthConsumerName);
            
            publishingStatus.set({ loading: false, error: null, success: true });
            
            // Dispatch event with ID
            dispatch('assistantPublished', { assistantId: $selectedAssistant.id });

            if (closeTimer) clearTimeout(closeTimer);
            closeTimer = setTimeout(() => {
                closeTimer = null;
                handleClose();
            }, 1500);
        } catch (error) {
            console.error('Error publishing assistant:', error);
            const message = error instanceof Error ? error.message : 'Unknown publishing error';
            publishingStatus.set({ loading: false, error: message, success: false });
        }
    }
</script>

<Dialog
    open={$publishModalOpen}
    title={localeLoaded ? $_('assistants.publishModal.title') : 'Publish Assistant'}
    onclose={handleClose}
    busy={$publishingStatus.loading}
    id="publish-modal"
>
    <form bind:this={form} id="publish-form" onsubmit={handleSubmit} class="flex flex-col gap-4">
        <Field id="groupName" label={localeLoaded ? $_('assistants.publishModal.groupName') : 'Group Name'}>
            <input
                type="text"
                id="groupName"
                bind:value={groupName}
                required
                readonly
                class="{inputClass} bg-sunken font-mono text-xs text-muted"
                placeholder={localeLoaded ? $_('assistants.publishModal.groupNamePlaceholder') : 'e.g., assistant_123'}
            />
        </Field>
        <Field id="oauthConsumerName" label={localeLoaded ? $_('assistants.publishModal.oauthConsumer') : 'OAuth Consumer Name'}>
            <input
                type="text"
                id="oauthConsumerName"
                bind:value={oauthConsumerName}
                required
                readonly
                class="{inputClass} bg-sunken font-mono text-xs text-muted"
                placeholder={localeLoaded ? $_('assistants.publishModal.oauthConsumerPlaceholder') : 'e.g., 123_consumer'}
            />
        </Field>

        {#if $publishingStatus.error}
            <Alert tone="danger">{localeLoaded ? $_('common.error') : 'Error'}: {$publishingStatus.error}</Alert>
        {/if}
        {#if $publishingStatus.success}
            <Alert tone="success">{localeLoaded ? $_('assistants.publishModal.success') : 'Assistant published successfully!'}</Alert>
        {/if}
    </form>
    {#snippet footer()}
        <Button onclick={handleClose} disabled={$publishingStatus.loading}>{$_('common.cancel', { default: 'Cancel' })}</Button>
        <Button variant="primary" type="submit" form="publish-form" disabled={$publishingStatus.loading || $publishingStatus.success}>
            {#if $publishingStatus.loading}
                <Spinner />{localeLoaded ? $_('assistants.publishModal.publishing') : 'Publishing...'}
            {:else}
                {localeLoaded ? $_('assistants.publish') : 'Publish'}
            {/if}
        </Button>
    {/snippet}
</Dialog>
