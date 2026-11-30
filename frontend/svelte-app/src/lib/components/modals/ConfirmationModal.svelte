<script>
    import { _, locale } from '$lib/i18n';
    import { Button, Dialog, Spinner } from '$lib/ui';

    // --- Props ---
    let {
        isOpen = $bindable(false),
        isLoading = $bindable(false),
        title = '',
        message = '',
        confirmText = '',
        cancelText = '',
        variant = 'danger', // 'danger' | 'warning' | 'info'
        onconfirm = () => {},
        oncancel = () => {}
    } = $props();

    // --- Locale Ready State (simplified pattern) ---
    // Uses $derived for reactive locale tracking - see $lib/utils/useLocaleReady.js
    let localeLoaded = $derived(!!$locale);

    // --- Default text values ---
    let displayTitle = $derived(title || (localeLoaded ? $_('common.confirm', { default: 'Confirm' }) : 'Confirm'));
    let displayConfirmText = $derived(confirmText || (localeLoaded ? $_('common.confirm', { default: 'Confirm' }) : 'Confirm'));
    let displayCancelText = $derived(cancelText || (localeLoaded ? $_('common.cancel', { default: 'Cancel' }) : 'Cancel'));

    // --- Functions ---
    function handleConfirm() {
        if (isLoading) return;
        onconfirm();
    }

    function handleCancel() {
        if (isLoading) return;
        oncancel();
        isOpen = false;
    }

</script>

<Dialog open={isOpen} title={displayTitle} onclose={handleCancel} busy={isLoading} id="modal-title-confirm">
    <p class="whitespace-pre-line break-words">{message}</p>
    {#snippet footer()}
        <Button onclick={handleCancel} disabled={isLoading}>{displayCancelText}</Button>
        <Button variant={variant === 'danger' ? 'danger' : 'primary'} onclick={handleConfirm} disabled={isLoading}>
            {#if isLoading}<Spinner />{/if}{displayConfirmText}
        </Button>
    {/snippet}
</Dialog>
