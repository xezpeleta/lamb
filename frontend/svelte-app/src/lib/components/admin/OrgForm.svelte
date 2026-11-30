<script>
    import { untrack } from 'svelte';
    import { _ } from '$lib/i18n';
    import { getApiUrl } from '$lib/config';
    import axios from 'axios';
    import { Alert, Button, Dialog, Field, Spinner, inputClass } from '$lib/ui';

    /**
     * @typedef {Object} OrgConfig
     * @property {string} version
     * @property {Object} setups
     * @property {{rag_enabled: boolean, lti_publishing: boolean, signup_enabled: boolean}} features
     * @property {{usage: {tokens_per_month: number, max_assistants: number, max_assistants_per_user: number, storage_gb: number}}} limits
     */

    /**
     * @typedef {Object} OrgFormData
     * @property {string} slug
     * @property {string} name
     * @property {number|null} admin_user_id
     * @property {boolean} signup_enabled
     * @property {string} signup_key
     * @property {boolean} use_system_baseline
     * @property {OrgConfig} config
     */

    /**
     * @typedef {Object} SystemUser
     * @property {number} id
     * @property {string} email
     * @property {string} name
     * @property {string} role
     * @property {number} joined_at
     */

    // Props
    let {
        isOpen = $bindable(false),
        localeLoaded = false,
        getAuthToken,
        onSuccess = () => {},
        onClose = () => {}
    } = $props();

    // --- Form State ---
    /** @type {OrgFormData} */
    let newOrg = $state(getDefaultOrgData());
    let isCreatingOrg = $state(false);
    /** @type {string | null} */
    let createOrgError = $state(null);
    let createOrgSuccess = $state(false);

    // --- System Org Users for Admin Selection ---
    /** @type {Array<SystemUser>} */
    let systemOrgUsers = $state([]);
    let isLoadingSystemUsers = $state(false);
    /** @type {string | null} */
    let systemUsersError = $state(null);

    /**
     * Get default organization form data
     * @returns {OrgFormData}
     */
    function getDefaultOrgData() {
        return {
            slug: '',
            name: '',
            admin_user_id: null,
            signup_enabled: false,
            signup_key: '',
            use_system_baseline: true,
            config: {
                version: "1.0",
                setups: {
                    default: {
                        name: "Default Setup",
                        providers: {},
                        knowledge_base: {}
                    }
                },
                features: {
                    rag_enabled: true,
                    lti_publishing: true,
                    signup_enabled: false
                },
                limits: {
                    usage: {
                        tokens_per_month: 1000000,
                        max_assistants: 100,
                        max_assistants_per_user: 10,
                        storage_gb: 10
                    }
                }
            }
        };
    }

    /**
     * Reset form to default state
     */
    function resetForm() {
        newOrg = getDefaultOrgData();
        createOrgError = null;
        createOrgSuccess = false;
    }

    /**
     * Fetch system organization users for admin selection
     */
    async function fetchSystemOrgUsers() {
        if (isLoadingSystemUsers) {
            return;
        }
        
        isLoadingSystemUsers = true;
        systemUsersError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = getApiUrl('/admin/organizations/system/users');

            const response = await axios.get(apiUrl, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.data && Array.isArray(response.data)) {
                systemOrgUsers = response.data;
            } else {
                throw new Error('Invalid response format.');
            }
        } catch (err) {
            console.error('Error fetching system org users:', err);
            if (axios.isAxiosError(err) && err.response?.status === 401) {
                systemUsersError = 'Access denied. Admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                systemUsersError = err.response.data.detail;
            } else if (err instanceof Error) {
                systemUsersError = err.message;
            } else {
                systemUsersError = 'An unknown error occurred while fetching system users.';
            }
            systemOrgUsers = [];
        } finally {
            isLoadingSystemUsers = false;
        }
    }

    /**
     * Handle organization creation form submission
     * @param {SubmitEvent} e - The form submission event
     */
    async function handleCreateOrganization(e) {
        e.preventDefault();
        
        // Read values directly from DOM via FormData (more reliable with automated testing)
        const form = /** @type {HTMLFormElement} */ (e.target);
        const formDataObj = new FormData(form);
        const slug = /** @type {string} */ (formDataObj.get('org_slug') || '').toString().trim();
        const name = /** @type {string} */ (formDataObj.get('org_name') || '').toString().trim();
        const adminUserId = /** @type {string} */ (formDataObj.get('admin_user_id') || '').toString();
        const signupEnabled = formDataObj.get('signup_enabled') === 'on';
        const signupKey = /** @type {string} */ (formDataObj.get('signup_key') || '').toString();
        const useSystemBaseline = formDataObj.get('use_system_baseline') === 'on';
        
        // Basic form validation
        if (!slug || !name) {
            createOrgError = localeLoaded ? $_('admin.organizations.errors.fillRequired', { default: 'Please fill in all required fields.' }) : 'Please fill in all required fields.';
            return;
        }
        
        // Validate slug format (URL-friendly)
        if (!/^[a-z0-9-]+$/.test(slug)) {
            createOrgError = localeLoaded ? $_('admin.organizations.errors.slugInvalid', { default: 'Slug must contain only lowercase letters, numbers, and hyphens.' }) : 'Slug must contain only lowercase letters, numbers, and hyphens.';
            return;
        }
        
        // Validate signup key if signup is enabled
        if (signupEnabled && (!signupKey || signupKey.trim().length < 8)) {
            createOrgError = localeLoaded ? $_('admin.organizations.errors.signupKeyLength', { default: 'Signup key must be at least 8 characters long when signup is enabled.' }) : 'Signup key must be at least 8 characters long when signup is enabled.';
            return;
        }
        
        // Validate signup key format if provided
        if (signupKey && !/^[a-zA-Z0-9_-]+$/.test(signupKey)) {
            createOrgError = localeLoaded ? $_('admin.organizations.errors.signupKeyInvalid', { default: 'Signup key can only contain letters, numbers, hyphens, and underscores.' }) : 'Signup key can only contain letters, numbers, hyphens, and underscores.';
            return;
        }
        
        createOrgError = null;
        isCreatingOrg = true;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error(localeLoaded ? $_('admin.organizations.errors.authTokenNotFound', { default: 'Authentication token not found. Please log in again.' }) : 'Authentication token not found. Please log in again.');
            }
            
            // Use the enhanced endpoint with admin assignment
            const apiUrl = getApiUrl('/admin/organizations/enhanced');
            
            // Prepare the payload (admin_user_id is optional)
            const payload = {
                slug: slug,
                name: name,
                admin_user_id: (adminUserId && adminUserId !== 'null' && adminUserId !== '') ? parseInt(adminUserId) : null,
                signup_enabled: signupEnabled,
                signup_key: signupEnabled ? signupKey.trim() : null,
                use_system_baseline: useSystemBaseline
            };
            
            const response = await axios.post(apiUrl, payload, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (response.data) {
                createOrgSuccess = true;
                // Wait 1.5 seconds to show success message, then close modal and refresh list
                setTimeout(() => {
                    closeModal();
                    onSuccess();
                }, 1500);
            } else {
                throw new Error(localeLoaded ? $_('admin.organizations.errors.createFailed', { default: 'Failed to create organization.' }) : 'Failed to create organization.');
            }
        } catch (err) {
            console.error('Error creating organization:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                createOrgError = err.response.data.detail;
            } else if (err instanceof Error) {
                createOrgError = err.message;
            } else {
                createOrgError = localeLoaded 
                    ? $_('admin.organizations.errors.unknown', { default: 'An unknown error occurred while creating the organization.' })
                    : 'An unknown error occurred while creating the organization.';
            }
        } finally {
            isCreatingOrg = false;
        }
    }

    /**
     * Close the modal and reset state
     */
    function closeModal() {
        isOpen = false;
        // Clear any previous state
        createOrgError = null;
        onClose();
    }

    // Effect to fetch users and reset form when modal opens
    // Use untrack to prevent infinite loops - only track isOpen, not state inside the callbacks
    $effect(() => {
        if (isOpen) {
            untrack(() => {
                resetForm();
                fetchSystemOrgUsers();
            });
        }
    });
