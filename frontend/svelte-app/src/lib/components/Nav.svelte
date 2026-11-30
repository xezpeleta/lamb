<script>
  import { scenarioText } from '$lib/utils/learningScenarioText';
  import { activitiesText } from '$lib/utils/activities';
  import { moodleStatus } from '$lib/services/moodleService';
  import { apiKeysEnabled } from '$lib/services/apiKeysService';
  import { apiKeysText } from '$lib/utils/apiKeysText';
  let moodleEnabled = $state(false);
  let keysEnabled = $state(false);
  async function refreshMoodle() {
    try {moodleEnabled = (await moodleStatus()).settings.enabled === true;}
    catch (_) {moodleEnabled=false;}
  }
  $effect(() => {
    const identity = $user.isLoggedIn && ($user.email || $user.data?.id);
    moodleEnabled=false; keysEnabled=false;
    if (identity) {
      let active=true;
      moodleStatus().then(s => {if(active) moodleEnabled=s.settings.enabled === true;}).catch(() => {});
      apiKeysEnabled().then(ok => {if(active) keysEnabled=ok;});
      return () => {active=false;};
    }
  });
  import { sidebarOpen } from '$lib/stores/aacStore.svelte';
  import { user } from '$lib/stores/userStore';
  import { clearCurrentSession, ensureProfileLoaded } from '$lib/session/sessionManager';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { base } from '$app/paths';
  import { locale, _ } from '$lib/i18n';
  import LanguageSelector from '$lib/components/LanguageSelector.svelte';
  import { VERSION_INFO } from '$lib/version.js';
  import { getConfig } from '$lib/config.js';
  import { switchLtiOrganization } from '$lib/services/authService';
  import { carryActivity } from '$lib/session/activityReturn';

  // The organization of this session, shown next to the user name. A teacher who came from the LMS
  // and has Creator accounts in several organizations gets a menu to move between them (#562).
  let ltiOrganizations = $derived(
    $user.isLoggedIn && Array.isArray($user.data?.lti_organizations) ? $user.data.lti_organizations : []
  );
  let organizationName = $derived(
    !$user.isLoggedIn ? '' : $user.data?.organization?.name
      || ltiOrganizations.find((/** @type {any} */ account) => account.current)?.organization_name
      || ''
  );
  let canSwitchOrganization = $derived(ltiOrganizations.length >= 2);
  let orgMenuOpen = $state(false);
  let switchingTo = $state(/** @type {number | null} */ (null));
  let switchError = $state('');

  // The organization comes with the profile. A password sign-in, and a session stored before this
  // version, carry a profile without it: read the profile once more, once per session.
  let profileAskedFor = '';
  $effect(() => {
    const token = $user.isLoggedIn && $user.name && !$user.data?.organization ? $user.token : null;
    if (!token || profileAskedFor === token) return;
    profileAskedFor = token;
    user.fetchAndPopulateProfile().catch(() => {});
  });

  /** @param {{ creator_user_id: number, current?: boolean }} account */
  async function switchOrganization(account) {
    if (account.current || switchingTo !== null) return;
    switchingTo = account.creator_user_id;
    switchError = '';
    try {
      // The address carries the new session: follow it in this window, never log or show it.
      const url = await switchLtiOrganization(account.creator_user_id);
      window.location.assign(carryActivity(url));
    } catch (error) {
      // What the API said, or a general message when it said nothing (network, expired session).
      const fallback = 'The organization could not be changed. Open LAMB from your LMS again.';
      switchError = /** @type {any} */ (error)?.detail || (localeLoaded ? $_('ltiSession.switchFailed', { default: fallback }) : fallback);
      switchingTo = null;
    }
  }
  
  // Format version display
  let versionDisplay = `v${VERSION_INFO.version}`;

  // Feature flags
  let librariesEnabled = $derived(getConfig().features.enableLibraries ?? false);
  
  // Default text for when i18n isn't loaded yet
  let localeLoaded = $state(false);
  
  import { Icon } from '$lib/ui';
  import { requestSectionReset } from '$lib/stores/navReset';
  import { apiFetch } from '$lib/services/apiClient';
  import { ORG_GROUPS, groupOf, normalizeSection, orgUrl, rememberedOrg, rememberOrg } from '$lib/utils/orgSections';

  /** @type {{ compact?: boolean }} - compact: no room for the sidebar, it opens as a drawer from a top bar */
  let { compact = false } = $props();
  let drawerOpen = $state(false);
  let path = $derived($page.url.pathname);
  // Moving to another page closes the drawer.
  $effect(() => { path; drawerOpen = false; });

  /** @type {(key: string, fallback: string) => string} */
  let t = $derived((key, fallback) => (localeLoaded ? $_(key, { default: fallback }) : fallback));
  /**
   * The link of the page already in view: its address does not change, so the page is asked to
   * go back to its first view (the list, from an editor opened inside it).
   * @param {string} href
   */
  function resetIfHere(href) {
    const here = $page.url.pathname + ($page.url.search || '');
    if (base + href === here || (href === '/' && here === base)) requestSectionReset();
  }
  /** @param {string} route */
  const at = (route) => path === base + route || path.startsWith(base + route + '/');

  // --- Administration: which organization is being managed. A system administrator chooses it
  // in the header of the organization pages; here the Manage links follow that choice. ---
  let isSystemAdmin = $derived(!!$user.isLoggedIn && $user.data?.role === 'admin');
  let isOrgAdmin = $derived(!!$user.isLoggedIn && $user.data?.organization_role === 'admin');
  /** @type {{ slug: string, name: string }[]} */
  let allOrganizations = $state([]);
  let organizationsAskedFor = '';
  $effect(() => {
    const token = isSystemAdmin ? $user.token : null;
    if (!token || organizationsAskedFor === token) return;
    organizationsAskedFor = token;
    apiFetch('/admin/organizations')
      .then((response) => (response?.ok ? response.json() : []))
      .then((list) => { allOrganizations = Array.isArray(list) ? list.filter((o) => o?.slug) : []; })
      .catch(() => { allOrganizations = []; });
  });
  // On /org/<slug>/<section> the address says which organization and section are in view.
  let orgRoute = $derived(path.startsWith(base + '/org/') ? path.slice((base + '/org/').length).split('/') : null);
  let routeSlug = $derived(orgRoute?.[0] ? decodeURIComponent(orgRoute[0]) : '');
  let routeSection = $derived(orgRoute ? normalizeSection(orgRoute[1]) : '');
  let remembered = $state(rememberedOrg());
  $effect(() => {
    if (isSystemAdmin && routeSlug) { rememberOrg(routeSlug); remembered = routeSlug; }
  });
  let ownSlug = $derived($user.data?.organization?.slug || '');
  // An organization admin manages their own; a system administrator the one they last chose.
  let managedSlug = $derived(isSystemAdmin ? routeSlug || remembered || ownSlug : ownSlug);
  let managedName = $derived(
    isSystemAdmin
      ? allOrganizations.find((o) => o.slug === managedSlug)?.name || (managedSlug && managedSlug !== ownSlug ? managedSlug : organizationName)
      : organizationName
  );
  /** Without a slug (a session older than this version) the old address finds the organization. @param {string} section */
  const manageHref = (section) =>
    managedSlug
      ? orgUrl('', managedSlug, section)
      : ['dashboard', 'users', 'assistants', 'lti-activities'].includes(section) ? `/org-admin?view=${section}` : `/org-admin?view=settings&section=${section}`;
  let adminView = $derived(path === base + '/admin' ? $page.url.searchParams?.get('view') || 'dashboard' : '');

  /**
   * The sidebar, grouped by what a teacher is doing. Optional sections appear only when enabled.
   * @typedef {{ href: string, label: string, icon: any, active: boolean, attrs?: Record<string, any> }} NavItem
   */
  let groups = $derived(/** @type {{ title: string, detail?: string, items: NavItem[] }[]} */ ([
    { title: '', items: [
      { href: '/', label: t('nav.home', 'Home'), icon: 'home', active: path === base + '/' || path === base }
    ] },
    { title: t('nav.groupBuild', 'Build'), items: [
      { href: '/assistants', label: t('nav.assistants', 'Assistants'), icon: 'assistant', active: at('/assistants') },
      { href: '/knowledgebases', label: t('knowledgeBases.title', 'Knowledge Bases'), icon: 'book', active: at('/knowledgebases') },
      ...(librariesEnabled ? [{ href: '/libraries', label: t('libraries.title', 'Libraries'), icon: 'library', active: at('/libraries') }] : []),
      { href: '/evaluaitor', label: t('nav.rubrics', 'Rubrics'), icon: 'grid', active: at('/evaluaitor') },
      { href: '/prompt-templates', label: t('promptTemplates.title', 'Prompt Templates'), icon: 'file', active: at('/prompt-templates') },
      ...(keysEnabled ? [{ href: '/api-keys', label: apiKeysText($locale).nav, icon: 'key', active: at('/api-keys'), attrs: { 'data-nav-api-keys': '' } }] : [])
    ] },
    { title: t('nav.groupTeach', 'Teach'), items: [
      { href: '/activities', label: activitiesText($locale).title, icon: 'cap', active: at('/activities') },
      ...(moodleEnabled ? [{ href: '/moodle', label: 'Moodle', icon: 'link', active: at('/moodle') }] : [])
    ] },
    { title: 'LAMB LEGATUS', items: [
      { href: '/learning-scenarios', label: scenarioText($locale).plural, icon: 'scenario', active: at('/learning-scenarios') }
    ] },
    // The organization being managed: one entry per group of its administration.
    { title: t('nav.groupManage', 'Manage'), detail: managedName, items: isSystemAdmin || isOrgAdmin
      ? ORG_GROUPS.map((group) => ({
          href: manageHref(group.sections[0]),
          label: t(group.labelKey, group.label),
          icon: group.icon,
          active: !!orgRoute && groupOf(routeSection).id === group.id
        }))
      : [] },
    // What belongs to the whole installation, not to one organization.
    { title: t('nav.groupPlatform', 'Platform'), items: isSystemAdmin ? [
      { href: '/admin', label: t('admin.tabs.dashboard', 'Dashboard'), icon: 'system', active: adminView === 'dashboard' },
      { href: '/admin?view=organizations', label: t('admin.tabs.organizations', 'Organizations'), icon: 'organization', active: adminView === 'organizations' },
      { href: '/admin?view=users', label: t('admin.tabs.users', 'Users'), icon: 'users', active: adminView === 'users' || adminView === 'user-detail' },
      { href: '/admin?view=lti-settings', label: t('admin.tabs.ltiSettings', 'LTI Settings'), icon: 'link', active: adminView === 'lti-settings' },
      { href: '/admin?view=cost-management', label: t('admin.tabs.costManagement', 'Cost Management'), icon: 'chart', active: adminView === 'cost-management' }
    ] : [] }
  ].filter((group) => group.items.length)));

  // Logout function
  function logout() { // Restore logout function
    clearCurrentSession();
    // Redirect to the base path after logout
    window.location.href = base + '/';
  }

  // Close dropdown when clicking outside (optimized)
  /** @param {MouseEvent} event */
  function handleClickOutside(event) {
    if (orgMenuOpen && !(event.target instanceof Element && event.target.closest('.org-menu'))) {
      orgMenuOpen = false;
    }
  }

  // Handle keyboard navigation
  /** @param {KeyboardEvent} event */
  function handleKeydown(event) {
    if (drawerOpen && event.key === 'Escape') {
      drawerOpen = false;
    }
    if (orgMenuOpen && event.key === 'Escape') {
      orgMenuOpen = false;
    }
  }
  
  // Use $effect to react to locale changes
  $effect(() => {
    // Directly read the locale store value
    const currentLocale = $locale;
    if (currentLocale) {
      localeLoaded = true;
    }
    // No cleanup function needed here as we're just reading the store
  });

  // Set up event listeners for dropdown
  onMount(() => {
    window.addEventListener('moodle-settings-changed', refreshMoodle);
    document.addEventListener('click', handleClickOutside);
    document.addEventListener('keydown', handleKeydown);

    ensureProfileLoaded();

    return () => {
      window.removeEventListener('moodle-settings-changed', refreshMoodle);
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleKeydown);
    };
  });
