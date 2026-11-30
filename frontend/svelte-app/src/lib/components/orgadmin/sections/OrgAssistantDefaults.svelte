<script>
    import { onMount } from 'svelte';
    import { Alert, Button, Card, Field, inputClass } from '$lib/ui';
    import { axios, getApiUrl, getAuthToken } from '../orgAdminApi.js';

    /**
     * The values that seed the assistant form of an organization, as JSON.
     * @type {{ org: string }}
     */
    let { org } = $props();

    // Assistant defaults (org-scoped)
    /** @type {any} */
    let assistantDefaults = $state(null);
    /** @type {string} */
    let assistantDefaultsJson = $state('');
    let isLoadingAssistantDefaults = $state(false);
    /** @type {string | null} */
    let assistantDefaultsError = $state(null);
    let assistantDefaultsSuccess = $state(false);
    const assistantDefaultsPlaceholder = '{"connector":"openai","llm":"gpt-4o-mini","system_prompt":"..."}';

    async function fetchAssistantDefaults() {
        if (isLoadingAssistantDefaults) return;
        isLoadingAssistantDefaults = true;
        assistantDefaultsError = null;
        assistantDefaultsSuccess = false;
        try {
            const token = getAuthToken();
            if (!token) {
                throw new Error('Authentication token not found. Please log in again.');
            }

            // Determine target organization slug
            const slug = org;
            if (!slug) throw new Error('Unable to resolve organization slug.');

            const url = getApiUrl(`/organizations/${slug}/assistant-defaults`);
            const response = await axios.get(url, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            assistantDefaults = response.data || {};
            assistantDefaultsJson = JSON.stringify(assistantDefaults, null, 2);
        } catch (err) {
            console.error('Error fetching assistant defaults:', err);
            if (axios.isAxiosError(err) && err.response?.data?.detail) {
                assistantDefaultsError = err.response.data.detail;
            } else if (err instanceof Error) {
                assistantDefaultsError = err.message;
            } else {
                assistantDefaultsError = 'Failed to fetch assistant defaults.';
            }
        } finally {
            isLoadingAssistantDefaults = false;
        }
    }

    async function updateAssistantDefaults() {
        assistantDefaultsError = null;
        assistantDefaultsSuccess = false;
        try {
            const token = getAuthToken();
            if (!token) throw new Error('Authentication token not found. Please log in again.');

            let parsed;
            try {
                parsed = JSON.parse(assistantDefaultsJson || '{}');
                if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    throw new Error('Assistant defaults must be a JSON object.');
                }
            } catch (e) {
                throw new Error(`Invalid JSON: ${(e instanceof Error) ? e.message : 'Parsing error'}`);
            }

            // Determine target organization slug
            const slug = org;
            if (!slug) throw new Error('Unable to resolve organization slug.');

            const putUrl = getApiUrl(`/organizations/${slug}/assistant-defaults`);
            await axios.put(putUrl, parsed, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            assistantDefaults = parsed;
            assistantDefaultsSuccess = true;
        } catch (err) {
            console.error('Error updating assistant defaults:', err);
            if (err instanceof Error) {
                assistantDefaultsError = err.message;
            } else if (axios.isAxiosError(err) && err.response?.data?.detail) {
                assistantDefaultsError = err.response.data.detail;
            } else {
                assistantDefaultsError = 'Failed to update assistant defaults.';
            }
        }
    }

    onMount(() => {
        fetchAssistantDefaults();
    });
</script>

<Card title="Assistant Defaults" class="max-w-3xl">
    <p class="-mt-2 mb-4 text-sm text-muted">These values seed the Create/Edit Assistant form for users in this organization. Edit as raw JSON to add or change fields dynamically.</p>

    <div class="flex flex-col gap-4">
        {#if assistantDefaultsError}
            <Alert tone="danger">{assistantDefaultsError}</Alert>
        {/if}
        {#if assistantDefaultsSuccess}
            <Alert tone="success">Assistant defaults saved successfully.</Alert>
        {/if}

        <Field id="assistant-defaults-json" label="assistant_defaults (JSON)" help="Tip: Fields are dynamic. Unknown keys will be preserved. Ensure the `connector` and `llm` are enabled in this organization.">
            <textarea
                id="assistant-defaults-json"
                class="{inputClass} min-h-[280px] font-mono text-xs"
                bind:value={assistantDefaultsJson}
                placeholder={assistantDefaultsPlaceholder}
            ></textarea>
        </Field>

        <div class="flex flex-wrap gap-2">
            <Button onclick={updateAssistantDefaults} disabled={isLoadingAssistantDefaults}>Save Assistant Defaults</Button>
            <Button variant="ghost" onclick={fetchAssistantDefaults}>Reload</Button>
        </div>
    </div>
</Card>