</script>

{#snippet actions()}
    <Button onclick={closeModal} disabled={isCreatingOrg}>{localeLoaded ? $_('admin.organizations.create.cancel', { default: 'Cancel' }) : 'Cancel'}</Button>
    <Button variant="primary" type="submit" form="create-org-form" disabled={isCreatingOrg}>
        {#if isCreatingOrg}<Spinner />{/if}
        {isCreatingOrg
            ? (localeLoaded ? $_('admin.organizations.create.creating', { default: 'Creating...' }) : 'Creating...')
            : (localeLoaded ? $_('admin.organizations.create.create', { default: 'Create Organization' }) : 'Create Organization')}
    </Button>
{/snippet}

<Dialog
    open={isOpen}
    title={localeLoaded ? $_('admin.organizations.create.title', { default: 'Create New Organization' }) : 'Create New Organization'}
    onclose={closeModal}
    busy={isCreatingOrg}
    size="lg"
    id="create-org"
    footer={createOrgSuccess ? undefined : actions}
>
    {#if createOrgSuccess}
        <Alert tone="success">{localeLoaded ? $_('admin.organizations.create.success', { default: 'Organization created successfully!' }) : 'Organization created successfully!'}</Alert>
    {:else}
        <form id="create-org-form" class="flex flex-col gap-5" onsubmit={handleCreateOrganization}>
            {#if createOrgError}<Alert tone="danger">{createOrgError}</Alert>{/if}

            <Field id="org_name" label={localeLoaded ? $_('admin.organizations.create.name', { default: 'Name' }) : 'Name'} required>
                <input type="text" id="org_name" name="org_name" class={inputClass} bind:value={newOrg.name} required />
            </Field>

            <Field
                id="org_slug"
                label={localeLoaded ? $_('admin.organizations.create.slug', { default: 'Slug' }) : 'Slug'}
                help="URL-friendly identifier (lowercase, numbers, hyphens only)"
                required
            >
                <input
                    type="text"
                    id="org_slug"
                    name="org_slug"
                    class="{inputClass} font-mono"
                    bind:value={newOrg.slug}
                    required
                    pattern="[a-z0-9-]+"
                    title="Only lowercase letters, numbers, and hyphens allowed"
                />
            </Field>

            <Field
                id="admin_user"
                label="Organization Admin (optional)"
                help="Pick a user from the system organization, or leave it empty and promote a member later from the organization's member list. System admins are not eligible: they stay in the system organization."
            >
                {#if isLoadingSystemUsers}
                    <p class="flex items-center gap-2 text-sm text-muted" role="status"><Spinner />Loading system users...</p>
                {:else if systemUsersError}
                    <p class="text-sm text-danger" role="alert">{systemUsersError}</p>
                {:else}
                    <select id="admin_user" name="admin_user_id" class={inputClass} bind:value={newOrg.admin_user_id}>
                        <option value={null}>No admin (assign later)</option>
                        {#each systemOrgUsers.filter(user => user.role !== 'admin') as user}
                            <option value={user.id}>{user.name} ({user.email}) - {user.role}</option>
                        {/each}
                    </select>
                {/if}
            </Field>

            <fieldset class="flex flex-col gap-2">
                <legend class="mb-1.5 text-sm font-semibold text-ink">Signup Configuration</legend>
                <div id="signup_config_section">
                    <label class="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" name="signup_enabled" bind:checked={newOrg.signup_enabled} class="rounded border-line text-accent focus:ring-accent" />
                        <span>Enable organization-specific signup</span>
                    </label>
                </div>
                {#if newOrg.signup_enabled}
                    <Field id="signup_key" label="Signup Key" help="Unique key for users to signup to this organization (8-64 characters)" required>
                        <input
                            type="text"
                            id="signup_key"
                            name="signup_key"
                            class="{inputClass} font-mono"
                            bind:value={newOrg.signup_key}
                            required={newOrg.signup_enabled}
                            pattern="[a-zA-Z0-9_-]+"
                            title="Only letters, numbers, hyphens, and underscores allowed"
                            minlength="8"
                            maxlength="64"
                        />
                    </Field>
                {/if}
            </fieldset>

            <div class="flex flex-col gap-1">
                <label class="flex items-center gap-2 text-sm text-ink">
                    <input type="checkbox" name="use_system_baseline" bind:checked={newOrg.use_system_baseline} class="rounded border-line text-accent focus:ring-accent" />
                    <span>Copy system organization configuration as baseline</span>
                </label>
                <p class="text-xs text-muted">Inherit providers and settings from the system organization</p>
            </div>

            <fieldset>
                <legend class="mb-1.5 text-sm font-semibold text-ink">{localeLoaded ? $_('admin.organizations.create.features', { default: 'Features' }) : 'Features'}</legend>
                <div class="flex flex-wrap gap-x-5 gap-y-2">
                    <label class="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" bind:checked={newOrg.config.features.rag_enabled} class="rounded border-line text-accent focus:ring-accent" />
                        <span>RAG Enabled</span>
                    </label>
                    <label class="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" bind:checked={newOrg.config.features.lti_publishing} class="rounded border-line text-accent focus:ring-accent" />
                        <span>LTI Publishing</span>
                    </label>
                    <label class="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" bind:checked={newOrg.config.features.signup_enabled} class="rounded border-line text-accent focus:ring-accent" />
                        <span>Signup Enabled</span>
                    </label>
                </div>
            </fieldset>

            <!-- Usage limits are not offered yet: the fields stay in the form, hidden, as before. -->
            <fieldset hidden>
                <legend>{localeLoaded ? $_('admin.organizations.create.limits', { default: 'Usage Limits' }) : 'Usage Limits'}</legend>
                <label for="tokens_per_month">Tokens/Month</label>
                <input type="number" id="tokens_per_month" bind:value={newOrg.config.limits.usage.tokens_per_month} min="0" />
                <label for="max_assistants">Max Assistants</label>
                <input type="number" id="max_assistants" bind:value={newOrg.config.limits.usage.max_assistants} min="1" />
                <label for="storage_gb">Storage (GB)</label>
                <input type="number" id="storage_gb" bind:value={newOrg.config.limits.usage.storage_gb} min="0" step="0.1" />
            </fieldset>
        </form>
    {/if}
</Dialog>
