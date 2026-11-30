<script>
  import { user } from '$lib/stores/userStore';
  import { locale } from '$lib/i18n';
  import { apiJson } from '$lib/services/apiClient';
  import { activitiesText, groupActivities } from '$lib/utils/activities';
  import { Alert, Badge, Button, EmptyState, PageHeader, Spinner } from '$lib/ui';

  /** @type {any[]} */ let activities = $state([]);
  let loading = $state(true);
  let error = $state('');
  /** @type {number | null} */ let opening = $state(null);
  let text = $derived(activitiesText($locale));
  let groups = $derived(groupActivities(activities));

  $effect(() => {
    const token = $user.isLoggedIn && $user.token;
    const controller = new AbortController();
    activities = []; error = ''; opening = null;
    loading = !!token;
    if (token) apiJson('/activities', { token, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) activities = result.activities; })
      .catch(() => { if (!controller.signal.aborted) error = text.error; })
      .finally(() => { if (!controller.signal.aborted) loading = false; });
    return () => controller.abort();
  });

  /** @param {number} id */
  async function openActivity(id) {
    const token = $user.token || "";
    opening = id; error = '';
    try {
      const result = await apiJson(`/activities/${id}/open`, { method: 'POST', token });
      if ($user.token === token) window.location.assign(result.url);
    } catch (e) {
      if ($user.token === token) error = e instanceof Error ? e.message : text.error;
    } finally { opening = null; }
  }
</script>

<svelte:head><title>{text.title} · LAMB</title></svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
  <PageHeader title={text.title} description={text.intro} />

  {#if error}<Alert tone="danger">{error}</Alert>{/if}

  {#if loading}
    <p class="flex items-center justify-center gap-2 py-6 text-sm text-muted" role="status"><Spinner />{text.loading}</p>
  {:else if groups.length === 0}
    <div class="rounded-xl border border-line bg-surface"><EmptyState title={text.empty} /></div>
  {:else}
    {#each groups as group (group.key)}
      <section class="flex flex-col gap-2">
        <header class="min-w-0 px-1">
          <h2 class="text-sm font-bold break-words text-ink">{group.course || text.unknownCourse}</h2>
          <p class="text-xs break-words text-muted">{group.lms || text.unknownLms}</p>
        </header>
        <ul class="overflow-hidden rounded-xl border border-line bg-surface">
          {#each group.activities as activity (activity.id)}
            <li class="flex flex-col gap-3 border-b border-line px-5 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4">
              <div class="min-w-0 flex-1">
                <h3 class="text-sm font-semibold break-words text-ink">{activity.activity_name || `#${activity.id}`}</h3>
                <p class="text-sm break-words text-muted">{text.owner}: {activity.owner_name} · {text[activity.relationship] || text.catalogue}</p>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                <Badge>{text[activity.activity_type] || activity.activity_type}</Badge>
                {#if activity.status !== 'active'}<Badge>{text.archived}</Badge>{/if}
              </div>
              {#if activity.can_manage}
                <Button class="shrink-0 self-start sm:self-auto" onclick={() => openActivity(activity.id)} disabled={opening !== null}>
                  {#if opening === activity.id}<Spinner />{/if}{text.open}
                </Button>
              {:else}
                <p class="text-xs text-muted sm:max-w-56">{text.access}</p>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</div>
