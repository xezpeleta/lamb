<script>
    import { onMount } from 'svelte';
    import AgentSettings from '$lib/components/aac/AgentSettings.svelte';
    import { _ } from '$lib/i18n';
    import { Alert, Badge, Button, Card, Dialog, EmptyState, Field, Icon, inputClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken, checkClass, statusTone } from '../orgAdminApi.js';
    import { loadingLine, modelChips } from './sectionParts.svelte';

    /**
     * Providers, keys and models of an organization. The status of the providers comes with the
     * dashboard data of the page; `onRefreshDashboard` reads it again after a save.
     * @type {{ org: string, dashboardData: any, isLoadingDashboard: boolean, onRefreshDashboard: () => Promise<void> }}
     */
    let { org, dashboardData, isLoadingDashboard, onRefreshDashboard } = $props();

    /** @type {any} */
    let apiSettings = $state({
        openai_api_key_set: false,
        openai_base_url: 'https://api.openai.com/v1',
        ollama_base_url: 'http://localhost:11434',
        available_models: [],
        model_limits: {},
        api_endpoints: {}
    });

    /** @type {any} */
    let newApiSettings = $state({
        openai_api_key: '',
        openai_base_url: '',
        ollama_base_url: '',
        available_models: [],
        model_limits: {},
        selected_models: {},
        default_models: {},
        global_default_model: {provider: '', model: ''},
        small_fast_model: {provider: '', model: ''}
    });

    // Model selection modal state
    let isModelModalOpen = $state(false);
    /** @type {string} */
    let modalProviderName = $state('');
    /** @type {string[]} */
    let modalAvailableModels = $state([]);
    /** @type {string[]} */
    let modalEnabledModels = $state([]);
    /** @type {string[]} */
    let modalDisabledModels = $state([]);
    /** @type {string[]} */
    let selectedEnabledModels = $state([]);
    /** @type {string[]} */
    let selectedDisabledModels = $state([]);
    let enabledSearchTerm = $state('');
    let disabledSearchTerm = $state('');

    // LAMB LEGATUS settings list the organization's models: they are read again after a save.
    let agentSettingsVersion = $state(0);

    // Change tracking for better UX
    let hasUnsavedChanges = $state(false);
    let pendingChanges = $state([]);

    // Model selection modal functions
    function openModelModal(providerName, availableModels) {
        modalProviderName = providerName;
        modalAvailableModels = [...availableModels];
        
        // Initialize enabled and disabled model lists
        const currentlyEnabled = newApiSettings.selected_models?.[providerName] || [];
        modalEnabledModels = [...currentlyEnabled];
        modalDisabledModels = availableModels.filter(model => !currentlyEnabled.includes(model));
        
        // Clear selections and search terms
        selectedEnabledModels = [];
        selectedDisabledModels = [];
        enabledSearchTerm = '';
        disabledSearchTerm = '';
        
        isModelModalOpen = true;
    }
    
    function closeModelModal() {
        isModelModalOpen = false;
    }
    
    function saveModelSelection() {
        // Update the main settings with the modal selections
        if (!newApiSettings.selected_models) {
            newApiSettings.selected_models = {};
        }
        newApiSettings.selected_models[modalProviderName] = [...modalEnabledModels];
        newApiSettings.selected_models = { ...newApiSettings.selected_models };

        // Ensure default model is valid after model changes
        if (!newApiSettings.default_models) {
            newApiSettings.default_models = {};
        }

        const currentDefault = newApiSettings.default_models[modalProviderName] || "";
        const enabledModels = newApiSettings.selected_models[modalProviderName] || [];

        if (currentDefault && !enabledModels.includes(currentDefault)) {
            // Current default is not in enabled models
            if (enabledModels.length > 0) {
                // Auto-select first enabled model as default
                newApiSettings.default_models[modalProviderName] = enabledModels[0];
                addPendingChange(`Default model auto-corrected for ${modalProviderName}`);
            } else {
                // No models enabled, clear default
                newApiSettings.default_models[modalProviderName] = "";
            }
        } else if (!currentDefault && enabledModels.length > 0) {
            // No default set but models are enabled, auto-select first one
            newApiSettings.default_models[modalProviderName] = enabledModels[0];
            addPendingChange(`Default model set for ${modalProviderName}`);
        }

        // Ensure default_models is reactive
        newApiSettings.default_models = { ...newApiSettings.default_models };

        // Track this as a pending change
        addPendingChange(`Model selection updated for ${modalProviderName}`);
        closeModelModal();
    }

    // Change tracking functions
    function addPendingChange(description) {
        if (!pendingChanges.includes(description)) {
            pendingChanges = [...pendingChanges, description];
        }
        hasUnsavedChanges = true;
    }

    function clearPendingChanges() {
        pendingChanges = [];
        hasUnsavedChanges = false;
    }
    
    // Transfer functions for the modal
    function moveAllToEnabled() {
        modalEnabledModels = [...modalEnabledModels, ...modalDisabledModels];
        modalDisabledModels = [];
        selectedDisabledModels = [];
    }
    
    function moveSelectedToEnabled() {
        modalEnabledModels = [...modalEnabledModels, ...selectedDisabledModels];
        modalDisabledModels = modalDisabledModels.filter(model => !selectedDisabledModels.includes(model));
        selectedDisabledModels = [];
    }
    
    function moveSelectedToDisabled() {
        modalDisabledModels = [...modalDisabledModels, ...selectedEnabledModels];
        modalEnabledModels = modalEnabledModels.filter(model => !selectedEnabledModels.includes(model));
        selectedEnabledModels = [];
    }
    
    function moveAllToDisabled() {
        modalDisabledModels = [...modalDisabledModels, ...modalEnabledModels];
        modalEnabledModels = [];
        selectedEnabledModels = [];
    }

    // API Settings function
    async function fetchApiSettings() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            // Fetch API settings
            const apiUrl = org 
                ? getApiUrl(`/org-admin/settings/api?org=${org}`)
                : getApiUrl('/org-admin/settings/api');
            const apiResponse = await axios.get(apiUrl, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            apiSettings = apiResponse.data;

            // Initialize API edit form
            newApiSettings = {
                openai_api_key: '',
                openai_base_url: apiSettings.openai_base_url || 'https://api.openai.com/v1',
                ollama_base_url: apiSettings.ollama_base_url || 'http://localhost:11434',
                available_models: Array.isArray(apiSettings.available_models) ? [...apiSettings.available_models] : [],
                model_limits: { ...(apiSettings.model_limits || {}) },
                selected_models: { ...(apiSettings.selected_models || {}) },
                default_models: { ...(apiSettings.default_models || {}) },
                global_default_model: apiSettings.global_default_model || {provider: '', model: ''},
                small_fast_model: apiSettings.small_fast_model || {provider: '', model: ''}
            };

            // Auto-initialize default models for providers that have enabled models but no default set
            if (newApiSettings.selected_models) {
                for (const [providerName, enabledModels] of Object.entries(newApiSettings.selected_models)) {
                    if (enabledModels && enabledModels.length > 0 && !newApiSettings.default_models[providerName]) {
                        // No default set, auto-select first enabled model
                        newApiSettings.default_models[providerName] = enabledModels[0];
                    }
                }
            }
        } catch (err) {
            console.error('Error fetching API settings:', err);
        }
    }

    async function updateApiSettings() {
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            const apiUrl = org 
                ? getApiUrl(`/org-admin/settings/api?org=${org}`)
                : getApiUrl('/org-admin/settings/api');

            await axios.put(apiUrl, newApiSettings, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            // Clear pending changes after successful save
            clearPendingChanges();
            
            // Clear capabilities cache so assistant form gets updated models
            if (typeof window !== 'undefined') {
                try {
                    const { assistantConfigStore } = await import('$lib/stores/assistantConfigStore');
                    assistantConfigStore.clearCache();
                    console.log('Cleared assistant capabilities cache after API settings update');
                } catch (cacheErr) {
                    console.warn('Could not clear capabilities cache:', cacheErr);
                }
            }

            // Refresh what depends on the saved models: LAMB LEGATUS settings and the dashboard data
            agentSettingsVersion += 1;
            await onRefreshDashboard();
            // Success - data refreshed

        } catch (err) {
            console.error('Error updating API settings:', err);
            // Error is logged to console
        }
    }

    /**
     * The providers whose models can be chosen: fresh from the API status check when there is
     * one, otherwise the cached list of the API settings.
     */
    let modelProviders = $derived.by(() => {
        const fresh = dashboardData?.api_status?.providers;
        if (fresh && Object.keys(fresh).length > 0) {
            return Object.entries(fresh).map(([name, status]) => ({ name, models: /** @type {string[]} */ (/** @type {any} */ (status).models || []), cached: false }));
        }
        const cached = apiSettings.available_models;
        if (cached && Object.keys(cached || {}).length > 0) {
            return Object.entries(cached).map(([name, models]) => ({ name, models: /** @type {string[]} */ (models), cached: true }));
        }
        return [];
    });

    onMount(async () => {
        await fetchApiSettings();
        if (!dashboardData) {
            await onRefreshDashboard();
        }
    });
