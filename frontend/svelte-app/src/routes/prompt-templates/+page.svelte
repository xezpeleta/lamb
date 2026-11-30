<script>
  import { onMount } from 'svelte';
  import { user } from '$lib/stores/userStore';
  import { goto } from '$app/navigation';
  import { base } from '$app/paths';
  import PromptTemplatesContent from '$lib/components/promptTemplates/PromptTemplatesContent.svelte';

  // Check authentication
  onMount(() => {
    if (!$user.isLoggedIn) {
      goto(`${base}/`);
    }
  });
</script>

{#if $user.isLoggedIn}
  <PromptTemplatesContent />
{/if}
