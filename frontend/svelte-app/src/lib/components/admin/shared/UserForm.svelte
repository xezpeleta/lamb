<script>
    import { _ } from '$lib/i18n';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';
    
    /**
     * Shared User Creation/Edit Form
     * Works for both super-admin and org-admin contexts
     * 
     * Key differences by role:
     * - Super-admin: Can select organization, can set role (user/admin)
     * - Org-admin: Organization is pre-set, cannot set role, has enabled toggle
     */
    
    /**
     * @typedef {Object} NewUserData
     * @property {string} email
     * @property {string} name
     * @property {string} password
     * @property {string} [role] - Only for super-admin
     * @property {string} user_type - 'creator' or 'end_user'
     * @property {number|null} [organization_id] - Only for super-admin
     * @property {boolean} [enabled] - Only for org-admin
     */
    
    /**
     * @typedef {Object} Organization
     * @property {number} id
     * @property {string} name
     * @property {string} [slug]
     * @property {boolean} [is_system]
     */
    
    /** @type {{ 
     *   isOpen?: boolean,
     *   isSuperAdmin?: boolean,
     *   newUser: NewUserData,
     *   organizations?: Organization[],
     *   isLoadingOrganizations?: boolean,
     *   organizationsError?: string | null,
     *   isCreating?: boolean,
     *   error?: string | null,
     *   success?: boolean,
     *   localeLoaded?: boolean,
     *   onSubmit?: (e: Event) => void,
     *   onClose?: () => void,
     *   onUserChange?: (user: NewUserData) => void
     * }} */
    let { 
        isOpen = false,
        isSuperAdmin = false,
        newUser,
        organizations = [],
        isLoadingOrganizations = false,
        organizationsError = null,
        isCreating = false,
        error = null,
        success = false,
        localeLoaded = true,
        onSubmit = () => {},
        onClose = () => {},
        onUserChange = () => {}
    } = $props();
    
    /**
     * Handle role change - auto-set user_type for admins (super-admin only)
     * @param {Event} e
     */
    function handleRoleChange(e) {
        const target = /** @type {HTMLSelectElement} */ (e.target);
        if (target.value === 'admin') {
            onUserChange({ ...newUser, role: target.value, user_type: 'creator' });
        } else {
            onUserChange({ ...newUser, role: target.value });
        }
    }
    
    /**
     * Update a single field
     * @param {string} field
     * @param {any} value
     */
    function updateField(field, value) {
        onUserChange({ ...newUser, [field]: value });
    }
</script>