</script>

{#snippet brand()}
  <a href="{base}/" class="flex min-w-0 items-center gap-2 text-ink">
    <img src="{base}/img/lamb_icon.png" alt="" class="h-8 w-8 shrink-0 rounded-lg object-contain">
    <span class="text-lg leading-none font-bold tracking-wide">{t('app.logoText', 'LAMB')}</span>
  </a>
{/snippet}

{#snippet legatusButton(/** @type {string} */ extra)}
  <button
    type="button"
    onclick={() => sidebarOpen.set(true)}
    aria-label="Open LAMB LEGATUS"
    class="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-ai-soft bg-ai-soft px-3 text-sm font-semibold whitespace-nowrap text-ai hover:border-ai focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ai {extra}"
  >
    <Icon name="spark" />LAMB LEGATUS
  </button>
{/snippet}

{#if !$user.isLoggedIn}
  <!-- Signed out: only the name of the product and the language -->
  <header class="border-b border-line bg-surface">
    <div class="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
      {@render brand()}
      <LanguageSelector size="small" />
    </div>
  </header>
{:else}
  {#if compact}
    <header class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-3">
      <button
        type="button"
        onclick={() => (drawerOpen = true)}
        aria-label={t('nav.openMenu', 'Open menu')}
        aria-expanded={drawerOpen}
        aria-controls="lamb-sidebar"
        class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-ink hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon name="menu" size={20} />
      </button>
      {@render brand()}
      <span class="flex-1"></span>
      {@render legatusButton('')}
    </header>
    {#if drawerOpen}
      <button type="button" class="fixed inset-0 z-30 cursor-default bg-ink/40" aria-label={t('nav.closeMenu', 'Close menu')} onclick={() => (drawerOpen = false)}></button>
    {/if}
  {/if}

  <aside
    id="lamb-sidebar"
    aria-label={t('nav.menu', 'Main menu')}
    class="fixed inset-y-0 left-0 z-40 w-60 flex-col gap-4 border-r border-line bg-surface p-3 {compact ? (drawerOpen ? 'flex shadow-xl' : 'hidden') : 'flex'}"
  >
    <div class="flex items-center justify-between gap-2 px-1 pt-1">
      {@render brand()}
      {#if compact}
        <button type="button" onclick={() => (drawerOpen = false)} aria-label={t('nav.closeMenu', 'Close menu')} class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-sunken focus-visible:outline-2 focus-visible:outline-accent">
          <Icon name="close" />
        </button>
      {/if}
    </div>

    <!-- The organization of this session; a menu when the teacher has accounts in several (#562) -->
    {#if organizationName}
      {@const organizationTitle = localeLoaded ? $_('ltiSession.organization', { values: { name: organizationName }, default: 'Organization: {name}' }) : `Organization: ${organizationName}`}
      {#if canSwitchOrganization}
        {@const changeLabel = localeLoaded ? $_('ltiSession.switchOrganization', { default: 'Change organization' }) : 'Change organization'}
        <div class="org-menu relative">
          <button
            type="button"
            data-organization-switcher
            onclick={() => { orgMenuOpen = !orgMenuOpen; switchError = ''; }}
            class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-2.5 py-2 text-left text-sm font-medium text-ink hover:border-muted focus-visible:outline-2 focus-visible:outline-accent"
            title={organizationTitle}
            aria-haspopup="true"
            aria-expanded={orgMenuOpen}
          >
            <span class="truncate">{organizationName}</span>
            <span class="sr-only">{changeLabel}</span>
            <Icon name="chevronDown" size={14} class="text-muted transition-transform duration-200 {orgMenuOpen ? 'rotate-180' : ''}" />
          </button>
          {#if orgMenuOpen}
            <div data-organization-menu class="absolute inset-x-0 z-50 mt-1 rounded-lg border border-line bg-surface py-1 shadow-lg">
              <p class="px-3 py-1 text-xs font-semibold text-muted">{changeLabel}</p>
              <ul>
                {#each ltiOrganizations as account (account.creator_user_id)}
                  <li>
                    <button
                      type="button"
                      onclick={() => switchOrganization(account)}
                      disabled={account.current || switchingTo !== null}
                      aria-current={account.current ? 'true' : undefined}
                      class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm {account.current ? 'font-semibold text-ink' : switchingTo !== null ? 'text-muted' : 'cursor-pointer text-ink hover:bg-sunken'}"
                    >
                      <span class="w-4 flex-shrink-0 text-center" aria-hidden="true">{account.current ? '✓' : ''}</span>
                      <span class="min-w-0 flex-1 break-words">{account.organization_name || `#${account.organization_id}`}</span>
                      {#if account.current}
                        <span class="flex-shrink-0 text-xs font-normal text-muted">{localeLoaded ? $_('ltiSession.current', { default: 'current' }) : 'current'}</span>
                      {/if}
                    </button>
                  </li>
                {/each}
              </ul>
              {#if switchingTo !== null}
                <p role="status" class="border-t border-line px-3 py-2 text-xs text-muted">{localeLoaded ? $_('ltiSession.switching', { default: 'Changing organization...' }) : 'Changing organization...'}</p>
              {/if}
              {#if switchError}
                <p role="alert" class="border-t border-line px-3 py-2 text-xs text-danger">{switchError}</p>
              {/if}
            </div>
          {/if}
        </div>
      {:else}
        <span data-organization-name class="block truncate rounded-lg border border-line bg-canvas px-2.5 py-2 text-sm font-medium text-ink" title={organizationTitle}>{organizationName}</span>
      {/if}
    {/if}

    {#if !compact}{@render legatusButton('w-full')}{/if}

    <nav class="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
      {#each groups as group (group.title)}
        {#if group.title}
          <h2 class="shrink-0 truncate px-2.5 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase" title={group.detail || undefined}>
            {group.title}{#if group.detail}<span class="font-medium tracking-normal normal-case"> · {group.detail}</span>{/if}
          </h2>
        {/if}
        {#each group.items as item (item.href)}
          <a
            href="{base}{item.href}"
            aria-current={item.active ? 'page' : undefined}
            onclick={() => resetIfHere(item.href)}
            {...item.attrs}
            class="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent {item.active ? 'bg-sunken font-semibold text-ink' : 'text-muted hover:bg-sunken hover:text-ink'}"
          >
            <Icon name={item.icon} />{item.label}
          </a>
        {/each}
      {/each}
    </nav>

    <div class="flex flex-col gap-2 border-t border-line pt-3">
      <span class="truncate px-1 text-sm font-medium text-ink">{$user.name || $user.email || ''}</span>
      <div class="flex items-center justify-between gap-2">
        <LanguageSelector size="small" up />
        <button
          type="button"
          onclick={logout}
          class="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Icon name="logout" size={15} />{localeLoaded ? $_('auth.logout') : 'Logout'}
        </button>
      </div>
      <p class="px-1 text-[11px] text-muted" title="Version: {VERSION_INFO.version}, Commit: {VERSION_INFO.commit}, Branch: {VERSION_INFO.branch}">
        LAMB {versionDisplay} · <a href="https://lamb-project.org" target="_blank" rel="noopener noreferrer" class="underline hover:text-ink">lamb-project.org</a>
      </p>
    </div>
  </aside>
{/if}
