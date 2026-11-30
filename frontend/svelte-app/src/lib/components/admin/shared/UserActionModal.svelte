<script>
    import { _ } from '$lib/i18n';
    import { Alert, Button, Dialog, Spinner } from '$lib/ui';
    
    /**
     * Shared User Action Modal
     * Handles enable/disable confirmations for both single users and bulk actions
     * Works for both super-admin and org-admin contexts
     */
    
    /**
     * @typedef {Object} TargetUser
     * @property {number} id
     * @property {string} name
     * @property {string} email
     */
    
    /** @type {{
     *   isOpen?: boolean,
     *   action?: 'enable' | 'disable',
     *   isBulk?: boolean,
     *   targetUser?: TargetUser | null,
     *   selectedCount?: number,
     *   isProcessing?: boolean,
     *   error?: string | null,
     *   localeLoaded?: boolean,
     *   onConfirm?: () => void,
     *   onClose?: () => void
     * }} */
    let {
        isOpen = false,
        action = 'disable',
        isBulk = false,
        targetUser = null,
        selectedCount = 0,
        isProcessing = false,
        error = null,
        localeLoaded = true,
        onConfirm = () => {},
        onClose = () => {}
    } = $props();
    
    const isDisable = $derived(action === 'disable');
</script>

<Dialog
    open={isOpen}
    title={isBulk
        ? (isDisable
            ? (localeLoaded ? $_('admin.users.modal.bulkDisableTitle', { default: 'Disable Multiple Users' }) : 'Disable Multiple Users')
            : (localeLoaded ? $_('admin.users.modal.bulkEnableTitle', { default: 'Enable Multiple Users' }) : 'Enable Multiple Users'))
        : (isDisable
            ? (localeLoaded ? $_('admin.users.modal.disableTitle', { default: 'Disable User Account' }) : 'Disable User Account')
            : (localeLoaded ? $_('admin.users.modal.enableTitle', { default: 'Enable User Account' }) : 'Enable User Account'))}
    onclose={onClose}
    busy={isProcessing}
    id="user-action"
>
    <div class="flex flex-col gap-4">
        {#if isBulk}
            <p>
                {isDisable
                    ? (localeLoaded ? $_('admin.users.modal.bulkDisableConfirm', { default: 'Are you sure you want to disable {count} user(s)?', values: { count: selectedCount } }) : `Are you sure you want to disable ${selectedCount} user(s)?`)
                    : (localeLoaded ? $_('admin.users.modal.bulkEnableConfirm', { default: 'Are you sure you want to enable {count} user(s)?', values: { count: selectedCount } }) : `Are you sure you want to enable ${selectedCount} user(s)?`)}
            </p>
        {:else if targetUser}
            <div>
                <p>
                    {isDisable
                        ? (localeLoaded ? $_('admin.users.modal.disableConfirm', { default: 'Are you sure you want to disable the account for' }) : 'Are you sure you want to disable the account for')
                        : (localeLoaded ? $_('admin.users.modal.enableConfirm', { default: 'Are you sure you want to enable the account for' }) : 'Are you sure you want to enable the account for')}
                </p>
                <p class="mt-2 font-semibold text-ink">{targetUser.name}</p>
                <p class="text-muted">{targetUser.email}</p>
            </div>
        {/if}

        <Alert tone={isDisable ? 'warn' : 'info'}>
            {#if isDisable}
                <strong class="font-semibold">{localeLoaded ? $_('common.note', { default: 'Note' }) : 'Note'}:</strong>
                {localeLoaded ? $_('admin.users.modal.disableNote', { default: 'Disabled users will not be able to log in, but their resources (assistants, templates, rubrics) will remain accessible to other users.' }) : 'Disabled users will not be able to log in, but their resources (assistants, templates, rubrics) will remain accessible to other users.'}
            {:else}
                {localeLoaded ? $_('admin.users.modal.enableNote', { default: 'Enabled users will be able to log in and access the system.' }) : 'Enabled users will be able to log in and access the system.'}
            {/if}
        </Alert>

        {#if error}<Alert tone="danger">{error}</Alert>{/if}
    </div>

    {#snippet footer()}
        <Button onclick={onClose} disabled={isProcessing}>{localeLoaded ? $_('common.cancel', { default: 'Cancel' }) : 'Cancel'}</Button>
        <Button variant={isDisable ? 'danger' : 'primary'} onclick={onConfirm} disabled={isProcessing}>
            {#if isProcessing}
                <Spinner />
                {isDisable
                    ? (localeLoaded ? $_('admin.users.modal.disabling', { default: 'Disabling...' }) : 'Disabling...')
                    : (localeLoaded ? $_('admin.users.modal.enabling', { default: 'Enabling...' }) : 'Enabling...')}
            {:else}
                {isDisable
                    ? (localeLoaded ? $_('admin.users.modal.disableAction', { default: 'Disable' }) : 'Disable')
                    : (localeLoaded ? $_('admin.users.modal.enableAction', { default: 'Enable' }) : 'Enable')}{#if isBulk}{' '}({selectedCount}){/if}
            {/if}
        </Button>
    {/snippet}
</Dialog>
