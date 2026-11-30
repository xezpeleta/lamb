<script>
  // Remove onMount import
  // import { onMount } from 'svelte'; 
  import { locale } from 'svelte-i18n';
  import { setLocale } from '$lib/i18n';
  import { browser } from '$app/environment'; // Import browser check

  /** @type {{ size?: 'normal' | 'small', up?: boolean }} - up: the menu opens above the button */
  let { size = 'normal', up = false } = $props();
  const languages = ['en', 'es', 'ca', 'eu'];

  let open = $state(false);
  let currentLang = $state('en');

  // Subscribe to locale changes directly using reactive $locale
  $effect(() => {
    if ($locale) { // Ensure value is not null/undefined initially
      currentLang = $locale;
    }
  });
  
  /** @param {MouseEvent} event */
  function handleClickOutside(event) {
    if (open && event.target instanceof Element && !event.target.closest('.lang-selector')) {
      open = false;
    }
  }
  
  /** @param {string} lang */
  function changeLanguage(lang) {
    setLocale(lang);
    open = false;
  }
  
  // Use $effect for adding/removing the global listener
  $effect(() => {
    if (!browser) return; // Only run in browser
    
    /** @param {MouseEvent} e */
    const handler = (e) => handleClickOutside(e);
    
    // Add listener
    window.addEventListener('click', handler, true);
    
    // Return a cleanup function to remove the listener
    return () => {
      window.removeEventListener('click', handler, true);
    };
  });
</script>

<div class="lang-selector relative">
  <button
    id="language-menu-button"
    onclick={() => open = !open}
    class="inline-flex cursor-pointer items-center rounded-lg border border-line bg-surface font-semibold text-ink hover:border-muted focus-visible:outline-2 focus-visible:outline-accent {size === 'small' ? 'h-7 px-2 text-xs' : 'px-3 py-1 text-sm'}"
    aria-haspopup="true"
    aria-expanded={open}
  >
    {currentLang?.toUpperCase() ?? ''}
    <svg class="{size === 'small' ? 'ml-0.5 h-3 w-3' : 'ml-1 h-4 w-4'}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" />
    </svg>
  </button>

  {#if open}
    <div
      class="absolute z-50 w-24 rounded-lg border border-line bg-surface p-1 shadow-lg {up ? 'bottom-full left-0 mb-1.5' : 'right-0 mt-1.5'}"
      role="menu"
      aria-orientation="vertical"
      aria-labelledby="language-menu-button"
      tabindex="-1"
    >
      {#each languages as lang, index (lang)}
        <button
          onclick={() => changeLanguage(lang)}
          class="block w-full cursor-pointer rounded-md px-2.5 py-1.5 text-left text-sm {currentLang === lang ? 'bg-accent-soft font-semibold text-accent' : 'text-ink hover:bg-sunken'}"
          role="menuitem" tabindex="-1" id="language-menu-item-{index}"
        >
          {lang.toUpperCase()}
        </button>
      {/each}
    </div>
  {/if}
</div>
