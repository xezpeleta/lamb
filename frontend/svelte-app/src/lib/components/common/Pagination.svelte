<script>
  import { Icon } from '$lib/ui';
  import { createEventDispatcher } from 'svelte';
  import { _, locale } from '$lib/i18n';

  const dispatch = createEventDispatcher();
  
  /**
   * Pagination Component
   * 
   * Provides page navigation, items per page selection, and results display.
   * Pure UI component - state management handled by parent.
   * 
   * @component
   */
  
  // Props - must destructure all props in a single $props() call
  let { 
    /** @type {number} Current page (1-indexed) */
    currentPage = 1,
    /** @type {number} Total number of pages */
    totalPages = 1,
    /** @type {number} Total number of items (across all pages) */
    totalItems = 0,
    /** @type {number} Items per page */
    itemsPerPage = 10,
    /** @type {number[]} Available items per page options */
    itemsPerPageOptions = [5, 10, 25, 50, 100]
  } = $props();
  
  // Computed values
  let startItem = $derived(totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1);
  let endItem = $derived(Math.min(currentPage * itemsPerPage, totalItems));
  
  // Generate page numbers to display (with ellipsis for large page counts)
  let visiblePages = $derived(getVisiblePages(currentPage, totalPages));
  
  /**
   * Calculate which page numbers to show (max 7 with ellipsis)
   * Examples:
   * - Pages 1-7: [1, 2, 3, 4, 5, 6, 7]
   * - Page 1 of 20: [1, 2, 3, '...', 18, 19, 20]
   * - Page 10 of 20: [1, 2, '...', 9, 10, 11, '...', 19, 20]
   * - Page 20 of 20: [1, 2, 3, '...', 18, 19, 20]
   */
  function getVisiblePages(current, total) {
    if (total <= 7) {
      // Show all pages
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    
    // Always show first 2 and last 2
    const pages = [];
    
    if (current <= 4) {
      // Near start: [1, 2, 3, 4, 5, ..., 19, 20]
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push('...');
      pages.push(total - 1);
      pages.push(total);
    } else if (current >= total - 3) {
      // Near end: [1, 2, ..., 16, 17, 18, 19, 20]
      pages.push(1);
      pages.push(2);
      pages.push('...');
      for (let i = total - 4; i <= total; i++) pages.push(i);
    } else {
      // Middle: [1, 2, ..., 9, 10, 11, ..., 19, 20]
      pages.push(1);
      pages.push(2);
      pages.push('...');
      pages.push(current - 1);
      pages.push(current);
      pages.push(current + 1);
      pages.push('...');
      pages.push(total - 1);
      pages.push(total);
    }
    
    return pages;
  }
  
  // Event handlers
  function handlePageChange(newPage) {
    if (newPage >= 1 && newPage <= totalPages && newPage !== currentPage) {
      dispatch('pageChange', { page: newPage });
    }
  }
  
  function handleItemsPerPageChange(event) {
    const newItemsPerPage = parseInt(event.target.value, 10);
    if (!isNaN(newItemsPerPage) && newItemsPerPage > 0) {
      dispatch('itemsPerPageChange', { itemsPerPage: newItemsPerPage });
    }
  }
  
  function handleFirstPage() {
    handlePageChange(1);
  }
  
  function handlePreviousPage() {
    handlePageChange(currentPage - 1);
  }
  
  function handleNextPage() {
    handlePageChange(currentPage + 1);
  }
  
  function handleLastPage() {
    handlePageChange(totalPages);
  }
</script>

{#if totalPages > 0}
  <!-- Count on the left, page size and pager on the right. No surface of its own. -->
  <div class="flex flex-col items-center justify-between gap-3 text-sm text-muted sm:flex-row">
    <div class="whitespace-nowrap tabular-nums">
      {#if totalItems > 0}
        {$locale ? $_('pagination.showing', { default: 'Showing {first} to {last} of {total} results', values: { first: startItem, last: endItem, total: totalItems } }) : `Showing ${startItem} to ${endItem} of ${totalItems}`}
      {:else}
        {$locale ? $_('pagination.noResults', { default: 'No results' }) : 'No results'}
      {/if}
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
      <div class="flex items-center gap-2">
        <label for="items-per-page" class="whitespace-nowrap">
          {$locale ? $_('pagination.itemsPerPage', { default: 'Items per page:' }) : 'Items per page:'}
        </label>
        <select id="items-per-page" value={itemsPerPage} onchange={handleItemsPerPageChange} class="h-8 rounded-lg border-line bg-surface py-0 pr-7 pl-2 text-sm text-ink focus:border-accent focus:ring-accent">
          {#each itemsPerPageOptions as option}
            <option value={option}>{option}</option>
          {/each}
        </select>
      </div>

      <div class="flex items-center gap-0.5">
        <button type="button" onclick={handleFirstPage} disabled={currentPage === 1} class="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 text-muted hover:bg-sunken hover:text-ink" aria-label={$locale ? $_('pagination.firstPage', { default: 'First page' }) : 'First page'}>«</button>
        <button type="button" onclick={handlePreviousPage} disabled={currentPage === 1} class="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 text-muted hover:bg-sunken hover:text-ink" aria-label={$locale ? $_('pagination.previousPage', { default: 'Previous page' }) : 'Previous page'}>
          <Icon name="chevronLeft" size={16} /><span class="sr-only">{$locale ? $_('pagination.previous', { default: 'Previous' }) : 'Previous'}</span>
        </button>

        <div class="hidden items-center gap-0.5 sm:flex">
          {#each visiblePages as page}
            {#if page === '...'}
              <span class="px-1">…</span>
            {:else}
              <button
                type="button"
                onclick={() => handlePageChange(page)}
                class="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 tabular-nums {page === currentPage ? 'bg-sunken font-semibold text-ink' : 'text-muted hover:bg-sunken hover:text-ink'}"
                aria-label={$locale ? $_('pagination.pageN', { default: 'Page {page}', values: { page } }) : `Page ${page}`}
                aria-current={page === currentPage ? 'page' : undefined}
              >
                {page}
              </button>
            {/if}
          {/each}
        </div>
        <div class="px-2 tabular-nums sm:hidden">{currentPage} / {totalPages}</div>

        <button type="button" onclick={handleNextPage} disabled={currentPage === totalPages} class="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 text-muted hover:bg-sunken hover:text-ink" aria-label={$locale ? $_('pagination.nextPage', { default: 'Next page' }) : 'Next page'}>
          <Icon name="chevronRight" size={16} /><span class="sr-only">{$locale ? $_('pagination.next', { default: 'Next' }) : 'Next'}</span>
        </button>
        <button type="button" onclick={handleLastPage} disabled={currentPage === totalPages} class="inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 text-muted hover:bg-sunken hover:text-ink" aria-label={$locale ? $_('pagination.lastPage', { default: 'Last page' }) : 'Last page'}>»</button>
      </div>
    </div>
  </div>
{/if}
