<script module>
    // Small pieces of markup that several sections of organization administration render.
    import { Spinner } from '$lib/ui';

    export { sectionHead, loadingLine, modelChips };
</script>

{#snippet sectionHead(/** @type {string} */ title, /** @type {string} */ description)}
    <div class="min-w-0">
        <h2 class="text-base font-bold text-ink">{title}</h2>
        {#if description}<p class="mt-0.5 max-w-prose text-sm text-muted">{description}</p>{/if}
    </div>
{/snippet}

{#snippet loadingLine(/** @type {string} */ text)}
    <p class="flex items-center justify-center gap-2 py-10 text-sm text-muted" role="status"><Spinner />{text}</p>
{/snippet}

{#snippet modelChips(/** @type {string[]} */ models, /** @type {string} */ defaultModel, /** @type {number} */ limit)}
    <div class="flex flex-wrap gap-1">
        {#each models.slice(0, limit) as model (model)}
            <span class="rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink {defaultModel && model === defaultModel ? 'ring-1 ring-accent' : ''}">{model}</span>
        {/each}
        {#if models.length > limit}
            <span class="px-1.5 py-0.5 text-xs text-muted">+{models.length - limit} more</span>
        {/if}
    </div>
{/snippet}
