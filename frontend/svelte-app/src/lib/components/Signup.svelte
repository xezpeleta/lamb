<script>
  import { createEventDispatcher } from 'svelte';
  import { signup } from '$lib/services/authService';
  import { _ , locale } from '$lib/i18n';
  import { onMount, onDestroy } from 'svelte';

  // Event dispatcher for component events
  const dispatch = createEventDispatcher();

  // Form state using $state
  let name = $state('');
  let email = $state('');
  let password = $state('');
  let secretKey = $state('');
  let message = $state('');
  let success = $state(false);
  let loading = $state(false);

  let localeLoaded = $state(false);
  /** @type {ReturnType<typeof setTimeout>|null} */
  let showLoginTimer = null;
  onMount(() => {
      const unsub = locale.subscribe(v => localeLoaded = !!v);
      return unsub;
  });
  onDestroy(() => {
    // Clear the post-success timer so it doesn't fire on a destroyed component (#353, H3-adjacent).
    if (showLoginTimer) clearTimeout(showLoginTimer);
  });

  // Handle form submission
  async function submitSignup() {
    loading = true;
    message = '';
    success = false;

    // Wrap in try/catch/finally so an unexpected throw still resets loading,
    // mirroring the Login.svelte fix from #352. (#353, H2)
    try {
      const result = await signup(name, email, password, secretKey);

      if (result.success) {
        success = true;
        message = result.message || 'Signup successful!';
        if (showLoginTimer) clearTimeout(showLoginTimer);
        showLoginTimer = setTimeout(() => {
          dispatch('show-login');
        }, 1500);
      } else {
        success = false;
        message = result.error || 'Error signing up';
      }
    } catch (err) {
      success = false;
      message = err instanceof Error ? err.message : 'Signup failed unexpectedly.';
      console.error('Unexpected signup error:', err);
    } finally {
      loading = false;
    }
  }
  
  // Show login form
  function showLogin() {
    dispatch('show-login');
  }
</script>

<div class="w-full">
  <div>
    <h1 class="text-center text-2xl leading-tight font-bold tracking-tight text-ink">{localeLoaded ? $_('auth.signupTitle') : 'Sign Up'}</h1>
    <p class="mt-1.5 mb-7 text-center text-sm text-muted">{localeLoaded ? $_('auth.signupSubtitle', { default: 'Create your account with the key your organization gave you.' }) : 'Create your account with the key your organization gave you.'}</p>
    <form onsubmit={submitSignup} class="space-y-5">
      <div class="space-y-1.5">
        <label for="name" class="block text-sm font-semibold text-ink">{localeLoaded ? $_('auth.name') : 'Name'}</label>
        <input 
          type="text" 
          id="name" 
          bind:value={name} 
          required
          class="block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
      </div>
      
      <div class="space-y-1.5">
        <label for="signup-email" class="block text-sm font-semibold text-ink">{localeLoaded ? $_('auth.email') : 'Email'}</label>
        <input 
          type="email" 
          id="signup-email" 
          bind:value={email} 
          required
          class="block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
      </div>
      
      <div class="space-y-1.5">
        <label for="signup-password" class="block text-sm font-semibold text-ink">{localeLoaded ? $_('auth.password') : 'Password'}</label>
        <input 
          type="password" 
          id="signup-password" 
          bind:value={password} 
          required
          class="block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
      </div>
      
      <div class="space-y-1.5">
        <label for="secret" class="block text-sm font-semibold text-ink">{localeLoaded ? $_('auth.secretKey') : 'Secret Key'}</label>
        <input 
          type="text" 
          id="secret" 
          bind:value={secretKey} 
          required
          class="block h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
        <p class="text-xs text-muted mt-1">{localeLoaded ? $_('auth.secretKeyHint') : 'You need a secret key to register'}</p>
      </div>
      
      {#if message}
        <div class={`rounded-lg px-3 py-2.5 text-sm ${success ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
          {message}
        </div>
      {/if}
      
      <button 
        type="submit" 
        disabled={loading}
        class="flex h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-transparent bg-primary px-4 text-sm font-semibold text-primary-ink hover:bg-primary-hover focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50"
      >
        {#if loading}
          <span>{localeLoaded ? $_('auth.loading') : 'Loading...'}</span>
        {:else}
          <span>{localeLoaded ? $_('auth.signupButton') : 'Sign Up'}</span>
        {/if}
      </button>
      
      <div class="pt-2 text-center">
        <p class="text-sm text-muted">
          {localeLoaded ? $_('auth.haveAccount') : 'Already have an account?'}
          <button 
            type="button" 
            onclick={showLogin} 
            class="cursor-pointer font-semibold text-accent hover:text-accent-hover hover:underline"
          >
            {localeLoaded ? $_('auth.loginLink') : 'Log in'}
          </button>
        </p>
      </div>
    </form>
  </div>
</div> 