{#snippet actions()}
    <Button onclick={onClose} disabled={isCreating}>{localeLoaded ? $_('common.cancel', { default: 'Cancel' }) : 'Cancel'}</Button>
    <Button variant="primary" type="submit" form="create-user-form" disabled={isCreating}>
        {#if isCreating}<Spinner />{/if}
        {isCreating
            ? (localeLoaded ? $_('admin.users.create.creating', { default: 'Creating...' }) : 'Creating...')
            : (localeLoaded ? $_('admin.users.create.create', { default: 'Create User' }) : 'Create User')}
    </Button>
{/snippet}

<Dialog
    open={isOpen}
    title={localeLoaded ? $_('admin.users.create.title', { default: 'Create New User' }) : 'Create New User'}
    onclose={onClose}
    busy={isCreating}
    id="create-user"
    footer={success ? undefined : actions}
>
    {#if success}
        <Alert tone="success">{localeLoaded ? $_('admin.users.create.success', { default: 'User created successfully!' }) : 'User created successfully!'}</Alert>
    {:else}
        <form id="create-user-form" class="flex flex-col gap-4" onsubmit={onSubmit}>
            {#if error}<Alert tone="danger">{error}</Alert>{/if}

            <Field id="email" label={localeLoaded ? $_('admin.users.create.email', { default: 'Email' }) : 'Email'} required>
                <input
                    type="email"
                    id="email"
                    name="email"
                    class={inputClass}
                    value={newUser.email}
                    oninput={(e) => updateField('email', /** @type {HTMLInputElement} */ (e.target).value)}
                    required
                />
            </Field>

            <Field id="name" label={localeLoaded ? $_('admin.users.create.name', { default: 'Name' }) : 'Name'} required>
                <input
                    type="text"
                    id="name"
                    name="name"
                    class={inputClass}
                    value={newUser.name}
                    oninput={(e) => updateField('name', /** @type {HTMLInputElement} */ (e.target).value)}
                    required
                />
            </Field>

            <Field id="password" label={localeLoaded ? $_('admin.users.create.password', { default: 'Password' }) : 'Password'} required>
                <input
                    type="password"
                    id="password"
                    name="password"
                    class={inputClass}
                    value={newUser.password}
                    oninput={(e) => updateField('password', /** @type {HTMLInputElement} */ (e.target).value)}
                    required
                />
            </Field>

            <!-- Role: system administrators only -->
            {#if isSuperAdmin}
                <Field id="role" label={localeLoaded ? $_('admin.users.create.role', { default: 'Role' }) : 'Role'}>
                    <select id="role" name="role" class={inputClass} value={newUser.role || 'user'} onchange={handleRoleChange}>
                        <option value="user">{localeLoaded ? $_('admin.users.create.roleUser', { default: 'User' }) : 'User'}</option>
                        <option value="admin">{localeLoaded ? $_('admin.users.create.roleAdmin', { default: 'Admin' }) : 'Admin'}</option>
                    </select>
                </Field>
            {/if}

            <Field
                id="user_type"
                label={localeLoaded ? $_('admin.users.create.userType', { default: 'User Type' }) : 'User Type'}
                help={isSuperAdmin && newUser.role === 'admin' ? (localeLoaded ? $_('admin.users.create.adminAutoCreator', { default: 'Admin users are automatically creators' }) : 'Admin users are automatically creators') : ''}
            >
                <select
                    id="user_type"
                    name="user_type"
                    class={inputClass}
                    value={newUser.user_type || 'creator'}
                    onchange={(e) => updateField('user_type', /** @type {HTMLSelectElement} */ (e.target).value)}
                    disabled={isSuperAdmin && newUser.role === 'admin'}
                >
                    <option value="creator">{localeLoaded ? $_('admin.users.create.typeCreator', { default: 'Creator (Can create assistants)' }) : 'Creator (Can create assistants)'}</option>
                    <option value="end_user">{localeLoaded ? $_('admin.users.create.typeEndUser', { default: 'End User (Redirects to Open WebUI)' }) : 'End User (Redirects to Open WebUI)'}</option>
                </select>
            </Field>

            <!-- Organization: system administrators only -->
            {#if isSuperAdmin}
                <Field
                    id="organization"
                    label={localeLoaded ? $_('admin.users.create.organization', { default: 'Organization' }) : 'Organization'}
                    help={localeLoaded ? $_('admin.users.create.orgHelp', { default: 'If no organization is selected, the user will be assigned to the system organization by default.' }) : 'If no organization is selected, the user will be assigned to the system organization by default.'}
                >
                    {#if isLoadingOrganizations}
                        <p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />{localeLoaded ? $_('common.loading', { default: 'Loading...' }) : 'Loading...'}</p>
                    {:else if organizationsError}
                        <p class="text-sm text-danger" role="alert">{organizationsError}</p>
                    {:else}
                        <select
                            id="organization"
                            name="organization_id"
                            class={inputClass}
                            value={newUser.organization_id ?? ''}
                            onchange={(e) => {
                                const val = /** @type {HTMLSelectElement} */ (e.target).value;
                                updateField('organization_id', val ? parseInt(val, 10) : null);
                            }}
                        >
                            <option value="">{localeLoaded ? $_('admin.users.create.selectOrg', { default: 'Select an organization (optional)' }) : 'Select an organization (optional)'}</option>
                            {#each organizations as org}
                                <option value={org.id}>{org.name}{org.is_system ? ' (System)' : ''}</option>
                            {/each}
                        </select>
                    {/if}
                </Field>
            {/if}

            <!-- Enabled: organization administrators only -->
            {#if !isSuperAdmin}
                <label for="enabled" class="flex items-center gap-2 text-sm text-ink">
                    <input
                        type="checkbox"
                        id="enabled"
                        name="enabled"
                        checked={newUser.enabled !== false}
                        onchange={(e) => updateField('enabled', /** @type {HTMLInputElement} */ (e.target).checked)}
                        class="rounded border-line text-accent focus:ring-accent"
                    />
                    {localeLoaded ? $_('admin.users.create.enabled', { default: 'User enabled' }) : 'User enabled'}
                </label>
            {/if}
        </form>
    {/if}
</Dialog>
