<script>
    import { _, locale } from '$lib/i18n';
    import { Button, Dialog } from '$lib/ui';

    // --- Props ---
    let {
        isOpen = $bindable(false),
        title = '',
        message = '',
        variant = 'success', // 'success' | 'error' | 'info'
        okText = '',
        onclose = () => {}
    } = $props();

    // --- Locale Ready State ---
    let localeLoaded = $derived(!!$locale);

    // --- Default text values ---
    let displayTitle = $derived(title || (variant === 'success' 
        ? (localeLoaded ? $_('common.success', { default: 'Success' }) : 'Success')
        : variant === 'error'
        ? (localeLoaded ? $_('common.error', { default: 'Error' }) : 'Error')
        : (localeLoaded ? $_('common.info', { default: 'Info' }) : 'Info')));
    let displayOkText = $derived(okText || (localeLoaded ? $_('common.ok', { default: 'OK' }) : 'OK'));

    // --- Functions ---
    function handleClose() {
        onclose();
        isOpen = false;
    }

</script>

<Dialog open={isOpen} title={displayTitle} onclose={handleClose} role="alert" id="modal-title-notification" size="sm">
    <p class="whitespace-pre-line break-words {variant === 'error' ? 'text-danger' : ''}">{message}</p>
    {#snippet footer()}
        <Button variant="primary" onclick={handleClose}>{displayOkText}</Button>
    {/snippet}
</Dialog>
