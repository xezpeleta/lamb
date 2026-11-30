<!--
  @component CreateLibraryModal
  Modal form for creating a new library. Emits 'created' event on success.
  Follows the same pattern as CreateKnowledgeBaseModal.svelte.
-->
<script>
    import { createEventDispatcher, tick } from 'svelte';
    import { createLibrary } from '$lib/services/libraryService';
    import { _ } from '$lib/i18n';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';

    const dispatch = createEventDispatcher();

    let isOpen = $state(false);
    let isSubmitting = $state(false);
    let error = $state('');
    let nameError = $state('');
    let name = $state('');
    let description = $state('');

    /** Open the modal and reset the form. */
    export async function open() {
        isOpen = true;
        resetForm();
        await tick();
        document.getElementById('lib-name')?.focus();
    }

    function close() {
        if (isSubmitting) return;
        isOpen = false;
        resetForm();
        dispatch('close');
    }

    function resetForm() {
        name = '';
        description = '';
        error = '';
        nameError = '';
        isSubmitting = false;
    }

    function validate() {
        nameError = '';
        if (!name.trim()) {
            nameError = $_('libraries.createModal.nameRequired', { default: 'Name is required' });
            return false;
        }
        if (name.trim().length > 100) {
            nameError = $_('libraries.createModal.nameTooLong', { default: 'Name must be less than 100 characters' });
            return false;
        }
        return true;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (!validate()) return;

        isSubmitting = true;
        error = '';

        try {
            const result = await createLibrary({
                name: name.trim(),
                description: description.trim() || '',
            });
            isOpen = false;
            dispatch('created', { id: result.id, name: result.name });
            resetForm();
        } catch (/** @type {unknown} */ err) {
            error = err instanceof Error ? err.message : 'Failed to create library';
            isSubmitting = false;
        }
    }
</script>

<Dialog
    open={isOpen}
    id="create-library"
    title={$_('libraries.createModal.title', { default: 'Create Library' })}
    onclose={close}
    busy={isSubmitting}
>
    <form id="create-library-form" onsubmit={handleSubmit} class="flex flex-col gap-4" novalidate>
        <p class="text-sm text-muted">
            {$_('libraries.createModal.description', { default: 'Create a new document library to store imported content.' })}
        </p>

        {#if error}
            <Alert tone="danger">{error}</Alert>
        {/if}

        <Field id="lib-name" label={$_('libraries.name', { default: 'Name' })} required error={nameError}>
            <input
                type="text"
                id="lib-name"
                bind:value={name}
                class={inputClass}
                aria-invalid={nameError ? 'true' : undefined}
                placeholder={$_('libraries.namePlaceholder', { default: 'Enter library name' })}
                disabled={isSubmitting}
            />
        </Field>

        <Field id="lib-description" label={$_('libraries.description', { default: 'Description' })}>
            <textarea
                id="lib-description"
                bind:value={description}
                rows="3"
                class={inputClass}
                placeholder={$_('libraries.descriptionPlaceholder', { default: 'Optional description' })}
                disabled={isSubmitting}
            ></textarea>
        </Field>
    </form>

    {#snippet footer()}
        <Button onclick={close} disabled={isSubmitting}>{$_('common.cancel', { default: 'Cancel' })}</Button>
        <Button variant="primary" type="submit" form="create-library-form" disabled={isSubmitting}>
            {#if isSubmitting}
                <Spinner />{$_('libraries.creating', { default: 'Creating...' })}
            {:else}
                {$_('libraries.createButton', { default: 'Create Library' })}
            {/if}
        </Button>
    {/snippet}
</Dialog>