</script>

<Card title="API Status Overview" padded={false} class="max-w-3xl">
    {#if isLoadingDashboard}
        {@render loadingLine('Checking API connections...')}
    {:else if dashboardData && dashboardData.api_status}
        {#if Object.keys(dashboardData.api_status.providers).length === 0}
            <EmptyState title="No API providers configured" description="Configure OpenAI or Ollama below to get started" />
        {:else}
            <ul class="border-t border-line">
                {#each Object.entries(dashboardData.api_status.providers) as [providerName, providerStatus] (providerName)}
                    <li class="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <h3 class="text-sm font-semibold text-ink capitalize">{providerName}</h3>
                            <Badge tone={statusTone(providerStatus.status)} dot>{providerStatus.status}</Badge>
                        </div>

                        {#if providerStatus.status === 'working'}
                            <p class="text-sm text-muted tabular-nums">
                                {providerStatus.model_count} models available
                                {#if providerStatus.enabled_models && providerStatus.enabled_models.length > 0}
                                    · {providerStatus.enabled_models.length} selected{#if providerStatus.default_model} · Default: {providerStatus.default_model}{/if}
                                {:else}
                                    · No models selected
                                {/if}
                            </p>

                            {#if providerStatus.warning}
                                <Alert tone="warn">
                                    {providerStatus.warning}
                                    {#snippet actions()}
                                        {#if providerStatus.needs_model_selection}
                                            <Button size="sm" onclick={() => openModelModal(providerName, providerStatus.models || [])}>Select Models</Button>
                                        {/if}
                                    {/snippet}
                                </Alert>
                            {/if}

                            {#if providerStatus.models && providerStatus.models.length > 0}
                                <details class="text-xs text-muted">
                                    <summary class="cursor-pointer font-medium hover:text-ink">{$_('orgAdmin.api.showModels', { default: 'Show the models' })}</summary>
                                    <div class="mt-2">{@render modelChips(providerStatus.models, '', 10)}</div>
                                </details>
                            {/if}
                        {:else if providerStatus.error}
                            <p class="text-sm text-danger"><strong>Error:</strong> {providerStatus.error}</p>
                            {#if providerStatus.error_code}
                                <p class="text-xs text-muted">Error code: {providerStatus.error_code}</p>
                            {/if}
                            {#if providerStatus.models && providerStatus.models.length > 0}
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <p class="text-xs text-muted tabular-nums">{providerStatus.model_count} models available (connection works, but test failed)</p>
                                    <Button size="sm" onclick={() => openModelModal(providerName, providerStatus.models || [])}>Manage Models</Button>
                                </div>
                            {/if}
                        {/if}

                        {#if providerStatus.api_base}
                            <p class="font-mono text-xs break-all text-muted">{providerStatus.api_base}</p>
                        {/if}
                    </li>
                {/each}
            </ul>
        {/if}
    {:else}
        <EmptyState title="API status not available" description="Configure your API settings below, then save to check connection status" />
    {/if}
</Card>

<Card title="API Configuration" class="max-w-3xl">
    <div class="flex flex-col gap-4">
        <Field id="openai-key" label="OpenAI API Key" help={apiSettings.openai_api_key_set ? 'API key is currently set. Enter a new key to replace it.' : 'Enter your OpenAI API key to enable AI features.'}>
            <input
                type="password"
                id="openai-key"
                bind:value={newApiSettings.openai_api_key}
                class={inputClass}
                placeholder={apiSettings.openai_api_key_set ? "••••••••••••••••" : "Enter OpenAI API key"}
                onchange={() => newApiSettings.openai_api_key && addPendingChange('OpenAI API key updated')}
            />
        </Field>
        <Field id="openai-base-url" label="OpenAI Base URL" help="Custom OpenAI API endpoint. Leave empty to use default (https://api.openai.com/v1).">
            <input type="url" id="openai-base-url" bind:value={newApiSettings.openai_base_url} class={inputClass} placeholder="https://api.openai.com/v1" />
        </Field>
        <Field id="ollama-base-url" label="Ollama Server URL" help="URL of your Ollama server. This can be a local or remote Ollama installation.">
            <input type="url" id="ollama-base-url" bind:value={newApiSettings.ollama_base_url} class={inputClass} placeholder="http://localhost:11434" />
        </Field>
    </div>
</Card>

<Card title="Model Selection" class="max-w-3xl">
    <p class="-mt-2 mb-4 text-sm text-muted">Configure which models are available to users in your organization</p>
    {#if isLoadingDashboard}
        {@render loadingLine('Loading available models...')}
    {:else if modelProviders.length > 0}
        <div class="flex flex-col">
            {#each modelProviders as provider (provider.name)}
                {@const enabledModels = newApiSettings.selected_models?.[provider.name] || []}
                <div class="flex flex-col gap-3 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                            <h3 class="text-sm font-semibold text-ink capitalize">{provider.name}</h3>
                            <p class="text-xs text-muted tabular-nums">
                                {enabledModels.length} of {provider.models.length} models enabled
                                {#if provider.cached}<span class="text-warn">(cached - refresh to get latest)</span>{/if}
                            </p>
                        </div>
                        <Button size="sm" onclick={() => openModelModal(provider.name, provider.models)}>Manage Models</Button>
                    </div>

                    {#if enabledModels.length > 0}
                        <div class="max-h-32 overflow-y-auto">{@render modelChips(enabledModels, '', enabledModels.length)}</div>
                        <Field id="default-model-{provider.name}" label="Default Model" help="This model will be used as the default when creating new assistants for this provider.">
                            <select
                                id="default-model-{provider.name}"
                                bind:value={newApiSettings.default_models[provider.name]}
                                class={inputClass}
                                onchange={() => addPendingChange(`Default model changed for ${provider.name}`)}
                            >
                                <option value="">Select a default model...</option>
                                {#each enabledModels as model (model)}
                                    <option value={model}>{model}</option>
                                {/each}
                            </select>
                        </Field>
                    {:else}
                        <p class="text-sm text-muted">No models enabled</p>
                    {/if}
                </div>
            {/each}
        </div>
    {:else}
        <EmptyState title="No API providers configured" description="Enter your API credentials above and save to see available models" />
    {/if}
</Card>

<div class="max-w-3xl">
    {#key agentSettingsVersion}<AgentSettings org={org} />{/key}
</div>

<Card title="Global Model Configuration" class="max-w-3xl">
    <p class="-mt-2 mb-4 text-sm text-muted">Configure organization-wide default models that apply across all assistants and operations.</p>

    <div class="flex flex-col gap-3">
        <div>
            <h3 class="text-sm font-semibold text-ink">Global Default Model</h3>
            <p class="text-sm text-muted">The primary model for this organization. Used for assistants and completions when no specific model is configured. This overrides per-provider defaults.</p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
            <Field id="global-default-provider" label="Provider">
                <select
                    id="global-default-provider"
                    bind:value={newApiSettings.global_default_model.provider}
                    class={inputClass}
                    onchange={() => {
                        // Reset model when provider changes
                        newApiSettings.global_default_model.model = '';
                        addPendingChange('Global default model provider changed');
                    }}
                >
                    <option value="">-- None --</option>
                    {#each Object.keys(newApiSettings.selected_models || {}) as providerName (providerName)}
                        {#if newApiSettings.selected_models[providerName]?.length > 0}
                            <option value={providerName}>{providerName}</option>
                        {/if}
                    {/each}
                </select>
            </Field>
            <Field id="global-default-model" label="Model">
                <select
                    id="global-default-model"
                    bind:value={newApiSettings.global_default_model.model}
                    class={inputClass}
                    disabled={!newApiSettings.global_default_model.provider}
                    onchange={() => addPendingChange('Global default model changed')}
                >
                    <option value="">-- Select Model --</option>
                    {#if newApiSettings.global_default_model.provider && newApiSettings.selected_models[newApiSettings.global_default_model.provider]}
                        {#each newApiSettings.selected_models[newApiSettings.global_default_model.provider] as model (model)}
                            <option value={model}>{model}</option>
                        {/each}
                    {/if}
                </select>
            </Field>
        </div>
        <p class="text-xs text-muted">
            {#if newApiSettings.global_default_model.provider && newApiSettings.global_default_model.model}
                Global default model configured: <strong class="font-mono text-ink">{newApiSettings.global_default_model.provider}/{newApiSettings.global_default_model.model}</strong>
            {:else}
                No global default model configured. Per-provider defaults will be used.
            {/if}
        </p>
    </div>

    <div class="mt-5 flex flex-col gap-3 border-t border-line pt-5">
        <div>
            <h3 class="text-sm font-semibold text-ink">Small Fast Model (Optional)</h3>
            <p class="text-sm text-muted">Configure a lightweight model for auxiliary plugin operations like query rewriting, classification, and data extraction. This can reduce costs and improve performance for internal processing tasks.</p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
            <Field id="small-fast-provider" label="Provider">
                <select
                    id="small-fast-provider"
                    bind:value={newApiSettings.small_fast_model.provider}
                    class={inputClass}
                    onchange={() => {
                        // Reset model when provider changes
                        newApiSettings.small_fast_model.model = '';
                        addPendingChange('Small fast model provider changed');
                    }}
                >
                    <option value="">-- None --</option>
                    {#each Object.keys(newApiSettings.selected_models || {}) as providerName (providerName)}
                        {#if newApiSettings.selected_models[providerName]?.length > 0}
                            <option value={providerName}>{providerName}</option>
                        {/if}
                    {/each}
                </select>
            </Field>
            <Field id="small-fast-model" label="Model">
                <select
                    id="small-fast-model"
                    bind:value={newApiSettings.small_fast_model.model}
                    class={inputClass}
                    disabled={!newApiSettings.small_fast_model.provider}
                    onchange={() => addPendingChange('Small fast model changed')}
                >
                    <option value="">-- Select Model --</option>
                    {#if newApiSettings.small_fast_model.provider && newApiSettings.selected_models[newApiSettings.small_fast_model.provider]}
                        {#each newApiSettings.selected_models[newApiSettings.small_fast_model.provider] as model (model)}
                            <option value={model}>{model}</option>
                        {/each}
                    {/if}
                </select>
            </Field>
        </div>
        <p class="text-xs text-muted">
            {#if newApiSettings.small_fast_model.provider && newApiSettings.small_fast_model.model}
                Small fast model configured: <strong class="font-mono text-ink">{newApiSettings.small_fast_model.provider}/{newApiSettings.small_fast_model.model}</strong>
            {:else}
                No small fast model configured. Plugins will use default models for auxiliary operations.
            {/if}
        </p>
    </div>
</Card>

<div class="flex max-w-3xl flex-col gap-3">
    {#if hasUnsavedChanges}
        <Alert tone="warn" title="Unsaved Changes">
            <ul class="mt-1 list-disc pl-5">
                {#each pendingChanges as change (change)}
                    <li>{change}</li>
                {/each}
            </ul>
            <p class="mt-1">Click "Commit Changes" below to save all modifications to the database.</p>
        </Alert>
    {/if}
    <div>
        <Button variant="primary" onclick={updateApiSettings}>
            <Icon name="save" size={16} />{hasUnsavedChanges ? 'Commit Changes' : 'Update API Settings'}
        </Button>
    </div>
</div>

<!-- Model Selection -->
{#snippet modelList(/** @type {string[]} */ models, /** @type {string} */ term, /** @type {string[]} */ picked, /** @type {(model: string, on: boolean) => void} */ onpick, /** @type {string} */ empty)}
    <div class="h-64 overflow-y-auto rounded-lg border border-line">
        {#each models.filter(model => model.toLowerCase().includes(term.toLowerCase())) as model (model)}
            <label class="flex cursor-pointer items-center gap-2 border-b border-line px-3 py-2 last:border-b-0 hover:bg-canvas">
                <input type="checkbox" class={checkClass} checked={picked.includes(model)} onchange={(e) => onpick(model, /** @type {HTMLInputElement} */ (e.target).checked)} />
                <span class="truncate font-mono text-xs text-ink" title={model}>{model}</span>
            </label>
        {/each}
        {#if models.length === 0}
            <p class="p-4 text-center text-sm text-muted">{empty}</p>
        {/if}
    </div>
{/snippet}

<Dialog open={isModelModalOpen} title="Manage {modalProviderName} Models" onclose={closeModelModal} size="xl" id="model-selection">
    <div class="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div class="flex min-w-0 flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
                <h4 class="text-sm font-semibold text-ink">Enabled Models</h4>
                <span class="text-xs text-muted tabular-nums">({modalEnabledModels.length})</span>
            </div>
            <input type="text" placeholder="Search enabled models..." aria-label="Search enabled models..." class={inputClass} bind:value={enabledSearchTerm} />
            {@render modelList(modalEnabledModels, enabledSearchTerm, selectedEnabledModels, (model, on) => {
                selectedEnabledModels = on ? [...selectedEnabledModels, model] : selectedEnabledModels.filter(m => m !== model);
            }, 'No models enabled')}
        </div>

        <div class="flex flex-row items-center justify-center gap-2 md:flex-col">
            <Button iconOnly onclick={moveAllToEnabled} disabled={modalDisabledModels.length === 0} title="Move all models to enabled" aria-label="Move all models to enabled">&lt;&lt;</Button>
            <Button iconOnly onclick={moveSelectedToEnabled} disabled={selectedDisabledModels.length === 0} title="Move selected models to enabled" aria-label="Move selected models to enabled">&lt;</Button>
            <Button iconOnly onclick={moveSelectedToDisabled} disabled={selectedEnabledModels.length === 0} title="Move selected models to disabled" aria-label="Move selected models to disabled">&gt;</Button>
            <Button iconOnly onclick={moveAllToDisabled} disabled={modalEnabledModels.length === 0} title="Move all models to disabled" aria-label="Move all models to disabled">&gt;&gt;</Button>
        </div>

        <div class="flex min-w-0 flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
                <h4 class="text-sm font-semibold text-ink">Available Models</h4>
                <span class="text-xs text-muted tabular-nums">({modalDisabledModels.length})</span>
            </div>
            <input type="text" placeholder="Search available models..." aria-label="Search available models..." class={inputClass} bind:value={disabledSearchTerm} />
            {@render modelList(modalDisabledModels, disabledSearchTerm, selectedDisabledModels, (model, on) => {
                selectedDisabledModels = on ? [...selectedDisabledModels, model] : selectedDisabledModels.filter(m => m !== model);
            }, 'All models enabled')}
        </div>
    </div>
    {#snippet footer()}
        <Button onclick={closeModelModal}>Cancel</Button>
        <Button variant="primary" onclick={saveModelSelection}>Save Changes</Button>
    {/snippet}
</Dialog>
