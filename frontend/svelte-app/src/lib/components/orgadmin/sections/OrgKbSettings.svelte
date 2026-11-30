<script>
    import { onMount } from 'svelte';
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import { Alert, Button, Card, Dialog, Field, Spinner, inputClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, orgParam, useTimeouts, checkClass } from '../orgAdminApi.js';

    /**
     * The Knowledge Base server of an organization, and its embeddings key.
     * @type {{ org: string }}
     */
    let { org } = $props();

    const later = useTimeouts();

    // KB settings state
    /** @type {any} */
    let kbSettings = $state({
        url: '',
        api_key_set: false,
        embedding_model: '',
        collection_defaults: {}
    });
    /** @type {any} */
    let newKbSettings = $state({
        url: '',
        api_key: '',
        embedding_model: '',
        embedding_api_key: '',
        collection_defaults: {
            chunk_size: 1000,
            chunk_overlap: 200
        }
    });
    let isLoadingKbSettings = $state(false);
    /** @type {string | null} */
    let kbSettingsError = $state(null);
    let kbSettingsSuccess = $state(false);
    /** @type {any} */
    let kbTestResult = $state(null);
    let isTesting = $state(false);
    /** @type {boolean} */
    let showKbAdvanced = $state(false);
    /** @type {boolean} */
    let showKbApiKey = $state(false);
    /** @type {boolean} */
    let showEmbeddingApiKey = $state(false);
    
    // KB server embeddings config state
    /** @type {any} */
    let kbEmbeddingsConfig = $state({
        vendor: '',
        model: '',
        api_endpoint: '',
        apikey_configured: false,
        apikey_masked: '',
        config_source: 'env'
    });
    let isLoadingKbEmbeddingsConfig = $state(false);
    /** @type {string | null} */
    let kbEmbeddingsConfigError = $state(null);
    let isUpdatingKbEmbeddingsConfig = $state(false);
    let showApplyToAllKbConfirmation = $state(false);
    let isApplyingToAllKb = $state(false);
    /** @type {string | null} */
    let applyToAllKbResult = $state(null);
    let applyToAllKbChecked = $state(false);
    let embeddingApiKeyOriginal = $state('');
    let embeddingApiKeyDirty = $state(false);
    
    // Reset KB embeddings config modal state
    let showResetKbConfigModal = $state(false);

    // KB Settings functions
    async function fetchKbSettings() {
        isLoadingKbSettings = true;
        kbSettingsError = null;
        kbSettingsSuccess = false;
        kbTestResult = null;
        
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const params = orgParam(org);
            const response = await axios.get(getApiUrl(`/org-admin/settings/kb${params}`), {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            kbSettings = response.data;
            newKbSettings = {
                url: kbSettings.url || '',
                api_key: '', // Never populate with actual key
                embedding_model: kbSettings.embedding_model || '',
                embedding_api_key: '', // Will be populated from KB server config
                collection_defaults: kbSettings.collection_defaults || {
                    chunk_size: 1000,
                    chunk_overlap: 200
                }
            };
            
            // Fetch embeddings config from KB server
            await fetchKbEmbeddingsConfig();
        } catch (err) {
            console.error('Error fetching KB settings:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                kbSettingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                kbSettingsError = err.message;
            } else {
                kbSettingsError = 'Failed to fetch KB settings.';
            }
        } finally {
            isLoadingKbSettings = false;
        }
    }

    async function testKbConnection() {
        isTesting = true;
        kbTestResult = null;
        
        if (!newKbSettings.url) {
            kbTestResult = {
                success: false,
                message: 'Please enter a KB server URL'
            };
            isTesting = false;
            return;
        }
        
        // Use existing API key if not changed (allow testing current config)
        const apiKeyToTest = newKbSettings.api_key || 'USE_EXISTING';
        
        if (apiKeyToTest === 'USE_EXISTING' && !kbSettings.api_key_set) {
            kbTestResult = {
                success: false,
                message: 'Please enter an API key or configure one first'
            };
            isTesting = false;
            return;
        }
        
        try {
            const token = getAuthToken();
            const params = orgParam(org);
            const response = await axios.post(
                getApiUrl(`/org-admin/settings/kb/test${params}`),
                {
                    url: newKbSettings.url,
                    api_key: apiKeyToTest
                },
                {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            
            kbTestResult = response.data;
        } catch (err) {
            console.error('Error testing KB connection:', err);
            if (axios.isAxiosError(err) && err.response?.data) {
                kbTestResult = err.response.data;
            } else {
                kbTestResult = {
                    success: false,
                    message: err instanceof Error ? err.message : 'Test failed'
                };
            }
        } finally {
            isTesting = false;
        }
    }

    async function updateKbSettings() {
        kbSettingsError = null;
        kbSettingsSuccess = false;
        kbTestResult = null;
        
        // Test connection first (mandatory)
        await testKbConnection();
        
        if (!kbTestResult || !kbTestResult.success) {
            kbSettingsError = 'Connection test failed. Please fix configuration before saving.';
            return;
        }
        
        try {
            const token = getAuthToken();
            const params = orgParam(org);
            
            const payload = {
                url: newKbSettings.url,
                embedding_model: newKbSettings.embedding_model || null,
                collection_defaults: newKbSettings.collection_defaults || null
            };
            
            // Only include API key if it was changed
            if (newKbSettings.api_key) {
                payload.api_key = newKbSettings.api_key;
            }
            
            await axios.put(
                getApiUrl(`/org-admin/settings/kb${params}`),
                payload,
                {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                }
            );
            
            kbSettingsSuccess = true;
            
            // Preserve the API key that was just saved (if any) before reloading
            const savedApiKey = newKbSettings.api_key;
            
            // Reload to refresh api_key_set status
            await fetchKbSettings();
            
            // If we just saved an API key, preserve it in the form (user can see what they entered)
            // Note: We don't show the actual saved key from server (security), but preserve what user typed
            if (savedApiKey) {
                newKbSettings.api_key = savedApiKey;
                showKbApiKey = true; // Auto-show the key they just entered
            }
        } catch (err) {
            console.error('Error updating KB settings:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                kbSettingsError = err.response.data.detail;
            } else if (err instanceof Error) {
                kbSettingsError = err.message;
            } else {
                kbSettingsError = 'Failed to update KB settings.';
            }
        }
    }

    /**
     * Fetch the current embeddings configuration from the KB server
     */
    async function fetchKbEmbeddingsConfig() {
        isLoadingKbEmbeddingsConfig = true;
        kbEmbeddingsConfigError = null;

        try {
            if (!kbSettings.url) {
                kbEmbeddingsConfig = {
                    vendor: '',
                    model: '',
                    api_endpoint: '',
                    apikey_configured: false,
                    apikey_masked: '',
                    config_source: 'env'
                };
                return;
            }

            // Use LAMB backend proxy endpoint instead of calling KB server directly
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found');
            }

            const params = orgParam(org);
            const response = await axios.get(getApiUrl(`/org-admin/settings/kb/embeddings-config${params}`), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            kbEmbeddingsConfig = response.data;

            // Initialize embedding API key form field with masked key if configured
            if (kbEmbeddingsConfig.apikey_configured && kbEmbeddingsConfig.apikey_masked) {
                // Store the masked key for display purposes and dirty tracking
                newKbSettings.embedding_api_key = kbEmbeddingsConfig.apikey_masked;
                embeddingApiKeyOriginal = kbEmbeddingsConfig.apikey_masked;
            } else {
                // No key configured
                newKbSettings.embedding_api_key = '';
                embeddingApiKeyOriginal = '';
            }
            
            // Reset dirty state and checkbox when loading fresh config
            embeddingApiKeyDirty = false;
            applyToAllKbChecked = false;

        } catch (err) {
            console.error('Error fetching KB embeddings config:', err);
            // Don't show error to user - this is optional configuration
            kbEmbeddingsConfigError = null;
            kbEmbeddingsConfig = {
                vendor: '',
                model: '',
                api_endpoint: '',
                apikey_configured: false,
                apikey_masked: '',
                config_source: 'env'
            };
        } finally {
            isLoadingKbEmbeddingsConfig = false;
        }
    }

    /**
     * Update the embeddings configuration on the KB server
     */
    /**
     * Update the embeddings configuration on the KB server.
     * @param {{ applyToAll?: boolean }} [options]
     */
    async function updateKbEmbeddingsConfig({ applyToAll = false } = {}) {
        kbEmbeddingsConfigError = null;
        isUpdatingKbEmbeddingsConfig = true;

        try {
            if (!newKbSettings.url && !kbSettings.url) {
                throw new Error('KB server URL is not configured');
            }

            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            // Build payload with only provided fields
            /** @type {any} */
            const payload = {};

            if (newKbSettings.embedding_api_key &&
                newKbSettings.embedding_api_key !== kbEmbeddingsConfig.apikey_masked) {
                payload.apikey = newKbSettings.embedding_api_key;

                // Add flag to apply to all KB collections only after explicit confirmation
                if (applyToAll) {
                    payload.apply_to_all_kb = true;
                }
            }

            // Add other fields from current config to preserve them
            if (kbEmbeddingsConfig.vendor) {
                payload.vendor = kbEmbeddingsConfig.vendor;
            }
            if (kbEmbeddingsConfig.model) {
                payload.model = kbEmbeddingsConfig.model;
            }
            if (kbEmbeddingsConfig.api_endpoint) {
                payload.api_endpoint = kbEmbeddingsConfig.api_endpoint;
            }

            // Use LAMB backend proxy endpoint instead of calling KB server directly
            const params = orgParam(org);
            const response = await axios.put(
                getApiUrl(`/org-admin/settings/kb/embeddings-config${params}`),
                payload,
                {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            // Refresh the config to get updated state
            await fetchKbEmbeddingsConfig();

            // Capture bulk update result for UI display
            if (response.data?.bulk_update) {
                const bulk = response.data.bulk_update;
                applyToAllKbResult = `Updated ${bulk.updated} of ${bulk.total} collections`;
            } else {
                applyToAllKbResult = null;
            }

            // Show success message
            kbSettingsSuccess = true;

            // Reset apply-to-all checkbox after a successful save
            applyToAllKbChecked = false;

            // Clear success message after 3 seconds
            later(() => {
                kbSettingsSuccess = false;
            }, 3000);

        } catch (err) {
            console.error('Error updating KB embeddings config:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                kbEmbeddingsConfigError = err.response.data.detail;
            } else if (err instanceof Error) {
                kbEmbeddingsConfigError = err.message;
            } else {
                kbEmbeddingsConfigError = 'Failed to update embeddings configuration. Make sure the KB server is accessible.';
            }
        } finally {
            isUpdatingKbEmbeddingsConfig = false;
        }
    }

    async function saveKbEmbeddingsConfig() {
        // If user requested a bulk update, require explicit confirmation.
        if (applyToAllKbChecked && embeddingApiKeyDirty) {
            showApplyToAllKbConfirmation = true;
            return;
        }

        await updateKbEmbeddingsConfig({ applyToAll: false });
    }

    async function confirmApplyToAllKb() {
        showApplyToAllKbConfirmation = false;
        isApplyingToAllKb = true;
        try {
            await updateKbEmbeddingsConfig({ applyToAll: true });
        } finally {
            isApplyingToAllKb = false;
        }
    }

    function cancelApplyToAllKb() {
        showApplyToAllKbConfirmation = false;
    }

    onMount(() => {
        fetchKbSettings();
    });
</script>

<Card title="Knowledge Base Server" class="max-w-3xl">
    <p class="-mt-2 mb-4 text-sm text-muted">Configure the Knowledge Base server connection for RAG (Retrieval-Augmented Generation) functionality. Connection will be tested before saving.</p>

    <div class="flex flex-col gap-4">
        {#if kbSettingsError}
            <Alert tone="danger" title="Error:">{kbSettingsError}</Alert>
        {/if}
        {#if kbSettingsSuccess}
            <Alert tone="success" title="Success!">KB server settings updated successfully.</Alert>
        {/if}
        {#if kbTestResult}
            <Alert tone={kbTestResult.success ? 'success' : 'danger'} title={kbTestResult.success ? 'Success' : 'Failed'}>
                {kbTestResult.message}
                {#if kbTestResult.success && kbTestResult.version}
                    <span class="block">Server Version: {kbTestResult.version}</span>
                {/if}
            </Alert>
        {/if}

        <Field id="kb-url" label="KB Server URL" required help="URL of the Knowledge Base server (e.g., http://kb:9090 or http://192.168.1.100:9090)">
            <input type="text" id="kb-url" bind:value={newKbSettings.url} class={inputClass} placeholder="http://kb:9090" required oninput={() => kbTestResult = null} />
        </Field>

        <Field
            id="kb-api-key"
            label="API Key"
            help={kbSettings.api_key_set
                ? `API key is currently set. ${showKbApiKey ? 'You can view it above.' : 'Click "Show API Key" to view or leave empty to keep existing.'}`
                : 'Enter the API key for KB server authentication.'}
        >
            <div class="flex flex-wrap items-center gap-2">
                <input
                    type={showKbApiKey ? 'text' : 'password'}
                    id="kb-api-key"
                    bind:value={newKbSettings.api_key}
                    class="{inputClass} min-w-0 flex-1"
                    placeholder={kbSettings.api_key_set ? '••••••••••••••••' : 'Enter API key'}
                    oninput={() => {
                        kbTestResult = null;
                        // Auto-show API key when user starts typing
                        if (newKbSettings.api_key && !showKbApiKey) {
                            showKbApiKey = true;
                        }
                    }}
                />
                {#if kbSettings.api_key_set || newKbSettings.api_key}
                    <Button variant="ghost" onclick={() => showKbApiKey = !showKbApiKey}>{showKbApiKey ? 'Hide' : 'Show'} API Key</Button>
                {/if}
            </div>
        </Field>

        <details id="show-kb-advanced" bind:open={showKbAdvanced} class="rounded-lg border border-line">
            <summary class="cursor-pointer px-4 py-2.5 text-sm font-semibold text-ink">Show advanced options</summary>
            <div class="flex flex-col gap-4 border-t border-line px-4 py-4">
                <Field
                    id="kb-embedding-api-key"
                    label="Embedding API Key (Optional)"
                    help={kbEmbeddingsConfig.apikey_configured
                        ? `API key is currently set on KB server (${kbEmbeddingsConfig.config_source === 'file' ? 'persisted config' : 'from env vars'}). ${showEmbeddingApiKey ? 'You can view it above.' : 'Click "Show API Key" to view or leave empty to keep existing.'}`
                        : 'Enter the API key for embeddings service (e.g., OpenAI). This will be set on the KB server.'}
                >
                    {#if !kbSettings.url}
                        <p class="text-xs text-muted"><strong class="text-ink">KB Server Connection Required.</strong> Before setting an embedding API key, you must first configure and save the KB Server URL and API Key above, then click "Update KB Settings".</p>
                    {/if}
                    <div class="flex flex-wrap items-center gap-2">
                        <input
                            type={showEmbeddingApiKey ? 'text' : 'password'}
                            id="kb-embedding-api-key"
                            bind:value={newKbSettings.embedding_api_key}
                            class="{inputClass} min-w-0 flex-1"
                            placeholder={kbEmbeddingsConfig.apikey_configured ? '••••••••••••••••••••••••••••' : 'Enter embedding API key'}
                            disabled={!kbSettings.url}
                            oninput={() => {
                                kbTestResult = null;
                                // Auto-show API key when user starts typing
                                if (newKbSettings.embedding_api_key && !showEmbeddingApiKey) {
                                    showEmbeddingApiKey = true;
                                }
                                // Track if field is dirty (different from original)
                                embeddingApiKeyDirty = newKbSettings.embedding_api_key !== embeddingApiKeyOriginal;
                            }}
                        />
                        {#if kbEmbeddingsConfig.apikey_configured || newKbSettings.embedding_api_key}
                            <Button variant="ghost" onclick={() => showEmbeddingApiKey = !showEmbeddingApiKey}>{showEmbeddingApiKey ? 'Hide' : 'Show'} API Key</Button>
                        {/if}
                    </div>
                </Field>

                {#if embeddingApiKeyDirty}
                    <div>
                        <label for="apply-to-all-kb" class="flex items-start gap-2 text-sm font-semibold text-ink">
                            <input id="apply-to-all-kb" type="checkbox" bind:checked={applyToAllKbChecked} class="{checkClass} mt-0.5" />
                            Apply this key to all existing knowledge bases in this organization
                        </label>
                        <p class="mt-1 pl-6 text-xs text-warn">This will update the embedding API key for all knowledge base collections. Use this when rotating API keys.</p>
                    </div>
                {/if}

                <div class="flex flex-wrap items-center gap-2">
                    <Button
                        size="sm"
                        onclick={saveKbEmbeddingsConfig}
                        disabled={isUpdatingKbEmbeddingsConfig || !newKbSettings.embedding_api_key || !kbSettings.url}
                        title={!kbSettings.url ? 'Please save KB Server connection first' : !newKbSettings.embedding_api_key ? 'Please enter an API key' : 'Save embedding API key to KB server'}
                    >
                        {#if isUpdatingKbEmbeddingsConfig}<Spinner size={14} />Saving...{:else}Save to KB Server{/if}
                    </Button>
                    {#if kbEmbeddingsConfig.config_source === 'file'}
                        <Button size="sm" variant="ghost" onclick={() => { showResetKbConfigModal = true; }}>Reset to Env</Button>
                    {/if}
                </div>
                {#if kbEmbeddingsConfigError}
                    <p class="text-sm text-danger" role="alert">{kbEmbeddingsConfigError}</p>
                {/if}
                {#if applyToAllKbResult}
                    <p class="text-sm text-success" role="status">{applyToAllKbResult}</p>
                {/if}

                <Field id="kb-embedding-model" label="Embedding Model (Optional)" help="Default embedding model for new collections (leave empty for KB server default)">
                    <input type="text" id="kb-embedding-model" bind:value={newKbSettings.embedding_model} class={inputClass} placeholder="all-MiniLM-L6-v2" />
                </Field>

                <fieldset>
                    <legend class="text-sm font-semibold text-ink">Collection Defaults (Optional)</legend>
                    <div class="mt-2 grid gap-4 sm:grid-cols-2">
                        <Field id="kb-chunk-size" label="Chunk Size">
                            <input type="number" id="kb-chunk-size" bind:value={newKbSettings.collection_defaults.chunk_size} class={inputClass} min="100" max="5000" />
                        </Field>
                        <Field id="kb-chunk-overlap" label="Chunk Overlap">
                            <input type="number" id="kb-chunk-overlap" bind:value={newKbSettings.collection_defaults.chunk_overlap} class={inputClass} min="0" max="1000" />
                        </Field>
                    </div>
                    <p class="mt-1.5 text-xs text-muted">Default chunking parameters for new collections</p>
                </fieldset>
            </div>
        </details>

        <div class="flex flex-wrap gap-2">
            <Button onclick={testKbConnection} disabled={isTesting || !newKbSettings.url}>
                {#if isTesting}<Spinner size={14} />Testing...{:else}Test Connection{/if}
            </Button>
            <Button onclick={updateKbSettings} disabled={isTesting || !newKbSettings.url}>Update KB Settings</Button>
        </div>

        <p class="text-xs text-muted">You can test the current configuration by clicking "Test Connection" without entering a new API key. Connection will be tested automatically before saving. Changes will not be saved if the test fails.</p>
    </div>
</Card>

<!-- Apply Embedding Key To All KBs Confirmation -->
<Dialog
    open={showApplyToAllKbConfirmation}
    title="Apply embedding API key to all knowledge bases?"
    onclose={cancelApplyToAllKb}
    busy={isApplyingToAllKb || isUpdatingKbEmbeddingsConfig}
    id="apply-embedding-key"
>
    <p>This will update the embedding API key for <strong>all existing KB collections</strong> in this organization.</p>
    <p class="mt-2 text-muted">Use this when rotating keys. Model/vendor/endpoint are unchanged — only the key is updated.</p>
    {#snippet footer()}
        <Button onclick={cancelApplyToAllKb} disabled={isApplyingToAllKb || isUpdatingKbEmbeddingsConfig}>Cancel</Button>
        <Button variant="primary" onclick={confirmApplyToAllKb} disabled={isApplyingToAllKb || isUpdatingKbEmbeddingsConfig}>
            {isApplyingToAllKb ? 'Applying...' : 'Apply to All KBs'}
        </Button>
    {/snippet}
</Dialog>

<!-- Reset KB Embeddings Config Modal -->
<ConfirmationModal
    bind:isOpen={showResetKbConfigModal}
    title="Reset KB Configuration"
    message="Reset to environment variables? This will remove the persisted configuration and use the defaults from your environment settings."
    confirmText="Reset"
    variant="warning"
    onconfirm={async () => {
        await updateKbEmbeddingsConfig();
        showResetKbConfigModal = false;
    }}
    oncancel={() => { showResetKbConfigModal = false; }}
/>
