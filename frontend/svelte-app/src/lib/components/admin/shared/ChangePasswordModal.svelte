<script>
    import { _ } from '$lib/i18n';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';
    
    /**
     * Shared Change Password Modal
     * Works for both super-admin and org-admin contexts
     */
    
    /**
     * @typedef {Object} PasswordChangeData
     * @property {string} [email]
     * @property {string} [user_name]
     * @property {string} [user_email]
     * @property {number|null} [user_id]
     * @property {string} new_password
     */
    
    /** @type {{
     *   isOpen?: boolean,
     *   userName?: string,
     *   userEmail?: string,
     *   newPassword?: string,
     *   isChanging?: boolean,
     *   error?: string | null,
     *   success?: boolean,
     *   localeLoaded?: boolean,
     *   onSubmit?: (e: Event) => void,
     *   onClose?: () => void,
     *   onPasswordChange?: (password: string) => void
     * }} */
    let {
        isOpen = false,
        userName = '',
        userEmail = '',
        newPassword = '',
        isChanging = false,
        error = null,
        success = false,
        localeLoaded = true,
        onSubmit = () => {},
        onClose = () => {},
        onPasswordChange = () => {}
    } = $props();
</script>

{#snippet actions()}
    <Button onclick={onClose} disabled={isChanging}>{localeLoaded ? $_('common.cancel', { default: 'Cancel' }) : 'Cancel'}</Button>
    <Button variant="primary" type="submit" form="change-password-form" disabled={isChanging}>
        {#if isChanging}<Spinner />{/if}
        {isChanging
            ? (localeLoaded ? $_('admin.users.password.changing', { default: 'Changing...' }) : 'Changing...')
            : (localeLoaded ? $_('admin.users.password.change', { default: 'Change Password' }) : 'Change Password')}
    </Button>
{/snippet}

<Dialog
    open={isOpen}
    title={localeLoaded ? $_('admin.users.password.title', { default: 'Change Password' }) : 'Change Password'}
    onclose={onClose}
    busy={isChanging}
    id="change-password"
    footer={success ? undefined : actions}
>
    {#if success}
        <Alert tone="success">{localeLoaded ? $_('admin.users.password.success', { default: 'Password changed successfully!' }) : 'Password changed successfully!'}</Alert>
    {:else}
        <p class="text-muted">
            {localeLoaded ? $_('admin.users.password.subtitle', { default: 'Set a new password for' }) : 'Set a new password for'}
            <strong class="font-semibold text-ink">{userName}</strong>
        </p>
        <form id="change-password-form" class="mt-4 flex flex-col gap-4" onsubmit={onSubmit}>
            {#if error}<Alert tone="danger">{error}</Alert>{/if}

            {#if userEmail}
                <Field id="pwd-email" label={localeLoaded ? $_('admin.users.password.email', { default: 'Email' }) : 'Email'}>
                    <input type="email" id="pwd-email" class={inputClass} value={userEmail} disabled readonly />
                </Field>
            {/if}

            <Field
                id="pwd-new-password"
                label={localeLoaded ? $_('admin.users.password.newPassword', { default: 'New Password' }) : 'New Password'}
                help={localeLoaded ? $_('admin.users.password.hint', { default: 'At least 8 characters recommended' }) : 'At least 8 characters recommended'}
                required
            >
                <input
                    type="password"
                    id="pwd-new-password"
                    class={inputClass}
                    value={newPassword}
                    oninput={(e) => onPasswordChange(/** @type {HTMLInputElement} */ (e.target).value)}
                    required
                    autocomplete="new-password"
                    minlength="8"
                />
            </Field>
        </form>
    {/if}
</Dialog>
