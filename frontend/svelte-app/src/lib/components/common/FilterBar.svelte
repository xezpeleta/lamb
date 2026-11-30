<script>
  import { createEventDispatcher } from 'svelte';
  import { hasActiveFilters, countActiveFilters } from '$lib/utils/listHelpers';
  
  import { Icon } from '$lib/ui';
  const dispatch = createEventDispatcher();
  
  /**
   * FilterBar Component
   * 
   * Provides search input, filter dropdowns, sorting controls, and clear filters button.
   * Pure UI component - state management handled by parent.
   * 
   * @component
   */
  
  // Props - must destructure all props in a single $props() call
  let { 
    /** @type {string} Placeholder text for search input */
    searchPlaceholder = 'Search...',
    /** @type {string} Current search value */
    searchValue = '',
    /** @type {Array<{key: string, label: string, options: Array<{value: any, label: string}>}>} Filter definitions */
    filters = [],
    /** @type {Record<string, any>} Current filter values */
    filterValues = {},
    /** @type {Array<{value: string, label: string}>} Sort options */
    sortOptions = [],
    /** @type {string} Current sort field */
    sortBy = '',
    /** @type {'asc'|'desc'} Current sort order */
    sortOrder = 'asc',
    /** @type {boolean} Show/hide sort controls */
    showSort = true,
    /** @type {boolean} Collapsible on mobile */
    collapsible = false
  } = $props();
  
  // Local state
  let isExpanded = $state(!collapsible); // Start expanded if not collapsible
  let searchInput = $state(searchValue);
  
  // Sync search input with prop
  $effect(() => {
    searchInput = searchValue;
  });
  
  // Computed
  let hasFilters = $derived(hasActiveFilters(searchValue, filterValues));
  let filterCount = $derived(countActiveFilters(searchValue, filterValues));
  
  // Event handlers
  function handleSearchInput(event) {
    const value = event.target.value;
    searchInput = value;
    dispatch('searchChange', { value });
  }
  
  function handleSearchClear() {
    searchInput = '';
    dispatch('searchChange', { value: '' });
  }
  
  function handleFilterChange(key, event) {
    const value = event.target.value;
    dispatch('filterChange', { key, value });
  }
  
  function handleSortByChange(event) {
    const newSortBy = event.target.value;
    dispatch('sortChange', { sortBy: newSortBy, sortOrder });
  }
  
  function handleSortOrderToggle() {
    const newSortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
    dispatch('sortChange', { sortBy, sortOrder: newSortOrder });
  }
  
  function handleClearFilters() {
    searchInput = '';
    dispatch('clearFilters');
  }
  
  function toggleExpanded() {
    isExpanded = !isExpanded;
  }
</script>

<!-- One row: search, then filters and sort. No surface of its own: it sits above the list it filters. -->
<div class="flex flex-col gap-2">
  {#if collapsible}
    <div class="flex items-center justify-between sm:hidden">
      <button type="button" onclick={toggleExpanded} aria-expanded={isExpanded} class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-ink hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent">
        <Icon name={isExpanded ? 'chevronUp' : 'chevronDown'} size={16} />
        <span>Filters</span>
        {#if filterCount > 0}<span class="rounded-full bg-sunken px-2 py-0.5 text-xs font-semibold text-ink">{filterCount}</span>{/if}
      </button>
      {#if hasFilters}
        <button type="button" onclick={handleClearFilters} class="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">Clear</button>
      {/if}
    </div>
  {/if}

  <!-- The search takes the room left by the filters, and moves to a line of its own when that is too little -->
  <div class="{collapsible && !isExpanded ? 'hidden sm:flex' : 'flex'} flex-wrap items-center gap-2">
    <div class="relative min-w-0 flex-[1_1_16rem]">
      <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-muted"><Icon name="search" /></span>
      <input
        type="text"
        value={searchInput}
        oninput={handleSearchInput}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        class="block h-9 w-full rounded-lg border-line bg-surface pr-9 pl-9 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-accent"
      />
      {#if searchInput}
        <button type="button" onclick={handleSearchClear} class="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-2.5 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent" aria-label="Clear search">
          <Icon name="close" size={16} />
        </button>
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#each filters as filter}
        <select
          value={filterValues[filter.key] || ''}
          onchange={(e) => handleFilterChange(filter.key, e)}
          class="h-9 max-w-72 min-w-[140px] truncate rounded-lg border-line bg-surface py-0 pr-8 pl-2.5 text-sm text-ink focus:border-accent focus:ring-accent"
          aria-label={filter.label}
        >
          <option value="">{filter.label}: All</option>
          {#each filter.options as option}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      {/each}

      {#if showSort && sortOptions.length > 0}
        <div class="flex h-9 items-center rounded-lg border border-line bg-surface">
          <select value={sortBy} onchange={handleSortByChange} class="h-full rounded-lg border-0 bg-transparent py-0 pr-8 pl-2.5 text-sm text-ink focus:ring-accent" aria-label="Sort by">
            <option value="">Sort by...</option>
            {#each sortOptions as option}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
          {#if sortBy}
            <button
              type="button"
              onclick={handleSortOrderToggle}
              class="mr-0.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
              aria-label="Toggle sort order: {sortOrder === 'asc' ? 'ascending' : 'descending'}"
              title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            >
              <Icon name={sortOrder === 'asc' ? 'chevronUp' : 'chevronDown'} size={16} />
            </button>
          {/if}
        </div>
      {/if}

      {#if hasFilters}
        <button type="button" onclick={handleClearFilters} class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold whitespace-nowrap text-accent hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent">
          Clear Filters
          <span class="rounded-full bg-sunken px-2 py-0.5 text-xs font-semibold text-ink">{filterCount}</span>
        </button>
      {/if}
    </div>
  </div>
</div>
