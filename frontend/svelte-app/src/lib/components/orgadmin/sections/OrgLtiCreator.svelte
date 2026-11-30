<script>
    import { onMount } from 'svelte';
    import OrgCreatorCodes from '$lib/components/admin/OrgCreatorCodes.svelte';
    import LtiAccessSettings from '$lib/components/admin/LtiAccessSettings.svelte';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { _ } from '$lib/i18n';
    import { Alert, Badge, Button, Card, CopyField, Field, Icon, inputClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, orgParam, useTimeouts, checkClass } from '../orgAdminApi.js';
    import { loadingLine } from './sectionParts.svelte';

    /**
     * How educators reach LAMB Creator from the LMS: LTI 1.3, the LTI 1.1 creator key, and creator codes.
     * @type {{ org: string, dashboardData: any }}
     */
    let { org, dashboardData } = $props();

    const later = useTimeouts();

    // LTI Creator settings state
    /** @type {any} */
    let ltiCreatorSettings = $state({
        has_key: false,
        oauth_consumer_key: '',
        enabled: false,
        launch_url: '',
        created_at: null
    });
    /** @type {any} */
    let newLtiCreatorSettings = $state({
        oauth_consumer_key: '',
        oauth_consumer_secret: '',
        enabled: true
    });
    let isLoadingLtiCreatorSettings = $state(false);
    /** @type {string | null} */
    let ltiCreatorSettingsError = $state(null);
    let ltiCreatorSettingsSuccess = $state(false);
    let showLtiCreatorSecret = $state(false);
    
    // Dirty tracking for LTI Creator settings
    let ltiCreatorSettingsDirty = $derived.by(() => {
        if (!ltiCreatorSettings.has_key) {
            // For new keys, dirty if either field has content
            return !!(newLtiCreatorSettings.oauth_consumer_key || newLtiCreatorSettings.oauth_consumer_secret);
        }
        // For existing keys, dirty if key changed, secret entered, or enabled toggled
        return (
            newLtiCreatorSettings.oauth_consumer_key !== (ltiCreatorSettings.oauth_consumer_key || '') ||
            newLtiCreatorSettings.oauth_consumer_secret !== '' ||
            newLtiCreatorSettings.enabled !== (ltiCreatorSettings.enabled ?? true)
        );
    });
    let showDeleteLtiKeyModal = $state(false);

    // LTI Creator Settings functions
    async function fetchLtiCreatorSettings() {
        if (isLoadingLtiCreatorSettings) return;
        isLoadingLtiCreatorSettings = true;
        ltiCreatorSettingsError = null;
        ltiCreatorSettingsSuccess = false;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const params = orgParam(org);
            const response = await axios.get(getApiUrl(`/org-admin/settings/lti-creator${params}`), {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            ltiCreatorSettings = response.data;
            
            // Initialize edit form
            newLtiCreatorSettings = {
                oauth_consumer_key: ltiCreatorSettings.oauth_consumer_key || '',
                oauth_consumer_secret: '', // Never populate with actual secret
                enabled: ltiCreatorSettings.enabled ?? true
            };
        } catch (err) {
            console.error('Error fetching LTI creator settings:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                ltiCreatorSettingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                ltiCreatorSettingsError = err.message;
            } else {
                ltiCreatorSettingsError = 'Failed to fetch LTI creator settings.';
            }
        } finally {
            isLoadingLtiCreatorSettings = false;
        }
    }

    async function saveLtiCreatorSettings() {
        ltiCreatorSettingsError = null;
        ltiCreatorSettingsSuccess = false;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            // Validation
            if (!ltiCreatorSettings.has_key) {
                // Creating new key - require both key and secret
                if (!newLtiCreatorSettings.oauth_consumer_key || !newLtiCreatorSettings.oauth_consumer_secret) {
                    ltiCreatorSettingsError = 'Both Consumer Key and Consumer Secret are required to create a new LTI key.';
                    return;
                }
            }

            const params = orgParam(org);
            const payload = {
                oauth_consumer_key: newLtiCreatorSettings.oauth_consumer_key || undefined,
                oauth_consumer_secret: newLtiCreatorSettings.oauth_consumer_secret || undefined,
                enabled: newLtiCreatorSettings.enabled
            };

            await axios.put(getApiUrl(`/org-admin/settings/lti-creator${params}`), payload, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            // Refresh settings
            await fetchLtiCreatorSettings();
            
            // Show success message
            ltiCreatorSettingsSuccess = true;
            
            // Clear secret field after save
            newLtiCreatorSettings.oauth_consumer_secret = '';
            
            // Clear success message after 3 seconds
            later(() => {
                ltiCreatorSettingsSuccess = false;
            }, 3000);

        } catch (err) {
            console.error('Error saving LTI creator settings:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                ltiCreatorSettingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                ltiCreatorSettingsError = err.message;
            } else {
                ltiCreatorSettingsError = 'Failed to save LTI creator settings.';
            }
        }
    }

    async function deleteLtiCreatorSettings() {
        ltiCreatorSettingsError = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const params = orgParam(org);
            await axios.delete(getApiUrl(`/org-admin/settings/lti-creator${params}`), {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            // Refresh settings
            await fetchLtiCreatorSettings();
            
            // Reset form
            newLtiCreatorSettings = {
                oauth_consumer_key: '',
                oauth_consumer_secret: '',
                enabled: true
            };

        } catch (err) {
            console.error('Error deleting LTI creator settings:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                ltiCreatorSettingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                ltiCreatorSettingsError = err.message;
            } else {
                ltiCreatorSettingsError = 'Failed to delete LTI creator settings.';
            }
        }
    }

    onMount(() => {
        fetchLtiCreatorSettings();
    });
</script>

{#key org}<LtiAccessSettings org={org} />{/key}

<Card title="LTI Creator Access" class="max-w-3xl">
    {#snippet aside()}
        {#if !isLoadingLtiCreatorSettings && ltiCreatorSettings.has_key}
            <Badge tone={ltiCreatorSettings.enabled ? 'success' : 'neutral'} dot>{ltiCreatorSettings.enabled ? 'Enabled' : 'Disabled'}</Badge>
        {/if}
    {/snippet}
    <p class="-mt-2 mb-4 text-sm text-muted">Configure LTI-based login for the Creator Interface. This allows educators to access LAMB directly from their LMS (e.g., Moodle) without needing separate credentials.</p>

    {#if isLoadingLtiCreatorSettings}
        {@render loadingLine('Loading LTI settings...')}
    {:else}
        <div class="flex flex-col gap-4">
            {#if ltiCreatorSettingsError}
                <Alert tone="danger" title="Error:">{ltiCreatorSettingsError}</Alert>
            {/if}
            {#if ltiCreatorSettingsSuccess}
                <Alert tone="success" title="Success!">LTI creator settings saved successfully.</Alert>
            {/if}

            {#if ltiCreatorSettings.has_key}
                <div class="grid gap-3 sm:grid-cols-2">
                    <CopyField label="Consumer Key" value={ltiCreatorSettings.oauth_consumer_key} />
                    {#if ltiCreatorSettings.launch_url}
                        <CopyField label="Launch URL" value={ltiCreatorSettings.launch_url} />
                    {/if}
                </div>
                <label for="lti-creator-enabled" class="flex items-center gap-2 text-sm text-ink">
                    <input id="lti-creator-enabled" type="checkbox" bind:checked={newLtiCreatorSettings.enabled} class={checkClass} />
                    Enable LTI Creator Access
                </label>
            {:else}
                <p class="text-sm text-muted">No LTI creator key configured yet.</p>
            {/if}

            <Field id="lti-consumer-key" label="OAuth Consumer Key" help={`Must be unique across all organizations. Recommended format: ${dashboardData?.organization?.slug || 'orgslug'}_creator`}>
                <input
                    id="lti-consumer-key"
                    type="text"
                    autocomplete="off"
                    bind:value={newLtiCreatorSettings.oauth_consumer_key}
                    placeholder="e.g., myorg_creator"
                    class={inputClass}
                />
            </Field>

            <Field id="lti-consumer-secret" label="OAuth Consumer Secret" help="Use a secure, random string. This will be used to sign LTI requests.">
                <div class="flex items-center gap-2">
                    <input
                        id="lti-consumer-secret"
                        type={showLtiCreatorSecret && newLtiCreatorSettings.oauth_consumer_secret ? 'text' : 'password'}
                        autocomplete="new-password"
                        bind:value={newLtiCreatorSettings.oauth_consumer_secret}
                        placeholder={ltiCreatorSettings.has_key ? '••••••••  (leave blank to keep current)' : 'Enter a strong secret key'}
                        class="{inputClass} min-w-0 flex-1"
                    />
                    {#if newLtiCreatorSettings.oauth_consumer_secret}
                        <Button variant="ghost" iconOnly aria-label={$_('orgAdmin.lti.toggleSecret', { default: 'Show or hide the secret' })} aria-pressed={showLtiCreatorSecret} onclick={() => showLtiCreatorSecret = !showLtiCreatorSecret}>
                            <Icon name="eye" size={16} />
                        </Button>
                    {/if}
                </div>
            </Field>

            <details class="rounded-lg border border-line">
                <summary class="cursor-pointer px-4 py-2.5 text-sm font-semibold text-ink">Setting up LTI in your LMS</summary>
                <ol class="flex list-decimal flex-col gap-1 border-t border-line py-3 pr-4 pl-9 text-sm text-muted">
                    <li>In your LMS, create a new External Tool (LTI 1.1)</li>
                    <li>Set the <strong class="text-ink">Launch URL</strong> to: <code class="font-mono text-xs break-all text-ink">{ltiCreatorSettings.launch_url || '/lamb/v1/lti_creator/launch'}</code></li>
                    <li>Enter the <strong class="text-ink">Consumer Key</strong> and <strong class="text-ink">Consumer Secret</strong> from above</li>
                    <li>Users who access via LTI will automatically get creator accounts</li>
                </ol>
            </details>

            <div class="flex flex-wrap items-center justify-between gap-2">
                <Button onclick={saveLtiCreatorSettings} disabled={!ltiCreatorSettingsDirty}>
                    {ltiCreatorSettings.has_key ? 'Update LTI Settings' : 'Create LTI Key'}
                </Button>
                {#if ltiCreatorSettings.has_key}
                    <Button onclick={() => { showDeleteLtiKeyModal = true; }}>Delete LTI Key</Button>
                {/if}
            </div>

            <p class="text-xs text-muted">
                <strong>Note:</strong> LTI creator users cannot change their passwords (they authenticate via LTI).
                They are identified by their LMS user ID and can access LAMB from any LTI instance on their LMS.
                LTI creator users can be promoted to organization admin by a system administrator.
            </p>
        </div>
    {/if}
</Card>

{#key org}<OrgCreatorCodes org={org} />{/key}

<!-- Delete LTI creator key -->
<ConfirmationModal
    bind:isOpen={showDeleteLtiKeyModal}
    title="Delete LTI Key"
    message={$_('orgAdmin.lti.deleteConfirm', { default: 'Delete the LTI creator key of this organization? Educators will no longer be able to open LAMB Creator from the LMS with it.' })}
    confirmText={$_('common.delete', { default: 'Delete' })}
    variant="danger"
    onconfirm={async () => {
        showDeleteLtiKeyModal = false;
        await deleteLtiCreatorSettings();
    }}
    oncancel={() => { showDeleteLtiKeyModal = false; }}
/>
