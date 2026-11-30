<script>
    import { onMount, onDestroy } from 'svelte';
    import OrgApiAccessSettings from '$lib/components/admin/OrgApiAccessSettings.svelte';
    import { Alert, Button, Card, Field, inputClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, useTimeouts, checkClass } from '../orgAdminApi.js';
    import { loadingLine } from './sectionParts.svelte';

    /**
     * General settings of an organization: signup, and access to the API.
     * @type {{ org: string }}
     */
    let { org } = $props();

    // Track mount status so async fetches that resolve after the user
    // navigates away don't write state to a destroyed component. (#353, M4)
    let isMounted = true;
    onDestroy(() => {
        isMounted = false;
    });
    const later = useTimeouts();

    // Settings state
    /** @type {any} */
    let signupSettings = $state({
        signup_enabled: false,
        signup_key: '',
        signup_key_masked: false
    });
    let isLoadingSettings = $state(false);
    /** @type {string | null} */
    let settingsError = $state(null);
    
    // Signup settings specific errors and success
    /** @type {string | null} */
    let signupSettingsError = $state(null);
    let signupSettingsSuccess = $state(false);

    // New settings for editing
    /** @type {any} */
    let newSignupSettings = $state({
        signup_enabled: false,
        signup_key: ''
    });

    /**
     * Validate signup key format
     * @param {string} signupKey - The signup key to validate
     * @returns {{ valid: boolean, error: string | null }} Validation result
     */
    function validateSignupKey(signupKey) {
        if (!signupKey || signupKey.trim().length === 0) {
            return { valid: false, error: 'Signup key is required when signup is enabled' };
        }
        
        const trimmedKey = signupKey.trim();
        
        // Check minimum length
        if (trimmedKey.length < 8) {
            return { valid: false, error: 'Signup key must be at least 8 characters long' };
        }
        
        // Check maximum length
        if (trimmedKey.length > 64) {
            return { valid: false, error: 'Signup key must be no more than 64 characters long' };
        }
        
        // Check allowed characters (alphanumeric, hyphens, underscores)
        if (!/^[a-zA-Z0-9_-]+$/.test(trimmedKey)) {
            return { valid: false, error: 'Signup key can only contain letters, numbers, hyphens, and underscores' };
        }
        
        // Check that it doesn't start or end with hyphen or underscore
        if (trimmedKey.startsWith('-') || trimmedKey.startsWith('_') || 
            trimmedKey.endsWith('-') || trimmedKey.endsWith('_')) {
            return { valid: false, error: 'Signup key cannot start or end with a hyphen or underscore' };
        }
        
        return { valid: true, error: null };
    }
    
    async function fetchSettings() {
        if (isLoadingSettings) {
            console.log("Already loading settings, skipping duplicate request");
            return;
        }

        console.log("Fetching organization settings...");
        isLoadingSettings = true;
        settingsError = null;

        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            // Fetch signup settings (for General tab)
            const signupUrl = org 
                ? getApiUrl(`/org-admin/settings/signup?org=${org}`)
                : getApiUrl('/org-admin/settings/signup');
            const signupResponse = await axios.get(signupUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!isMounted) return;
            signupSettings = signupResponse.data;

            // Initialize signup edit form
            newSignupSettings = {
                signup_enabled: signupSettings.signup_enabled,
                signup_key: signupSettings.signup_key || ''
            };

            // Don't fetch dashboard data on initial settings load
            // It will be loaded when needed (contains slow API tests)

        } catch (err) {
            if (!isMounted) return;
            if (err instanceof Error && err.message.startsWith('Session expired')) return;
            console.error('Error fetching settings:', err);
            if (axios.isAxiosError(err) && err.response?.status === 403) {
                settingsError = 'Access denied. Organization admin privileges required.';
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                settingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                settingsError = err.message;
            } else {
                settingsError = 'An unknown error occurred while fetching settings.';
            }
        } finally {
            if (isMounted) isLoadingSettings = false;
        }
    }

    async function updateSignupSettings() {
        // Reset error and success states
        signupSettingsError = null;
        signupSettingsSuccess = false;
        
        try {
            // Validate signup key if signup is enabled
            if (newSignupSettings.signup_enabled) {
                const validation = validateSignupKey(newSignupSettings.signup_key);
                if (!validation.valid) {
                    signupSettingsError = validation.error;
                    return;
                }
            }
            
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const signupUrl = org 
                ? getApiUrl(`/org-admin/settings/signup?org=${org}`)
                : getApiUrl('/org-admin/settings/signup');

            await axios.put(signupUrl, newSignupSettings, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            // Refresh settings
            await fetchSettings();
            
            // Show success message
            signupSettingsSuccess = true;
            
            // Clear success message after 3 seconds
            later(() => {
                signupSettingsSuccess = false;
            }, 3000);

        } catch (err) {
            console.error('Error updating signup settings:', err);
            
            // Display user-friendly error message
            if (axios.isAxiosError(err)) {
                if (err.response?.data?.detail) {
                    signupSettingsError = err.response.data.detail;
                } else if (err.response?.status === 400) {
                    signupSettingsError = 'Invalid signup settings. Please check your input.';
                } else if (err.response?.status === 403) {
                    signupSettingsError = 'Access denied. Organization admin privileges required.';
                } else {
                    signupSettingsError = 'Failed to update signup settings. Please try again.';
                }
            } else if (err instanceof Error) {
                signupSettingsError = err.message;
            } else {
                signupSettingsError = 'An unknown error occurred while updating signup settings.';
            }
        }
    }

    onMount(() => {
        fetchSettings();
    });
</script>

{#if settingsError}
    <Alert tone="danger">{settingsError}</Alert>
{/if}

{#if isLoadingSettings}
    {@render loadingLine('Loading settings...')}
{:else}
    <Card title="Signup Settings" class="max-w-3xl">
        <div class="flex flex-col gap-4">
            {#if signupSettingsError}
                <Alert tone="danger" title="Error:">{signupSettingsError}</Alert>
            {/if}
            {#if signupSettingsSuccess}
                <Alert tone="success" title="Success!">Signup settings updated successfully.</Alert>
            {/if}

            <label for="signup-enabled" class="flex items-center gap-2 text-sm text-ink">
                <input id="signup-enabled" type="checkbox" bind:checked={newSignupSettings.signup_enabled} class={checkClass} />
                Enable organization-specific signup
            </label>

            {#if newSignupSettings.signup_enabled}
                <Field id="signup-key" label="Signup Key" required help="Unique key for users to signup to this organization (8-64 characters, letters, numbers, hyphens, and underscores only)">
                    <input
                        type="text"
                        id="signup-key"
                        bind:value={newSignupSettings.signup_key}
                        class={inputClass}
                        placeholder="Enter unique signup key"
                        required={newSignupSettings.signup_enabled}
                        pattern="[a-zA-Z0-9_-]+"
                        minlength="8"
                        maxlength="64"
                        title="Signup key must be 8-64 characters long and can only contain letters, numbers, hyphens, and underscores. Cannot start or end with hyphens or underscores."
                    />
                </Field>
            {/if}

            <div><Button onclick={updateSignupSettings}>Update Signup Settings</Button></div>
        </div>
    </Card>
    <OrgApiAccessSettings orgSlug={org} />
{/if}
