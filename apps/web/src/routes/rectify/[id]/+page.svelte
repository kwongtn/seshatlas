<script lang="ts">
  // The case's own address has no step. It goes to the last step this browser had open for this case, else Questions when the case
  // has an answer, else Set-up (a per-viewer convenience; storage that is missing just means the default). The replace keeps Back
  // from landing here again.
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { useCaseStore } from '#lib/rectify/case/store.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { defaultScreen, recallScreen } from './screen.js';

  const store = useCaseStore();
  let went = false;

  $effect(() => {
    const c = store.case;
    if (went || store.loading || store.loadError || !c) return;
    went = true;
    const screen = recallScreen(store.id) ?? defaultScreen(c.answer_count);
    const id = store.id;
    const to =
      screen === 'setup'
        ? resolve('/rectify/[id]/setup', { id })
        : screen === 'questions'
          ? resolve('/rectify/[id]/questions', { id })
          : screen === 'events'
            ? resolve('/rectify/[id]/events', { id })
            : screen === 'candidates'
              ? resolve('/rectify/[id]/candidates', { id })
              : resolve('/rectify/[id]/review', { id });
    void goto(to, { replaceState: true });
  });
</script>

<Page title={t('nav.rectify')}>
  <div data-screen="case" aria-busy="true"><Skeleton lines={3} /></div>
</Page>
