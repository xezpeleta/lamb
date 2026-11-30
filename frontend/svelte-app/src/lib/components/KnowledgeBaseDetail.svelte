<script>
 import { knowledgeBaseFileUrl } from '$lib/services/knowledgeBaseFileUrl';
 import { clearWorkspaceDirty } from '$lib/services/frontendManage';
 let ingestionForm;
    import { onMount } from 'svelte';
    import { getKnowledgeBaseDetails, getIngestionPlugins, uploadFileWithPlugin, runBaseIngestionPlugin, deleteKnowledgeBaseFile, listIngestionJobs, retryIngestionJob, cancelIngestionJob, getIngestionJobStatus, getIngestionConfig } from '$lib/services/knowledgeBaseService';
    import { _ } from '$lib/i18n';
    import { page } from '$app/stores';
    import axios from 'axios'; // Import axios
    import { getApiUrl } from '$lib/config'; // Import getApiUrl
    import { browser } from '$app/environment'; // Import browser
    import ConfirmationModal from '$lib/components/modals/ConfirmationModal.svelte';
    import NotificationModal from '$lib/components/modals/NotificationModal.svelte';
    import { base } from '$app/paths';
    import { Alert, Badge, Button, Card, Dialog, EmptyState, Field, Icon, PageHeader, Spinner, inputClass, tableClass } from '$lib/ui';
    
    /** 
     * @typedef {import('$lib/services/knowledgeBaseService').IngestionPlugin} IngestionPlugin
     * @typedef {import('$lib/services/knowledgeBaseService').IngestionParameterDetail} IngestionParameterDetail
     * @typedef {Object} KnowledgeBaseFile
     * @property {string} id
     * @property {string} filename
     * @property {number} [size]
     * @property {string} [content_type]
     * @property {number} [created_at] // Assuming this might come from backend eventually
     * @property {string} [file_url] // Add the file_url property
     */

    /**
     * @typedef {Object} QueryResultMetadata
     * @property {number} [chunk_count]
     * @property {number} [chunk_index]
     * @property {number} [chunk_overlap]
     * @property {number} [chunk_size]
     * @property {string} [chunk_unit]
     * @property {string} [chunking_strategy]
     * @property {string} document_id
     * @property {string} [embedding_model]
     * @property {string} [embedding_vendor]
     * @property {string} [extension]
     * @property {number} [file_size]
     * @property {string} [file_url]
     * @property {string} filename
     * @property {string} [original_filename]
     * @property {string} [ingestion_timestamp]
     * @property {string} [source]
     */

    /**
     * @typedef {Object} IngestionProgress
     * @property {number} [current]
     * @property {number} [total]
     * @property {number} [percentage]
     * @property {string} [message]
     */

    /**
     * @typedef {Object} StageTiming
     * @property {string} stage
     * @property {number} duration_ms
     * @property {string} message
     * @property {string} [timestamp]
     */

    /**
     * @typedef {Object} ChunkStats
     * @property {number} count
     * @property {number} avg_size
     * @property {number} min_size
     * @property {number} max_size
     */

    /**
     * @typedef {Object} OutputFiles
     * @property {string} [markdown_url]
     * @property {string} [images_folder_url]
     * @property {string} [original_file_url]
     */

    /**
     * @typedef {Object} LLMCallDetail
     * @property {string} image
     * @property {number} duration_ms
     * @property {boolean} success
     * @property {number} [tokens_used]
     * @property {string} [error]
     */

    /**
     * @typedef {Object} ProcessingStats
     * @property {number} content_length
     * @property {number} images_extracted
     * @property {number} images_with_llm_descriptions
     * @property {LLMCallDetail[]} llm_calls
     * @property {number} total_llm_duration_ms
     * @property {string} [chunking_strategy]
     * @property {ChunkStats} [chunk_stats]
     * @property {StageTiming[]} stage_timings
     * @property {OutputFiles} [output_files]
     * @property {string} [markdown_preview]
     */

    /**
     * @typedef {Object} IngestionJob
     * @property {number} id
     * @property {number} collection_id
     * @property {string} original_filename
     * @property {string} [file_path]
     * @property {string} [file_url]
     * @property {number} [file_size]
     * @property {string} [content_type]
     * @property {string} plugin_name
     * @property {Object} [plugin_params]
     * @property {'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'deleted'} status
     * @property {number} document_count
     * @property {string} [created_at]
     * @property {string} [updated_at]
     * @property {string} [processing_started_at]
     * @property {string} [processing_completed_at]
     * @property {number} [processing_duration_seconds]
     * @property {IngestionProgress} [progress]
     * @property {string} [error_message]
     * @property {Object} [error_details]
     * @property {ProcessingStats} [processing_stats]
     */

    /**
     * @typedef {Object} QueryResultItem
     * @property {number} similarity
     * @property {string} data
     * @property {QueryResultMetadata} metadata
     */

    /** 
     * @typedef {Object} QueryApiResponse
     * @property {QueryResultItem[]} results
     * @property {string} status
     * @property {string} kb_id
     * @property {string} query
     * @property {object} [debug_info] 
     */

    // Component props (using Svelte 5 runes syntax)
    let { kbId = /** @type {string} */ ('') } = $props();
    
    // Component state (using Svelte 5 runes syntax)
    /** @type {any} */
    let kb = $state(null);
    let loading = $state(true);
    let error = $state('');
    let serverOffline = $state(false);

    // Ingestion state
    /** @type {'files' | 'ingest' | 'query'} */
    let activeTab = $state('files');
    $effect(() => {
        const tab = $page.url.searchParams.get('aacTab');
        if (kb && ['files', 'ingest', 'query'].includes(tab)) selectTab(tab);
    }); // New state for tabs: 'files' or 'ingest' or 'query'
    /** @type {IngestionPlugin[]} */
    let plugins = $state([]);
    let loadingPlugins = $state(false);
    let pluginsError = $state('');
    /** @type {IngestionPlugin | null} */
    let selectedPlugin = $state(null);
    let selectedPluginIndex = $state(0);
    /** @type {Record<string, any>} */
    let pluginParams = $state({});
    
    // Derived: filter parameters that should be visible based on visible_when conditions
    // We need to access the state snapshot to ensure reactivity when params change
    let visibleParamKeys = $derived.by(() => {
        // Get a plain object snapshot for reliable access
        const params = $state.snapshot(pluginParams);
        
        if (!selectedPlugin?.parameters) return [];
        const paramKeys = Object.keys(selectedPlugin.parameters).filter(name => !name.startsWith('_'));
        
        const result = paramKeys.filter(paramName => {
            const paramDef = selectedPlugin.parameters[paramName];
            // If no visible_when condition, always show
            if (!paramDef.visible_when) {
                return true;
            }
            // Check all conditions in visible_when
            for (const [field, allowedValues] of Object.entries(paramDef.visible_when)) {
                const currentValue = params[field];
                // If the current value is not in the allowed values array, hide the parameter
                if (!Array.isArray(allowedValues) || !allowedValues.includes(currentValue)) {
                    return false;
                }
            }
            return true;
        });
        
        return result;
    });
    
    // Advanced mode toggle: when off, hide plugin params that have default values
    let advancedMode = $state(false);

    let hasAdvancedParams = $derived(
        visibleParamKeys.some(paramName => {
            const paramDef = selectedPlugin?.parameters?.[paramName];
            return paramDef && paramDef.default !== undefined && paramDef.default !== null;
        })
    );

    /** @param {string} paramName */
    function paramHasDefault(paramName) {
        const paramDef = selectedPlugin?.parameters?.[paramName];
        return !!paramDef && paramDef.default !== undefined && paramDef.default !== null;
    }
    // Parameters the teacher has to fill in, and the ones that already have a default ("Advanced")
    let basicParamKeys = $derived(visibleParamKeys.filter((paramName) => !paramHasDefault(paramName)));
    let advancedParamKeys = $derived(visibleParamKeys.filter((paramName) => paramHasDefault(paramName)));

    /** @type {File | null} */
    let selectedFile = $state(null);
    // Derived flag: treat only explicit 'file-ingest' as requiring a file. Other kinds (base-ingest, remote-ingest, etc.) run without file upload.
    $effect(() => {
        // If switching to a non file plugin, clear any previous file selection requirement
        if (selectedPlugin && selectedPlugin.kind && selectedPlugin.kind !== 'file-ingest') {
            // Non-file plugin: ensure selectedFile isn't blocking UI logic
            // (We purposely do NOT reset selectedFile so user can switch back without reselecting.)
        }
    });
    let uploading = $state(false);
    let uploadError = $state('');
    let uploadSuccess = $state(false);
    
    let previousKbId = ''; // Track previous kbId
    
    // State for query tab
    let queryText = $state('');
    /** @type {QueryApiResponse | null} */
    let queryResult = $state(null);
    let queryLoading = $state(false);
    let queryError = $state('');

    // State for ingestion jobs
    /** @type {IngestionJob[]} */
    let ingestionJobs = $state([]);
    let loadingJobs = $state(false);
    let jobsError = $state('');
    
    // State for job detail modal
    /** @type {IngestionJob | null} */
    let selectedJob = $state(null);
    let showJobModal = $state(false);
    let jobActionLoading = $state(false);
    
    // State for delete file confirmation modal
    let showDeleteFileModal = $state(false);
    /** @type {{ id: string|null, filename: string }} */
    let deleteFileTarget = $state({ id: null, filename: '' });
    let isDeletingFile = $state(false);
    
    // State for cancel job confirmation modal
    let showCancelJobModal = $state(false);
    /** @type {number|null} */
    let cancelJobTarget = $state(null);
    let isCancellingJob = $state(false);

    // --- Notification Modal State ---
    /** @type {{ isOpen: boolean, title: string, message: string, variant: 'success' | 'error' | 'info' }} */
    let notification = $state({ isOpen: false, title: '', message: '', variant: 'success' });

    /**
     * Show a notification modal (replaces alert() calls)
     * @param {'success' | 'error' | 'info'} variant
     * @param {string} title
     * @param {string} message
     */
    function showNotification(variant, title, message) {
        notification = { isOpen: true, title, message, variant };
    }
    
    // Polling configuration
    let pollingRefreshRate = $state(3000); // Default 3 seconds, will be fetched from backend

    // Initialization and cleanup
    onMount(() => {
        console.log('KnowledgeBaseDetail mounted, kbId:', kbId);
        previousKbId = kbId; // Initialize previousKbId
        
        // Fetch polling configuration
        getIngestionConfig().then(config => {
            pollingRefreshRate = config.refresh_rate * 1000; // Convert to milliseconds
            console.log('Polling refresh rate set to:', pollingRefreshRate, 'ms');
        }).catch(err => {
            console.error('Failed to fetch ingestion config, using default:', err);
        });
        
        return () => {
            console.log('KnowledgeBaseDetail unmounted');
        };
    });
    
    // Load knowledge base details only when kbId actually changes or initially
    $effect(() => {
        console.log('Effect running. kbId:', kbId, 'previousKbId:', previousKbId, 'kb:', kb !== null);
        if (kbId && (kbId !== previousKbId || kb === null)) {
            console.log('Condition met: Loading knowledge base for kbId:', kbId);
            loadKnowledgeBase(kbId);
            previousKbId = kbId; // Update previousKbId after initiating load
        } else {
            console.log('Condition not met: Skipping loadKnowledgeBase.');
            // If kbId becomes empty (e.g., navigating back), reset kb state
            if (!kbId && kb !== null) {
                 console.log('kbId is empty, resetting kb state.');
                 kb = null;
                 previousKbId = '';
            }
             // Update previousKbId if kbId changed but we skipped loading (e.g., kbId becomes null)
            if (kbId !== previousKbId) {
                 previousKbId = kbId;
            }
        }
    });
    
    // Auto-poll job status when modal is open and job is processing/pending
    $effect(() => {
        // Only poll if modal is open and job is in a non-terminal state
        if (showJobModal && selectedJob && 
            (selectedJob.status === 'processing' || selectedJob.status === 'pending')) {
            
            console.log('[Job Polling] Starting auto-refresh for job', selectedJob.id, 'status:', selectedJob.status);
            
            const pollInterval = setInterval(async () => {
                if (!kbId || !selectedJob) {
                    clearInterval(pollInterval);
                    return;
                }
                
                try {
                    console.log('[Job Polling] Fetching status for job', selectedJob.id);
                    const updatedJob = await getIngestionJobStatus(kbId, selectedJob.id);
                    selectedJob = updatedJob;
                    
                    // Also refresh the jobs list
                    await loadIngestionJobs(kbId);
                    
                    // Stop polling if job reached terminal state
                    if (updatedJob.status === 'completed' || updatedJob.status === 'failed' || updatedJob.status === 'cancelled') {
                        console.log('[Job Polling] Job reached terminal state:', updatedJob.status);
                        clearInterval(pollInterval);
                    }
                } catch (err) {
                    console.error('[Job Polling] Error fetching job status:', err);
                }
            }, pollingRefreshRate); // Use configured refresh rate from backend
            
            // Cleanup when effect reruns or component unmounts
            return () => {
                console.log('[Job Polling] Stopping auto-refresh');
                clearInterval(pollInterval);
            };
        }
    });
    
    /**
     * Function to change active tab
     * @param {'files' | 'ingest' | 'query'} tabName - The name of the tab to select
     */
    function selectTab(tabName) {
        console.log('Selecting tab:', tabName);
        // Prevent accessing ingest tab if user doesn't have modify permissions
        if (tabName === 'ingest' && kb && kb.can_modify !== true) {
            console.warn('User attempted to access ingest tab without permissions');
            activeTab = 'files'; // Redirect to files tab
            return;
        }
        activeTab = tabName;
        if (tabName === 'ingest' && plugins.length === 0 && !loadingPlugins) {
            console.log('Ingest tab selected, fetching plugins.');
            fetchPlugins();
        }
        // Reset upload status when switching tabs
        uploadError = '';
        uploadSuccess = false;
        // Optionally reset file input when switching away from ingest tab
        if (tabName !== 'ingest') {
            selectedFile = null;
            resetFileInput();
        }
        // Reset query state when switching tabs
        queryText = '';
        queryResult = null;
        queryError = '';
        queryLoading = false;
    }

    function resetFileInput() {
        /** @type {HTMLInputElement | null} */
        const fileInput = document.querySelector('#file-upload-input-inline');
        if (fileInput) {
            fileInput.value = '';
        }
    }
    
    /**
     * Load knowledge base details
     * @param {string} id - Knowledge base ID
     */
    async function loadKnowledgeBase(id) {
        // Keep loading state related to the main KB details
        // If not already loading, set loading = true ? Maybe not, only for initial load.
        if (!kb) loading = true; 
        error = '';
        serverOffline = false; // Assume server is online unless KB detail fetch fails
        
        try {
            const data = await getKnowledgeBaseDetails(id);
            kb = data;
            console.log('Knowledge base details loaded:', kb);
            console.log('can_modify value:', kb?.can_modify, 'type:', typeof kb?.can_modify);
            
            // Fetch ingestion jobs alongside KB details
            await loadIngestionJobs(id);
        } catch (/** @type {unknown} */ err) {
            console.error('Error loading knowledge base details:', err);
            error = err instanceof Error ? err.message : 'Failed to load knowledge base details';
            if (err instanceof Error && err.message.includes('server offline')) {
                serverOffline = true;
            }
        } finally {
            loading = false;
        }
    }
    
    /**
     * Load ingestion jobs for the knowledge base
     * @param {string} id - Knowledge base ID
     */
    async function loadIngestionJobs(id) {
        loadingJobs = true;
        jobsError = '';
        
        try {
            const response = await listIngestionJobs(id, { limit: 200, sort_by: 'created_at', sort_order: 'desc' });
            ingestionJobs = response.items || [];
            console.log('Ingestion jobs loaded:', ingestionJobs.length);
        } catch (/** @type {unknown} */ err) {
            console.error('Error loading ingestion jobs:', err);
            jobsError = err instanceof Error ? err.message : 'Failed to load ingestion jobs';
            ingestionJobs = [];
        } finally {
            loadingJobs = false;
        }
    }
    
    /** @param {any} job */
    function moodleSource(job) {
        let source = job?.plugin_params?.moodle_provenance;
        if (typeof source === 'string') {
            try { source = JSON.parse(source); } catch { return null; }
        }
        try {
            const url = new URL(source?.source_url);
            return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? source : null;
        } catch { return null; }
    }

    /**
     * Get the most recent ingestion job for a file by filename
     * @param {string} filename - Legacy filename fallback
     * @param {string} [fileId] - File registry ID, shared with the ingestion job
     * @returns {IngestionJob | null} The most recent job for this file or null
     */
    function getJobForFile(filename, fileId) {
        if (!ingestionJobs || ingestionJobs.length === 0) return null;
        
        // IDs prevent two same-named sources from showing each other's provenance.
        if (fileId) return ingestionJobs.find(j => String(j.id) === String(fileId)) || null;
        // Legacy files without registry IDs use the most recent filename match.
        const job = ingestionJobs.find(j => j.original_filename === filename);
        return job || null;
    }
    
    /**
     * Badge tone for a job status
     * @param {'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'deleted' | string} status
     * @returns {'success' | 'warn' | 'danger' | 'neutral'}
     */
    function statusTone(status) {
        switch (status) {
            case 'completed':
                return 'success';
            case 'processing':
            case 'pending':
                return 'warn';
            case 'failed':
                return 'danger';
            default:
                return 'neutral';
        }
    }

    // The views of this page. "Ingest Content" only for people who can modify the knowledge base.
    let detailTabs = $derived(
        /** @type {{ id: 'files' | 'ingest' | 'query', label: string }[]} */ ([
            { id: 'files', label: $_('knowledgeBases.detail.filesTab', { default: 'Files' }) },
            ...(kb?.can_modify === true ? [{ id: 'ingest', label: $_('knowledgeBases.detail.ingestTab', { default: 'Ingest Content' }) }] : []),
            { id: 'query', label: $_('knowledgeBases.detail.tabs.query', { default: 'Query' }) }
        ])
    );
    
    /**
     * Open job detail modal
     * @param {IngestionJob} job
     */
    function openJobModal(job) {
        selectedJob = job;
        showJobModal = true;
    }
    
    /**
     * Close job detail modal
     */
    function closeJobModal() {
        showJobModal = false;
        selectedJob = null;
    }
    
    /**
     * Retry a failed job
     * @param {number} jobId
     */
    async function handleRetryJob(jobId) {
        if (!kbId) return;
        jobActionLoading = true;
        
        try {
            await retryIngestionJob(kbId, jobId);
            // Refresh jobs after retry
            await loadIngestionJobs(kbId);
            closeJobModal();
        } catch (/** @type {unknown} */ err) {
            console.error('Error retrying job:', err);
            showNotification('error', 'Error', err instanceof Error ? err.message : 'Failed to retry job');
        } finally {
            jobActionLoading = false;
        }
    }
    
    /**
     * Open the cancel job confirmation modal
     * @param {number} jobId
     */
    function handleCancelJob(jobId) {
        if (!kbId) return;
        cancelJobTarget = jobId;
        showCancelJobModal = true;
    }
    
    /**
     * Confirm cancellation of the job
     */
    async function confirmCancelJob() {
        if (!kbId || !cancelJobTarget || isCancellingJob) return;
        isCancellingJob = true;
        
        try {
            await cancelIngestionJob(kbId, cancelJobTarget);
            // Refresh jobs after cancel
            await loadIngestionJobs(kbId);
            showCancelJobModal = false;
            cancelJobTarget = null;
            closeJobModal();
        } catch (/** @type {unknown} */ err) {
            console.error('Error cancelling job:', err);
            error = err instanceof Error ? err.message : 'Failed to cancel job';
            setTimeout(() => { error = ''; }, 5000);
        } finally {
            isCancellingJob = false;
        }
    }
    
    /**
     * Cancel the cancel job modal
     */
    function cancelCancelJobModal() {
        if (isCancellingJob) return;
        showCancelJobModal = false;
        cancelJobTarget = null;
    }
    
    /**
     * Refresh file statuses manually
     */
    async function refreshFileStatus() {
        if (!kbId) return;
        await loadIngestionJobs(kbId);
    }
    
    /**
     * Refresh the currently selected job's status
     */
    async function refreshSelectedJob() {
        if (!kbId || !selectedJob) return;
        jobActionLoading = true;
        
        try {
            const updatedJob = await getIngestionJobStatus(kbId, selectedJob.id);
            selectedJob = updatedJob;
            // Also refresh the jobs list to keep it in sync
            await loadIngestionJobs(kbId);
        } catch (/** @type {unknown} */ err) {
            console.error('Error refreshing job:', err);
        } finally {
            jobActionLoading = false;
        }
    }
    
    /**
     * Format milliseconds to human readable duration
     * @param {number} ms
     * @returns {string}
     */
    function formatMilliseconds(ms) {
        if (ms < 1000) return `${ms}ms`;
        if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
        const minutes = Math.floor(ms / 60000);
        const seconds = ((ms % 60000) / 1000).toFixed(0);
        return `${minutes}m ${seconds}s`;
    }
    
    /**
     * Format number with thousands separator
     * @param {number} num
     * @returns {string}
     */
    function formatNumber(num) {
        return num.toLocaleString();
    }
    
    /**
     * Format date string for display
     * @param {string | undefined} dateStr
     * @returns {string}
     */
    function formatDate(dateStr) {
        if (!dateStr) return 'N/A';
        try {
            return new Date(dateStr).toLocaleString();
        } catch {
            return dateStr;
        }
    }
    
    /**
     * Format duration in seconds to readable format
     * @param {number | undefined} seconds
     * @returns {string}
     */
    function formatDuration(seconds) {
        if (seconds === undefined || seconds === null) return 'N/A';
        if (seconds < 60) return `${seconds.toFixed(1)}s`;
        const mins = Math.floor(seconds / 60);
        const secs = Math.round(seconds % 60);
        return `${mins}m ${secs}s`;
    }
    
    /**
     * Format file size to readable format
     * @param {number} bytes - File size in bytes
     * @returns {string} Formatted file size
     */
    function formatFileSize(bytes) {
        if (bytes === undefined || bytes === null) return 'N/A';
        
        const units = ['B', 'KB', 'MB', 'GB'];
        let size = bytes;
        let unitIndex = 0;
        
        while (size >= 1024 && unitIndex < units.length - 1) {
            size /= 1024;
            unitIndex++;
        }
        
        return `${size.toFixed(1)} ${units[unitIndex]}`;
    }
    
    /**
     * Open the delete file confirmation modal
     * @param {string} fileId - ID of the file to delete
     * @param {string} [filename] - Optional filename for display
     */
    function handleDeleteFile(fileId, filename = '') {
        if (!kbId) return;
        deleteFileTarget = { id: fileId, filename: filename || fileId };
        showDeleteFileModal = true;
    }
    
    /**
     * Confirm deletion of the file
     */
    async function confirmDeleteFile() {
        if (!kbId || !deleteFileTarget.id || isDeletingFile) return;
        isDeletingFile = true;
        
        try {
            await deleteKnowledgeBaseFile(kbId, deleteFileTarget.id, true);
            // Refresh list
            await loadKnowledgeBase(kbId);
            showDeleteFileModal = false;
            deleteFileTarget = { id: null, filename: '' };
        } catch (err) {
            console.error('Failed to delete file', err);
            error = err instanceof Error ? err.message : 'File deletion failed';
            setTimeout(() => { error = ''; }, 5000);
        } finally {
            isDeletingFile = false;
        }
    }
    
    /**
     * Cancel the delete file modal
     */
    function cancelDeleteFileModal() {
        if (isDeletingFile) return;
        showDeleteFileModal = false;
        deleteFileTarget = { id: null, filename: '' };
    }

    // --- Ingestion Functions (Moved from Modal) ---

    /**
     * Fetches available ingestion plugins
     */
    async function fetchPlugins() {
        loadingPlugins = true;
        pluginsError = '';
        // Assume server is online unless plugin fetch fails with specific error
        // serverOffline = false;
        
        try {
            plugins = await getIngestionPlugins();
            console.log('Fetched plugins:', plugins);
            
            // Select the first plugin by default if available
            if (plugins.length > 0) {
                selectPlugin(0);
            }
        } catch (/** @type {unknown} */ err) {
            console.error('Error fetching plugins:', err);
            pluginsError = err instanceof Error ? err.message : 'Failed to load ingestion plugins';
            if (err instanceof Error && err.message.includes('server offline')) {
                serverOffline = true; // Set server offline if plugin fetch confirms it
            }
        } finally {
            loadingPlugins = false;
        }
    }
    
    /**
     * Resets plugin parameters to their default values
     */
    function resetPluginParams() {
        if (selectedPlugin && selectedPlugin.parameters) {
            /** @type {Record<string, any>} */
            const newParams = {};
            for (const paramName in selectedPlugin.parameters) {
                if (paramName.startsWith('_')) continue; // Skip info-only params
                newParams[paramName] = selectedPlugin.parameters[paramName].default;
            }
            pluginParams = newParams;
        } else {
            pluginParams = {};
        }
    }

    /**
     * Selects a plugin and initializes its parameters
     * @param {number} index - The index of the plugin to select
     */
    function selectPlugin(index) {
        if (index >= 0 && index < plugins.length) {
            selectedPluginIndex = index;
            selectedPlugin = plugins[index];
            advancedMode = false;
            
            resetPluginParams();
            console.log('Selected plugin:', selectedPlugin?.name, 'with params:', pluginParams);
        }
    }
    
    /**
     * Handles file selection
     * @param {Event} event - The file input change event
     */
    function handleFileSelect(/** @type {Event} */ event) {
        /** @type {HTMLInputElement} */
        const input = /** @type {HTMLInputElement} */ (event.target);
        
        if (input.files && input.files.length > 0) {
            selectedFile = input.files[0];
            uploadSuccess = false; // Reset success message on new file selection
            uploadError = '';
            console.log('Selected file:', selectedFile.name, selectedFile.type, selectedFile.size);
        } else {
            selectedFile = null;
        }
    }
    
    /**
     * Updates a plugin parameter value
     * @param {string} paramName - The name of the parameter to update
     * @param {Event} event - The input change event
     */
    function updateParamValue(paramName, /** @type {Event} */ event) {
        const input = /** @type {HTMLInputElement} */ (event.target);
        // Find the parameter definition using the key in the parameters object
        const paramDef = selectedPlugin?.parameters?.[paramName];
        
        if (paramDef) {
            if (paramDef.type === 'integer' || paramDef.type === 'number') {
                pluginParams[paramName] = input.value ? Number(input.value) : paramDef.default;
            } else if (paramDef.type === 'boolean') {
                pluginParams[paramName] = input.checked;
            } else if (paramDef.type === 'array') {
                // Split textarea value by newlines to create an array
                pluginParams[paramName] = input.value
                    ? input.value.split('\n').map(s => s.trim()).filter(s => s !== '')
                    : [];
            } else {
                pluginParams[paramName] = input.value;
            }
            console.log(`Updated param ${paramName} to:`, pluginParams[paramName]);
        }
    }
    
    /**
     * Check if a parameter should be visible based on visible_when conditions
     * @param {IngestionParameterDetail} paramDef - The parameter definition
     * @returns {boolean} Whether the parameter should be shown
     */
    function shouldShowParameter(paramDef) {
        // If no visible_when condition, always show
        if (!paramDef.visible_when) return true;
        
        // Check all conditions in visible_when
        for (const [field, allowedValues] of Object.entries(paramDef.visible_when)) {
            const currentValue = pluginParams[field];
            // If the current value is not in the allowed values array, hide the parameter
            if (!Array.isArray(allowedValues) || !allowedValues.includes(currentValue)) {
                return false;
            }
        }
        return true;
    }
    
    /**
     * Check if a parameter controls visibility of other parameters (has dependents)
     * @param {string} paramName - The parameter name to check
     * @returns {boolean} Whether this parameter has dependent parameters
     */
    function hasVisibleWhenDependents(paramName) {
        if (!selectedPlugin?.parameters) return false;
        
        for (const [, paramDef] of Object.entries(selectedPlugin.parameters)) {
            if (paramDef.visible_when && paramName in paramDef.visible_when) {
                return true;
            }
        }
        return false;
    }
    
    /**
     * Get the label for an enum value using enum_labels if available
     * @param {IngestionParameterDetail} paramDef - The parameter definition
     * @param {string} enumValue - The raw enum value
     * @returns {string} The display label
     */
    function getEnumLabel(paramDef, enumValue) {
        if (paramDef.enum_labels && paramDef.enum_labels[enumValue]) {
            return paramDef.enum_labels[enumValue];
        }
        return enumValue;
    }
    
    /**
     * Validate numeric input against min/max constraints
     * @param {number} value - The input value
     * @param {IngestionParameterDetail} paramDef - The parameter definition
     * @returns {{ valid: boolean, message?: string }} Validation result
     */
    function validateNumericInput(value, paramDef) {
        if (paramDef.min !== undefined && value < paramDef.min) {
            return { valid: false, message: `Minimum value is ${paramDef.min}` };
        }
        if (paramDef.max !== undefined && value > paramDef.max) {
            return { valid: false, message: `Maximum value is ${paramDef.max}` };
        }
        return { valid: true };
    }

    /**
     * Whether this plugin can accept an uploaded file as input.
     * file-ingest plugins require it; non-file plugins may accept it optionally.
     * @param {IngestionPlugin | null} plugin
     * @returns {boolean}
     */
    function pluginCanUseFileUpload(plugin) {
        if (!plugin) return false;
        if (plugin.kind === 'file-ingest') return true;
        return Array.isArray(plugin.supported_file_types) && plugin.supported_file_types.length > 0;
    }

    /**
     * Build file input accept string from plugin-supported extensions.
     * @param {IngestionPlugin | null} plugin
     * @returns {string}
     */
    function getAcceptedFileTypes(plugin) {
        if (!plugin || !Array.isArray(plugin.supported_file_types) || plugin.supported_file_types.length === 0) {
            return '';
        }
        return plugin.supported_file_types.map(ext => `.${ext}`).join(',');
    }
    
    /**
     * Uploads the selected file with the selected plugin
     */
    async function uploadFile() {
        console.log('uploadFile called, selectedFile:', selectedFile?.name, 'selectedPlugin:', selectedPlugin?.name);
        
        if (!selectedFile || !selectedPlugin) {
            uploadError = 'Please select a file and plugin.';
            console.warn('Upload aborted: missing file or plugin');
            return;
        }
        
        uploading = true;
        uploadError = '';
        uploadSuccess = false;
        
        console.log('Upload parameters:', { kbId, fileName: selectedFile.name, fileSize: selectedFile.size, fileType: selectedFile.type, pluginName: selectedPlugin.name, pluginParams });
        
        try {
            const result = await uploadFileWithPlugin(kbId, selectedFile, selectedPlugin.name, pluginParams);
            console.log('Upload result:', result);
            uploadSuccess = true;
            clearWorkspaceDirty(ingestionForm);
            selectedFile = null;
            resetFileInput();
            resetPluginParams();
            // Reload the KB details to show the new file in the list
            await loadKnowledgeBase(kbId);
            // Optionally hide the ingestion box after success
            // showIngestionBox = false;
        } catch (/** @type {unknown} */ err) {
            console.error('Error uploading file:', err);
            uploadError = err instanceof Error ? err.message : 'Failed to upload file';
            if (err instanceof Error && err.message.includes('server offline')) {
                 serverOffline = true;
            }
        } finally {
            uploading = false;
        }
    }

    /** Run a non-file (base / remote) ingestion plugin */
    async function runBaseIngestion() {
        console.log('runBaseIngestion invoked for plugin:', selectedPlugin?.name, 'params:', pluginParams);
        if (!selectedPlugin) {
            uploadError = 'Please select a plugin.';
            return;
        }
        // Guard: if plugin actually requires a file (defensive)
        if (selectedPlugin.kind === 'file-ingest') {
            uploadError = 'Selected plugin requires a file.';
            return;
        }
        uploading = true;
        uploadError = '';
        uploadSuccess = false;
        try {
            const result = await runBaseIngestionPlugin(kbId, selectedPlugin.name, pluginParams);
            console.log('Base ingestion result:', result);
            uploadSuccess = true;
            clearWorkspaceDirty(ingestionForm);
            resetPluginParams();
            await loadKnowledgeBase(kbId);
        } catch (err) {
            console.error('Error running base ingestion:', err);
            uploadError = err instanceof Error ? err.message : 'Failed to run ingestion plugin';
        } finally {
            uploading = false;
        }
    }

    /** Decide which ingestion path to use based on plugin kind */
    function handleSubmitIngestion() {
        if (!selectedPlugin) {
            uploadError = 'Please select a plugin.';
            return;
        }
        // For non-file plugins, use file-ingest path only when the user selected
        // an optional input file. Otherwise keep base-ingest behavior.
        if (selectedPlugin.kind === 'file-ingest' || (!!selectedFile && pluginCanUseFileUpload(selectedPlugin))) {
            uploadFile();
        } else {
            runBaseIngestion();
        }
    }
    
    /**
     * Handle successful file upload (placeholder if needed, main logic moved to uploadFile)
     */
    function handleFileUploaded() {
        console.log('File uploaded event potentially received (now handled in uploadFile)');
        // loadKnowledgeBase(kbId); // Reload is now done in uploadFile
    }

    // --- Query Function ---
    async function handleQuerySubmit() {
        if (!queryText.trim() || !kbId) return; // Basic validation
        
        if (!browser) {
            queryError = 'Querying is only available in the browser.';
            return;
        }

        const token = localStorage.getItem('userToken');
        if (!token) {
            queryError = 'User not authenticated. Please log in.';
            // Optionally, redirect to login or show a more prominent message
            return;
        }

        queryLoading = true;
        queryError = '';
        queryResult = null;

        try {
            const apiUrl = getApiUrl(`/knowledgebases/kb/${kbId}/query`);
            const requestBody = {
                query_text: queryText,
                plugin_name: 'simple_query', // Hardcoded as requested
                plugin_params: {
                    top_k: 3, // Hardcoded default
                    threshold: 0 // Changed from 0.7 to 0
                }
            };
            
            console.log('Sending query request:', { url: apiUrl, body: requestBody });

            const response = await axios.post(apiUrl, requestBody, {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}` // Add Authorization header
                },
                // Removed withCredentials to allow wildcard CORS (no credentialed requests needed; we use Bearer token)
            });
            
            console.log('Query response received:', response.data);

            // Process results: remove source field from metadata for security
            const processedResults = response.data.results?.map((/** @type {QueryResultItem} */ result) => {
                const { source, ...metadataWithoutSource } = result.metadata || {};
                return {
                    ...result,
                    metadata: metadataWithoutSource
                };
            }) || [];

            // Store the processed response data (with source removed from metadata)
            queryResult = {
                ...response.data,
                results: processedResults
            };

        } catch (/** @type {unknown} */ err) {
            console.error('Error performing query:', err);
            // Assuming err is AxiosError
            const axiosError = /** @type {import('axios').AxiosError} */ (err);
            queryError = axiosError.response?.data?.detail || (axiosError instanceof Error ? axiosError.message : 'An unknown error occurred during query.');
            // Check for server offline based on status or specific message if available
            if (axiosError.response?.status === 503 || (axiosError instanceof Error && axiosError.message.includes('server offline'))) {
                serverOffline = true; // Set server offline flag if query fails due to it
            }
        } finally {
            queryLoading = false;
        }
    }

</script>
{#if kb && !loading && !error}
<span hidden data-aac-resource="kb" data-aac-id={kbId} data-aac-tab={activeTab}></span>
{/if}

{#snippet fact(/** @type {string} */ label, /** @type {any} */ value)}
    <div class="min-w-0">
        <dt class="text-xs text-muted">{label}</dt>
        <dd class="mt-0.5 text-sm break-words text-ink">{value}</dd>
    </div>
{/snippet}

{#snippet statusBadge(/** @type {IngestionJob} */ job)}
    <Badge tone={statusTone(job.status)} dot={job.status !== 'processing'} class="capitalize">
        {#if job.status === 'processing'}<Spinner size={11} />{/if}{job.status}
    </Badge>
{/snippet}

{#snippet paramField(/** @type {string} */ paramName)}
    {@const paramDef = /** @type {IngestionParameterDetail} */ (selectedPlugin?.parameters?.[paramName])}
    {@const inputId = `param-${paramName}-inline`}
    <!-- A parameter that only shows for some value of another one is indented under it -->
    <div class="flex flex-col gap-1.5 {paramDef.visible_when ? 'border-l-2 border-line pl-4' : ''}">
        <label for={inputId} class="text-sm font-semibold text-ink">
            {paramName}
            {paramDef.required ? ' *' : ''}
            {#if paramDef.description}
                <span class="font-normal text-muted">({paramDef.description})</span>
            {/if}
            {#if hasVisibleWhenDependents(paramName)}
                <Badge class="ml-1 align-middle">{$_('knowledgeBases.fileUpload.controlsOptions', { default: 'controls options' })}</Badge>
            {/if}
        </label>

        {#if paramDef.enum && Array.isArray(paramDef.enum)}
            <select id={inputId} class={inputClass} value={pluginParams[paramName]} onchange={(e) => updateParamValue(paramName, e)}>
                {#each paramDef.enum as enumValue}
                    <option value={enumValue} selected={pluginParams[paramName] === enumValue}>
                        {getEnumLabel(paramDef, enumValue)}
                    </option>
                {/each}
            </select>
        {:else if paramDef.type === 'boolean'}
            <div class="flex items-center gap-2">
                <input
                    id={inputId}
                    type="checkbox"
                    class="rounded border-line text-accent focus:ring-accent"
                    checked={pluginParams[paramName] === true}
                    onchange={(e) => updateParamValue(paramName, e)}
                />
                <label for={inputId} class="text-sm text-muted">
                    {paramDef.default ? 'Enabled' : 'Disabled'} by default
                </label>
            </div>
        {:else if paramDef.type === 'integer' || paramDef.type === 'number'}
            <input
                id={inputId}
                type="number"
                class="{inputClass} tabular-nums sm:max-w-48"
                value={pluginParams[paramName]}
                placeholder={paramDef.default !== undefined && paramDef.default !== null ? paramDef.default.toString() : ''}
                min={paramDef.min}
                max={paramDef.max}
                onchange={(e) => updateParamValue(paramName, e)}
            />
            {#if paramDef.min !== undefined || paramDef.max !== undefined}
                <p class="text-xs text-muted tabular-nums">
                    {#if paramDef.min !== undefined && paramDef.max !== undefined}
                        Range: {paramDef.min} - {paramDef.max}
                    {:else if paramDef.min !== undefined}
                        Minimum: {paramDef.min}
                    {:else}
                        Maximum: {paramDef.max}
                    {/if}
                </p>
            {/if}
        {:else if paramDef.type === 'array'}
            <textarea
                id={inputId}
                rows="3"
                class={inputClass}
                value={Array.isArray(pluginParams[paramName]) ? pluginParams[paramName].join('\n') : pluginParams[paramName] || ''}
                placeholder={paramDef.description || 'Enter values, one per line'}
                onchange={(e) => updateParamValue(paramName, e)}
            ></textarea>
            <p class="text-xs text-muted">Enter values separated by new lines.</p>
        {:else if paramDef.type === 'long-string'}
            <textarea
                id={inputId}
                rows="4"
                class={inputClass}
                value={pluginParams[paramName] || ''}
                placeholder={paramDef.default !== undefined && paramDef.default !== null ? paramDef.default.toString() : (paramDef.description || '')}
                onchange={(e) => updateParamValue(paramName, e)}
            ></textarea>
        {:else}
            <input
                id={inputId}
                type="text"
                class={inputClass}
                value={pluginParams[paramName]}
                placeholder={paramDef.default !== undefined && paramDef.default !== null ? paramDef.default.toString() : ''}
                onchange={(e) => updateParamValue(paramName, e)}
            />
        {/if}

        {#if paramDef.help_text}
            <p class="text-xs text-muted">{paramDef.help_text}</p>
        {/if}
    </div>
{/snippet}

<div class="flex flex-col gap-5">
    <PageHeader
        title={kb?.name || $_('knowledgeBases.detailTitle', { default: 'Knowledge Base Details' })}
        description={kb
            ? kb.description || $_('knowledgeBases.detail.noDescription', { default: 'No description provided.' })
            : $_('knowledgeBases.detailDescription', { default: 'View details and manage files for this knowledge base.' })}
        crumbs={[{ label: $_('knowledgeBases.pageTitle', { default: 'Knowledge Bases' }), href: `${base}/knowledgebases` }]}
    >
        {#snippet meta()}
            {#if kb}
                {#if kb.metadata?.access_control}
                    <Badge tone={kb.metadata.access_control === 'private' ? 'neutral' : 'success'} class="capitalize">{kb.metadata.access_control}</Badge>
                {/if}
                {#if kb.can_modify !== true}
                    <Badge>{$_('knowledgeBases.list.readOnly', { default: 'Read-Only' })}</Badge>
                {/if}
            {/if}
        {/snippet}
    </PageHeader>

    {#if loading}
        <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
            <Spinner />{$_('knowledgeBases.detail.loading', { default: 'Loading knowledge base details...' })}
        </p>
    {:else if error && !kb}
        <Alert tone="danger" title={serverOffline ? $_('knowledgeBases.detail.serverOffline', { default: 'Knowledge Base Server Offline' }) : ''}>
            {#if serverOffline}
                {$_('knowledgeBases.detail.tryAgainLater', { default: 'Please try again later or contact an administrator.' })}
            {:else}
                {error}
            {/if}
            {#snippet actions()}
                <Button size="sm" onclick={() => loadKnowledgeBase(kbId)}>{$_('knowledgeBases.detail.retry', { default: 'Retry' })}</Button>
            {/snippet}
        </Alert>
    {:else if kb}
        {#if error}
            <Alert tone="danger">{error}</Alert>
        {/if}

        <!-- The section heading end-to-end tests and screen readers land on; the visible title is the knowledge base's name. -->
        <h2 class="sr-only">{$_('knowledgeBases.detailTitle', { default: 'Knowledge Base Details' })}</h2>

        <!--
            Looks like the kit's Tabs, but built from plain buttons with aria-pressed: end-to-end tests
            find these switches with getByRole('button', { name: 'Files' | 'Ingest Content' | 'Query' }).
        -->
        <div role="group" aria-label={kb.name} class="flex gap-5 overflow-x-auto border-b border-line">
            {#each detailTabs as tab (tab.id)}
                <button
                    type="button"
                    aria-pressed={activeTab === tab.id}
                    onclick={() => selectTab(tab.id)}
                    class="-mb-px cursor-pointer border-b-2 py-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent
                    {activeTab === tab.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}"
                >
                    {tab.label}
                </button>
            {/each}
        </div>

        {#if activeTab === 'files'}
            <section class="overflow-hidden rounded-xl border border-line bg-surface">
                <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-2">
                    <p class="text-sm text-muted" role="status">
                        {#if loadingJobs}
                            <span class="inline-flex items-center gap-2"><Spinner size={14} />{$_('knowledgeBases.detail.loadingStatus', { default: 'Loading status...' })}</span>
                        {:else if jobsError}
                            <span class="inline-flex items-center gap-1.5 text-warn"><Icon name="warning" size={15} />{jobsError}</span>
                        {:else}
                            <span class="font-semibold text-ink tabular-nums">{kb.files?.length || 0}</span>
                            {$_('knowledgeBases.detail.filesCount', { default: 'files' })}
                        {/if}
                    </p>
                    <Button size="sm" onclick={refreshFileStatus} disabled={loadingJobs}>
                        <Icon name="refresh" size={14} class={loadingJobs ? 'animate-spin' : ''} />{$_('knowledgeBases.detail.refreshStatus', { default: 'Refresh Status' })}
                    </Button>
                </div>

                {#if kb.files && kb.files.length > 0}
                    <div class="overflow-x-auto">
                        <table class={tableClass.table}>
                            <thead>
                                <tr class="border-t border-line">
                                    <th scope="col" class={tableClass.th}>{$_('knowledgeBases.detail.fileNameColumn', { default: 'File Name' })}</th>
                                    <th scope="col" class="{tableClass.th} hidden sm:table-cell">{$_('knowledgeBases.detail.fileSizeColumn', { default: 'Size' })} <span class="font-medium">/ {$_('knowledgeBases.detail.fileTypeColumn', { default: 'Type' })}</span></th>
                                    <th scope="col" class={tableClass.th}>{$_('knowledgeBases.detail.fileStatusColumn', { default: 'Status' })}</th>
                                    <th scope="col" class="{tableClass.th} text-right">{$_('knowledgeBases.detail.fileActionsColumn', { default: 'Actions' })}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {#each kb.files as file (file.id)}
                                    {@const job = getJobForFile(file.filename, file.id)}
                                    {@const moodleOrigin = moodleSource(job)}
                                    <tr class={tableClass.tr}>
                                        <td class={tableClass.td}>
                                            {#if file.file_url}
                                                <a
                                                    href={knowledgeBaseFileUrl(file.file_url)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    class="line-clamp-2 font-semibold [overflow-wrap:anywhere] text-accent hover:underline"
                                                    title={file.filename}
                                                >
                                                    {file.filename}
                                                </a>
                                            {:else}
                                                <span class="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={file.filename}>{file.filename}</span>
                                            {/if}
                                            {#if moodleOrigin}
                                                <a class="line-clamp-1 text-xs [overflow-wrap:anywhere] text-muted underline hover:text-ink" href={moodleOrigin.source_url} target="_blank" rel="noopener noreferrer" title={moodleOrigin.title}>Moodle: {moodleOrigin.title}</a>
                                            {/if}
                                        </td>
                                        <td class="{tableClass.td} hidden sm:table-cell">
                                            <div class="whitespace-nowrap text-muted tabular-nums">{file.size ? formatFileSize(file.size) : 'N/A'}</div>
                                            <div class="max-w-24 truncate text-xs text-muted sm:max-w-40" title={file.content_type || ''}>{file.content_type || 'Unknown'}</div>
                                        </td>
                                        <td class={tableClass.td}>
                                            {#if job}
                                                <button
                                                    type="button"
                                                    onclick={() => openJobModal(job)}
                                                    class="cursor-pointer rounded-full hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                                                    title={$_('knowledgeBases.detail.statusDetailsHint', { default: 'Click for details' })}
                                                >
                                                    {@render statusBadge(job)}
                                                </button>
                                            {:else if loadingJobs}
                                                <span class="text-xs text-muted">{$_('knowledgeBases.detail.loadingShort', { default: 'Loading...' })}</span>
                                            {:else}
                                                <Badge>{$_('knowledgeBases.detail.statusUnknown', { default: 'Unknown' })}</Badge>
                                            {/if}
                                            <!-- Size and type have their own column on wider screens. -->
                                            <div class="mt-1 text-xs text-muted sm:hidden">
                                                <div class="tabular-nums">{file.size ? formatFileSize(file.size) : 'N/A'}</div>
                                                <div class="max-w-24 truncate" title={file.content_type || ''}>{file.content_type || 'Unknown'}</div>
                                            </div>
                                        </td>
                                        <td class="{tableClass.td} text-right">
                                            {#if kb.can_modify === true}
                                                <Button variant="ghost" size="sm" iconOnly title={$_('knowledgeBases.detail.fileDeleteButton', { default: 'Delete' })} aria-label={$_('knowledgeBases.detail.fileDeleteButton', { default: 'Delete' })} onclick={() => handleDeleteFile(file.id, file.filename)}>
                                                    <Icon name="trash" size={15} />
                                                </Button>
                                            {/if}
                                        </td>
                                    </tr>
                                {/each}
                            </tbody>
                        </table>
                    </div>
                {:else}
                    <div class="border-t border-line">
                        <EmptyState title={$_('knowledgeBases.detail.noFiles', { default: 'No files have been uploaded to this knowledge base.' })} />
                    </div>
                {/if}
            </section>
        {/if}

        {#if activeTab === 'ingest'}
            {#key selectedPlugin?.kind}
                {#if loadingPlugins}
                    <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status">
                        <Spinner />{$_('knowledgeBases.fileUpload.loadingPlugins', { default: 'Loading ingestion plugins...' })}
                    </p>
                {:else if pluginsError}
                    <Alert tone="danger">
                        {pluginsError}
                        {#snippet actions()}
                            <Button size="sm" onclick={fetchPlugins}>{$_('knowledgeBases.detail.retry', { default: 'Retry' })}</Button>
                        {/snippet}
                    </Alert>
                {:else if plugins.length === 0}
                    <div class="rounded-xl border border-line bg-surface">
                        <EmptyState title={$_('knowledgeBases.fileUpload.noPlugins', { default: 'No ingestion plugins are available.' })} />
                    </div>
                {:else}
                    <form
                        bind:this={ingestionForm}
                        onsubmit={(e) => { e.preventDefault(); handleSubmitIngestion(); }}
                        class="w-full max-w-3xl overflow-hidden rounded-xl border border-line bg-surface"
                    >
                        <div class="flex flex-col gap-4 px-5 py-4">
                            <h2 class="text-sm font-bold text-ink">
                                {selectedPlugin?.kind === 'file-ingest'
                                    ? $_('knowledgeBases.fileUpload.sectionTitle', { default: 'Upload and Ingest New File' })
                                    : $_('knowledgeBases.fileUpload.sectionTitleBase', { default: 'Configure and Run Ingestion' })}
                            </h2>

                            <Field id="plugin-select-inline" label={$_('knowledgeBases.fileUpload.pluginLabel', { default: 'Ingestion Plugin' })}>
                                <select
                                    id="plugin-select-inline"
                                    class={inputClass}
                                    onchange={(/** @type {Event} */ e) => {
                                        const select = /** @type {HTMLSelectElement} */ (e.target);
                                        if (select && select.value) {
                                            selectPlugin(parseInt(select.value));
                                        }
                                    }}
                                >
                                    {#each plugins as plugin, i}
                                        <option value={i} selected={i === selectedPluginIndex}>
                                            {plugin.name} - {plugin.description}
                                        </option>
                                    {/each}
                                </select>
                            </Field>

                            <!-- Required for file-ingest plugins, optional for other plugins that accept a file -->
                            {#if pluginCanUseFileUpload(selectedPlugin)}
                                <Field
                                    id="file-upload-input-inline"
                                    label={selectedPlugin?.kind === 'file-ingest'
                                        ? $_('knowledgeBases.fileUpload.fileLabel', { default: 'Select File' })
                                        : $_('knowledgeBases.fileUpload.optionalFileLabel', { default: 'Optional File Input' })}
                                    help={selectedPlugin?.kind !== 'file-ingest'
                                        ? $_('knowledgeBases.fileUpload.optionalFileHelp', { default: 'Optional: If a file is selected, ingestion runs through the file-upload path. Leave empty to run direct ingestion.' })
                                        : ''}
                                >
                                    <input
                                        id="file-upload-input-inline"
                                        type="file"
                                        class="block w-full cursor-pointer text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink hover:file:border-muted"
                                        onchange={handleFileSelect}
                                        required={selectedPlugin?.kind === 'file-ingest'}
                                        accept={getAcceptedFileTypes(selectedPlugin)}
                                    />
                                    {#if selectedFile}
                                        <p class="text-sm text-ink tabular-nums">{selectedFile.name} ({formatFileSize(selectedFile.size)})</p>
                                    {/if}
                                </Field>
                            {/if}

                            <!-- Plugin notices (parameters whose name starts with _) -->
                            {#if selectedPlugin?.parameters}
                                {#each Object.entries(selectedPlugin.parameters).filter(([name]) => name.startsWith('_')) as [paramName, paramDef] (paramName)}
                                    <Alert tone="warn" title={paramName.replace(/^_/, '').replace(/_/g, ' ')}>
                                        {paramDef.description || paramDef.default || ''}
                                    </Alert>
                                {/each}
                            {/if}
                        </div>

                        {#if selectedPlugin && selectedPlugin.parameters && visibleParamKeys.length > 0}
                            <div class="flex flex-col gap-4 border-t border-line px-5 py-4">
                                <h3 class="text-sm font-bold text-ink">{$_('knowledgeBases.fileUpload.parametersLabel', { default: 'Plugin Parameters' })}</h3>

                                {#each basicParamKeys as paramName (paramName)}
                                    {@render paramField(paramName)}
                                {/each}

                                <!-- Parameters that already have a default value: most people never touch them -->
                                {#if hasAdvancedParams}
                                    <details bind:open={advancedMode} class={basicParamKeys.length ? 'border-t border-line pt-3' : ''}>
                                        <summary class="cursor-pointer text-sm font-semibold text-muted hover:text-ink">
                                            {$_('knowledgeBases.fileUpload.advancedMode', { default: 'Advanced' })}
                                        </summary>
                                        <div class="mt-4 flex flex-col gap-4">
                                            {#each advancedParamKeys as paramName (paramName)}
                                                {@render paramField(paramName)}
                                            {/each}
                                        </div>
                                    </details>
                                {/if}
                            </div>
                        {/if}

                        <!-- Form footer. `div.border-t > div.px-4 button` is how end-to-end tests reach "Run Ingestion". -->
                        <div class="border-t border-line">
                            <div class="flex flex-wrap items-center justify-end gap-3 px-4 py-3 sm:px-5">
                                {#if uploadSuccess}
                                    <Alert tone="success" class="flex-1">
                                        {$_('knowledgeBases.fileUpload.success', { default: 'File uploaded and ingestion started successfully!' })}
                                    </Alert>
                                {/if}
                                {#if uploadError}
                                    <Alert tone="danger" class="flex-1">{uploadError}</Alert>
                                {/if}
                                <Button
                                    variant="primary"
                                    type="submit"
                                    class="shrink-0"
                                    disabled={(!selectedPlugin) || uploading || (selectedPlugin?.kind === 'file-ingest' && !selectedFile)}
                                >
                                    {#if uploading}
                                        <Spinner />{$_('knowledgeBases.fileUpload.uploadingButton', { default: 'Uploading...' })}
                                    {:else if selectedPlugin?.kind === 'file-ingest'}
                                        <Icon name="upload" />{$_('knowledgeBases.fileUpload.uploadButton', { default: 'Upload File' })}
                                    {:else}
                                        <Icon name="play" size={15} />{$_('knowledgeBases.fileUpload.runButton', { default: 'Run Ingestion' })}
                                    {/if}
                                </Button>
                            </div>
                        </div>
                    </form>
                {/if}
            {/key}
        {/if}

        {#if activeTab === 'query'}
            <Card title={$_('knowledgeBases.detail.query.title', { default: 'Query Knowledge Base' })} class="w-full max-w-3xl">
                <form data-aac-transient onsubmit={(e) => { e.preventDefault(); handleQuerySubmit(); }} class="flex flex-col gap-4">
                    <Field id="query-text" label={$_('knowledgeBases.detail.query.inputLabel', { default: 'Enter your query:' })}>
                        <textarea id="query-text" rows="3" class={inputClass} bind:value={queryText} required></textarea>
                    </Field>
                    <div>
                        <Button variant="primary" type="submit" disabled={queryLoading || !queryText.trim()}>
                            {#if queryLoading}
                                <Spinner />{$_('knowledgeBases.detail.query.loadingButton', { default: 'Querying...' })}
                            {:else}
                                <Icon name="search" size={16} />{$_('knowledgeBases.detail.query.submitButton', { default: 'Submit Query' })}
                            {/if}
                        </Button>
                    </div>
                </form>
            </Card>

            {#if queryLoading}
                <p class="flex items-center gap-2 text-sm text-muted" role="status">
                    <Spinner />{$_('knowledgeBases.detail.query.loadingResults', { default: 'Fetching results...' })}
                </p>
            {/if}

            {#if queryError}
                <Alert tone="danger" title={$_('knowledgeBases.detail.query.errorTitle', { default: 'Error:' })} class="max-w-3xl">
                    <span class="whitespace-pre-wrap">{queryError}</span>
                </Alert>
            {/if}

            {#if queryResult}
                <section class="flex w-full max-w-3xl flex-col gap-3">
                    <h2 class="text-sm font-bold text-ink">{$_('knowledgeBases.detail.query.resultsTitle', { default: 'Query Results:' })}</h2>

                    {#if queryResult.results && queryResult.results.length > 0}
                        {#each queryResult.results as result, i}
                            <article class="flex flex-col gap-3 rounded-xl border border-line bg-surface px-5 py-4">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <h3 class="text-sm font-semibold text-ink">
                                        {$_('knowledgeBases.detail.query.resultItemTitle', { default: 'Result' })} {i + 1}
                                    </h3>
                                    <Badge class="tabular-nums">
                                        {$_('knowledgeBases.detail.query.similarityLabel', { default: 'Similarity:' })} {result.similarity.toFixed(4)}
                                    </Badge>
                                </div>

                                {#if result.metadata?.file_url && result.metadata?.filename}
                                    <a
                                        href={knowledgeBaseFileUrl(result.metadata.file_url)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="inline-flex min-w-0 items-center gap-1.5 self-start text-sm font-semibold text-accent hover:underline"
                                        title={`Open file: ${result.metadata.original_filename || result.metadata.filename}`}
                                    >
                                        <Icon name="file" size={15} /><span class="truncate">{result.metadata.original_filename || result.metadata.filename}</span>
                                    </a>
                                {/if}

                                <div>
                                    <p class="mb-1 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.query.contentLabel', { default: 'Content:' })}</p>
                                    <div class="rounded-lg bg-canvas px-3 py-2 text-sm break-words whitespace-pre-wrap text-ink">{result.data}</div>
                                </div>

                                <details>
                                    <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">{$_('knowledgeBases.detail.query.metadataLabel', { default: 'Metadata:' })}</summary>
                                    <pre class="mt-2 overflow-x-auto rounded-lg bg-canvas p-3 font-mono text-xs whitespace-pre-wrap text-ink">{JSON.stringify(result.metadata, null, 2)}</pre>
                                </details>
                            </article>
                        {/each}
                    {:else}
                        <div class="rounded-xl border border-line bg-surface">
                            <EmptyState title={$_('knowledgeBases.detail.query.noResults', { default: 'No relevant results found for your query.' })} />
                        </div>
                    {/if}

                    <!-- Raw response, for debugging -->
                    <details>
                        <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">{$_('knowledgeBases.detail.query.showRawJson', { default: 'Show Raw JSON Response' })}</summary>
                        <pre class="mt-2 overflow-x-auto rounded-lg border border-line bg-surface p-3 font-mono text-xs whitespace-pre-wrap text-ink">{JSON.stringify(queryResult, null, 2)}</pre>
                    </details>
                </section>
            {/if}
        {/if}

        <p class="px-1 text-xs text-muted">
            {#if kb.owner}{$_('knowledgeBases.detail.ownerLabel', { default: 'Owner' })}: {kb.owner} · {/if}
            {#if kb.created_at}{$_('knowledgeBases.detail.createdLabel', { default: 'Created' })}: <span class="tabular-nums">{new Date(kb.created_at * 1000).toLocaleString()}</span> · {/if}
            {$_('knowledgeBases.detail.idLabel', { default: 'ID' })} <span class="font-mono break-all">{kb.id}</span>
        </p>
    {:else}
        <div class="rounded-xl border border-line bg-surface">
            <EmptyState title={$_('knowledgeBases.detail.noData', { default: 'No knowledge base data available.' })} />
        </div>
    {/if}
</div>

<!-- Job detail dialog. `busy` while the cancel confirmation is open, so Escape only closes the one on top. -->
<Dialog
    open={showJobModal && !!selectedJob}
    id="kb-job"
    size="lg"
    title={$_('knowledgeBases.detail.jobModal.title', { default: 'Ingestion Job Details' })}
    onclose={closeJobModal}
    busy={showCancelJobModal}
>
    {#if selectedJob}
        <div class="flex flex-col gap-5">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                {@render statusBadge(selectedJob)}
                <span class="min-w-0 text-sm font-semibold break-words text-ink">{selectedJob.original_filename}</span>
            </div>

            {#if selectedJob.progress && (selectedJob.status === 'processing' || selectedJob.status === 'pending')}
                <section>
                    <div class="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <h4 class="font-semibold text-ink">
                            {#if (selectedJob.progress.total ?? 0) > 1}
                                <span class="tabular-nums">{selectedJob.progress.current || 0} / {selectedJob.progress.total || 0}</span> chunks added
                            {:else}
                                {$_('knowledgeBases.detail.jobModal.progress', { default: 'Progress' })}
                            {/if}
                        </h4>
                        {#if (selectedJob.progress.total ?? 0) > 1 || (selectedJob.progress.percentage ?? 0) > 0}
                            <span class="text-muted tabular-nums">{(selectedJob.progress.percentage || 0).toFixed(1)}%</span>
                        {/if}
                    </div>
                    <div class="h-2 w-full overflow-hidden rounded-full bg-sunken">
                        <div class="h-2 rounded-full bg-accent transition-all duration-300" style="width: {selectedJob.progress.percentage || 0}%"></div>
                    </div>
                    <p class="mt-1.5 text-sm text-muted">{selectedJob.progress.message || 'Processing...'}</p>
                </section>
            {/if}

            {#if selectedJob.status === 'failed' && (selectedJob.error_message || selectedJob.error_details)}
                <section class="flex flex-col gap-2">
                    <Alert tone="danger" title={$_('knowledgeBases.detail.jobModal.errorDetails', { default: 'Error Details' })}>
                        {selectedJob.error_message || ''}
                    </Alert>
                    {#if selectedJob.error_details}
                        <details>
                            <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">{$_('knowledgeBases.detail.jobModal.showTechnical', { default: 'Show technical details' })}</summary>
                            <pre class="mt-2 overflow-x-auto rounded-lg bg-canvas p-3 font-mono text-xs whitespace-pre-wrap text-ink">{JSON.stringify(selectedJob.error_details, null, 2)}</pre>
                        </details>
                    {/if}
                </section>
            {/if}

            <section>
                <h4 class="mb-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.fileInformation', { default: 'File Information' })}</h4>
                <dl class="grid grid-cols-2 gap-x-4 gap-y-3">
                    {@render fact($_('knowledgeBases.detail.jobModal.filename', { default: 'Filename' }), selectedJob.original_filename)}
                    {@render fact($_('knowledgeBases.detail.jobModal.size', { default: 'Size' }), selectedJob.file_size ? formatFileSize(selectedJob.file_size) : 'N/A')}
                    {@render fact($_('knowledgeBases.detail.jobModal.contentType', { default: 'Content Type' }), selectedJob.content_type || 'N/A')}
                    {@render fact($_('knowledgeBases.detail.jobModal.plugin', { default: 'Plugin' }), selectedJob.plugin_name)}
                </dl>
            </section>

            <section>
                <h4 class="mb-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.processingDetails', { default: 'Processing Details' })}</h4>
                <dl class="grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums">
                    {@render fact($_('knowledgeBases.detail.jobModal.jobId', { default: 'Job ID' }), `#${selectedJob.id}`)}
                    {@render fact($_('knowledgeBases.detail.jobModal.documentsCreated', { default: 'Documents Created' }), selectedJob.document_count || 0)}
                    {@render fact($_('knowledgeBases.detail.jobModal.created', { default: 'Created' }), formatDate(selectedJob.created_at))}
                    {@render fact($_('knowledgeBases.detail.jobModal.duration', { default: 'Duration' }), formatDuration(selectedJob.processing_duration_seconds))}
                    {#if selectedJob.processing_started_at}
                        {@render fact($_('knowledgeBases.detail.jobModal.started', { default: 'Started' }), formatDate(selectedJob.processing_started_at))}
                    {/if}
                    {#if selectedJob.processing_completed_at}
                        {@render fact($_('knowledgeBases.detail.jobModal.completed', { default: 'Completed' }), formatDate(selectedJob.processing_completed_at))}
                    {/if}
                </dl>
            </section>

            {#if selectedJob.processing_stats}
                {@const stats = selectedJob.processing_stats}
                <section>
                    <h4 class="mb-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.processingStatistics', { default: 'Processing Statistics' })}</h4>
                    <dl class="grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums">
                        {@render fact($_('knowledgeBases.detail.jobModal.contentLength', { default: 'Content Length' }), `${formatNumber(stats.content_length)} characters`)}
                        {#if stats.chunk_stats}
                            {@render fact($_('knowledgeBases.detail.jobModal.chunks', { default: 'Chunks' }), `${stats.chunk_stats.count} (avg ${Math.round(stats.chunk_stats.avg_size)} chars)`)}
                        {/if}
                        {#if stats.chunking_strategy}
                            {@render fact($_('knowledgeBases.detail.jobModal.chunkingStrategy', { default: 'Chunking Strategy' }), stats.chunking_strategy)}
                        {/if}
                        {@render fact($_('knowledgeBases.detail.jobModal.imagesExtracted', { default: 'Images Extracted' }), stats.images_extracted)}
                        {#if stats.llm_calls && stats.llm_calls.length > 0}
                            {@render fact($_('knowledgeBases.detail.jobModal.llmCalls', { default: 'LLM API Calls' }), `${stats.llm_calls.length} (${stats.images_with_llm_descriptions} successful)`)}
                            {@render fact($_('knowledgeBases.detail.jobModal.llmTime', { default: 'Total LLM Time' }), formatMilliseconds(stats.total_llm_duration_ms))}
                        {/if}
                    </dl>

                    {#if stats.llm_calls && stats.llm_calls.length > 0}
                        <details class="mt-3">
                            <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">Show LLM call details ({stats.llm_calls.length} calls)</summary>
                            <ul class="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto text-xs">
                                {#each stats.llm_calls as call}
                                    <li class="flex items-center justify-between gap-2 rounded-md bg-canvas px-2 py-1 {call.success ? 'text-ink' : 'text-danger'}">
                                        <span class="min-w-0 flex-1 truncate font-mono">{call.image}</span>
                                        <span class="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
                                            {formatMilliseconds(call.duration_ms)}
                                            {#if call.tokens_used}<span class="text-muted">({call.tokens_used} tokens)</span>{/if}
                                            <Icon name={call.success ? 'check' : 'close'} size={12} class={call.success ? 'text-success' : 'text-danger'} />
                                        </span>
                                    </li>
                                {/each}
                            </ul>
                        </details>
                    {/if}
                </section>

                {#if stats.stage_timings && stats.stage_timings.length > 0}
                    <section>
                        <h4 class="mb-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.processingLog', { default: 'Processing Log' })}</h4>
                        <div class="overflow-x-auto rounded-lg border border-line">
                            <table class="min-w-full text-left text-sm">
                                <thead>
                                    <tr>
                                        <th class="px-3 py-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.stage', { default: 'Stage' })}</th>
                                        <th class="px-3 py-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.duration', { default: 'Duration' })}</th>
                                        <th class="px-3 py-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.details', { default: 'Details' })}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {#each stats.stage_timings as stage}
                                        <tr class="border-t border-line">
                                            <td class="px-3 py-2 font-semibold text-ink capitalize">{stage.stage.replace(/_/g, ' ')}</td>
                                            <td class="px-3 py-2 font-mono text-xs whitespace-nowrap text-muted">{formatMilliseconds(stage.duration_ms)}</td>
                                            <td class="px-3 py-2 [overflow-wrap:anywhere] text-muted">{stage.message}</td>
                                        </tr>
                                    {/each}
                                </tbody>
                            </table>
                        </div>
                    </section>
                {/if}

                {#if stats.output_files && (stats.output_files.markdown_url || stats.output_files.images_folder_url || stats.output_files.original_file_url)}
                    <section>
                        <h4 class="mb-2 text-xs font-semibold text-muted">{$_('knowledgeBases.detail.jobModal.outputArtifacts', { default: 'Output Artifacts' })}</h4>
                        <div class="flex flex-wrap gap-2">
                            {#if stats.output_files.markdown_url}
                                <Button size="sm" href={knowledgeBaseFileUrl(stats.output_files.markdown_url)} target="_blank" rel="noopener noreferrer">
                                    Markdown<Icon name="external" size={13} />
                                </Button>
                            {/if}
                            {#if stats.output_files.images_folder_url}
                                <Button size="sm" href={knowledgeBaseFileUrl(stats.output_files.images_folder_url)} target="_blank" rel="noopener noreferrer">
                                    Images ({stats.images_extracted})<Icon name="external" size={13} />
                                </Button>
                            {/if}
                            {#if stats.output_files.original_file_url}
                                <Button size="sm" href={knowledgeBaseFileUrl(stats.output_files.original_file_url)} target="_blank" rel="noopener noreferrer">
                                    Original<Icon name="external" size={13} />
                                </Button>
                            {/if}
                        </div>
                    </section>
                {/if}

                {#if stats.markdown_preview}
                    <details>
                        <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">Markdown Preview (first 2000 chars)</summary>
                        <pre class="mt-2 max-h-64 overflow-auto rounded-lg bg-canvas p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink">{stats.markdown_preview}</pre>
                    </details>
                {/if}
            {/if}

            {#if selectedJob.plugin_params && Object.keys(selectedJob.plugin_params).length > 0}
                <details>
                    <summary class="cursor-pointer text-xs font-semibold text-muted hover:text-ink">{$_('knowledgeBases.fileUpload.parametersLabel', { default: 'Plugin Parameters' })}</summary>
                    <pre class="mt-2 overflow-x-auto rounded-lg bg-canvas p-3 font-mono text-xs whitespace-pre-wrap text-ink">{JSON.stringify(selectedJob.plugin_params, null, 2)}</pre>
                </details>
            {/if}
        </div>
    {/if}

    {#snippet footer()}
        {#if selectedJob}
            <Button onclick={refreshSelectedJob} disabled={jobActionLoading} title="Refresh job status">
                <Icon name="refresh" size={15} class={jobActionLoading ? 'animate-spin' : ''} />{$_('knowledgeBases.detail.refreshStatus', { default: 'Refresh Status' })}
            </Button>
            {#if (selectedJob.status === 'pending' || selectedJob.status === 'processing') && kb?.can_modify === true}
                <Button onclick={() => selectedJob && handleCancelJob(selectedJob.id)} disabled={jobActionLoading}>
                    {$_('knowledgeBases.detail.jobModal.cancelJob', { default: 'Cancel Job' })}
                </Button>
            {/if}
            {#if selectedJob.status === 'failed' && kb?.can_modify === true}
                <Button variant="primary" onclick={() => selectedJob && handleRetryJob(selectedJob.id)} disabled={jobActionLoading}>
                    {#if jobActionLoading}<Spinner />{/if}{$_('knowledgeBases.detail.jobModal.retry', { default: 'Retry Ingestion' })}
                </Button>
            {/if}
        {/if}
    {/snippet}
</Dialog>

<!-- Delete File Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showDeleteFileModal}
    bind:isLoading={isDeletingFile}
    title={$_('knowledgeBases.detail.deleteFileTitle', { default: 'Delete File' })}
    message={$_('knowledgeBases.detail.confirmDeleteFile', { values: { filename: deleteFileTarget.filename }, default: `Delete file "${deleteFileTarget.filename}" and all its embeddings? This action cannot be undone.` })}
    confirmText={$_('common.delete', { default: 'Delete' })}
    variant="danger"
    onconfirm={confirmDeleteFile}
    oncancel={cancelDeleteFileModal}
/>

<!-- Cancel Job Confirmation Modal -->
<ConfirmationModal
    bind:isOpen={showCancelJobModal}
    bind:isLoading={isCancellingJob}
    title={$_('knowledgeBases.detail.cancelJobTitle', { default: 'Cancel Ingestion Job' })}
    message={$_('knowledgeBases.detail.confirmCancelJob', { default: 'Are you sure you want to cancel this ingestion job? The job will be stopped and any progress will be lost.' })}
    confirmText={$_('common.cancel', { default: 'Cancel Job' })}
    variant="warning"
    onconfirm={confirmCancelJob}
    oncancel={cancelCancelJobModal}
/>

<!-- Notification Modal (replaces browser alert() dialogs) -->
<NotificationModal
    bind:isOpen={notification.isOpen}
    title={notification.title}
    message={notification.message}
    variant={notification.variant}
    onclose={() => { notification.isOpen = false; }}
/>
