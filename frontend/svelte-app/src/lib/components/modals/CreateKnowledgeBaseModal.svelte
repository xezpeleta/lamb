<script>
    import { createEventDispatcher } from 'svelte';
    import { _ } from '$lib/i18n';
    import { createKnowledgeBase } from '$lib/services/knowledgeBaseService';
    import { sanitizeName } from '$lib/utils/nameSanitizer';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';

    const dispatch = createEventDispatcher();
    
    // State management
    let isOpen = $state(false);
    let isSubmitting = $state(false);
    let error = $state('');
    
    // Form data
    let name = $state('');
    let description = $state('');
    
    // Derived: Sanitized name preview
    let sanitizedNameInfo = $derived(sanitizeName(name));
    let showSanitizationPreview = $derived(sanitizedNameInfo.wasModified && name.trim() !== '');
    
    // Error states
    let nameError = $state('');
    
    // Functions
    export function open() {
        isOpen = true;
        resetForm();
    }
    
    function close() {
        if (!isSubmitting) {
            isOpen = false;
            resetForm();
            dispatch('close');
        }
    }
    
    function resetForm() {
        name = '';
        description = '';
        error = '';
        nameError = '';
        isSubmitting = false;
    }
    
    function validateForm() {
        let isValid = true;
        
        // Reset errors
        nameError = '';
        error = '';
        
        // Validate name (required)
        if (!name.trim()) {
            nameError = $_('knowledgeBases.createModal.nameRequired', { default: 'Name is required' });
            isValid = false;
        } else if (name.length > 50) {
            nameError = $_('knowledgeBases.createModal.nameTooLong', { default: 'Name must be less than 50 characters' });
            isValid = false;
        }
        
        return isValid;
    }
    
    /**
     * Handle form submission
     * @param {SubmitEvent} event - The form submit event
     */
    async function handleSubmit(event) {
        // Prevent default form submission
        event.preventDefault();
        
        if (!validateForm()) {
            return;
        }
        
        isSubmitting = true;
        error = '';
        
        try {
            const result = await createKnowledgeBase({
                name: name.trim(),
                description: description.trim() || undefined, // Don't send empty string
                access_control: 'private' // Default to private, not shown in UI
            });
            
            console.log('Knowledge base created:', result);
            
            // Close modal and notify parent
            isOpen = false;
            dispatch('created', {
                id: result.kb_id,
                name: result.name,
                message: result.message
            });
            
            // Reset form
            resetForm();
        } catch (err) {
            console.error('Error creating knowledge base:', err);
            error = err instanceof Error ? err.message : 'Failed to create knowledge base';
            isSubmitting = false;
        }
    }
</script>

<Dialog
    open={isOpen}
    id="create-kb"
    title={$_('knowledgeBases.createPageTitle', { default: 'Create Knowledge Base' })}
    onclose={close}
    busy={isSubmitting}
>
    <form id="create-kb-form" onsubmit={handleSubmit} class="flex flex-col gap-4" novalidate>
        <p class="text-sm text-muted">
            {$_('knowledgeBases.createModal.description', { default: 'Create a new knowledge base to store and retrieve documents.' })}
        </p>

        {#if error}
            <Alert tone="danger">{error}</Alert>
        {/if}

        <Field
            id="kb-name"
            label="{$_('knowledgeBases.name', { default: 'Name' })} *"
            error={nameError}
            help={showSanitizationPreview ? '' : $_('knowledgeBases.createModal.nameHint', { default: 'Special characters and spaces will be converted to underscores' })}
        >
            <input
                type="text"
                id="kb-name"
                bind:value={name}
                class={inputClass}
                aria-invalid={nameError ? 'true' : undefined}
                placeholder={$_('knowledgeBases.namePlaceholder', { default: 'Enter knowledge base name' })}
            />
            {#if showSanitizationPreview}
                <p class="text-xs text-muted">
                    {$_('knowledgeBases.createModal.willBeSaved', { default: 'Will be saved as:' })}
                    <code class="rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink">{sanitizedNameInfo.sanitized}</code>
                </p>
            {/if}
        </Field>

        <Field id="kb-description" label={$_('knowledgeBases.description', { default: 'Description' })}>
            <textarea
                id="kb-description"
                bind:value={description}
                rows="3"
                class={inputClass}
                placeholder={$_('knowledgeBases.descriptionPlaceholder', { default: 'Enter a description for this knowledge base' })}
            ></textarea>
        </Field>
    </form>

    {#snippet footer()}
        <Button onclick={close} disabled={isSubmitting}>{$_('knowledgeBases.cancel', { default: 'Cancel' })}</Button>
        <!-- `border-transparent` is a hook for url_ingest.spec.js ("div.fixed button.border-transparent"); it does not change the look. -->
        <Button variant="primary" type="submit" form="create-kb-form" class="border-transparent" disabled={isSubmitting}>
            {#if isSubmitting}
                <Spinner />{$_('knowledgeBases.creating', { default: 'Creating...' })}
            {:else}
                {$_('knowledgeBases.create', { default: 'Create Knowledge Base' })}
            {/if}
        </Button>
    {/snippet}
</Dialog>
