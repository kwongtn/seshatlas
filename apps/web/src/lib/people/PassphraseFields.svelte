<script lang="ts">
  // The new-passphrase pair of the two link screens: the rules of first-run setup (12 characters, typed twice).
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { passphraseProblems } from './link.js';

  interface Props {
    passphrase: string;
    confirm: string;
    /** Show the problems (after the first try to send). */
    submitted: boolean;
  }
  let { passphrase = $bindable(), confirm = $bindable(), submitted }: Props = $props();
  let reveal = $state(false);
  const problems = $derived(passphraseProblems(passphrase, confirm));
</script>

<TextInput
  label={t('setup.passphrase')}
  hint={t('setup.passphraseHint')}
  error={submitted && problems.tooShort ? t('setup.tooShort', { count: problems.length }) : undefined}
  bind:value={passphrase}
  type={reveal ? 'text' : 'password'}
  autocomplete="new-password"
  maxlength={512}
>
  {#snippet aside()}
    <button type="button" class="link" aria-pressed={reveal} onclick={() => (reveal = !reveal)}>
      {reveal ? t('login.hide') : t('login.show')}
    </button>
  {/snippet}
</TextInput>
<TextInput
  label={t('setup.passphraseConfirm')}
  error={submitted && problems.mismatch ? t('setup.mismatch') : undefined}
  bind:value={confirm}
  type={reveal ? 'text' : 'password'}
  autocomplete="new-password"
  maxlength={512}
/>

<style>
  .link {
    min-height: 32px;
    border: 0;
    background: none;
    color: var(--c-accent);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    font-size: var(--fs-sm);
  }
</style>
