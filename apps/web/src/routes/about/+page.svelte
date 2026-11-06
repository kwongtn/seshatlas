<script lang="ts">
  import { PROJECT_REPO_URL } from '#lib/about/project.js';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import Brand from '#lib/shell/Brand.svelte';

  // AGPL-3.0-or-later section 13: the licence, and where the person running this server offers its source.
  const about = resource((signal) => call('GET /api/about', { signal }));
  const principles = ['about.p1', 'about.p2', 'about.p3', 'about.p7', 'about.p10'] as const;
  // Link the project's GitHub page only when a real https address is set (lib/about/project.ts).
  const repo = PROJECT_REPO_URL?.startsWith('https://') ? PROJECT_REPO_URL : null;
</script>

<Page title={t('about.title')} width="narrow">
  <div class="about">
    <div class="mark"><Brand size={56} name={false} /></div>
    <p class="lead serif">{t('about.lead')}</p>
    <p>{t('about.never')}</p>

    <section aria-labelledby="h-principles">
      <h2 id="h-principles">{t('about.principles')}</h2>
      <ol>
        {#each principles as key (key)}<li>{t(key)}</li>{/each}
      </ol>
    </section>

    <section aria-labelledby="h-disclaimer" class="disclaimer">
      <h2 id="h-disclaimer">{t('about.disclaimer')}</h2>
      <p>{t('disclaimer.body')}</p>
    </section>

    <section aria-labelledby="h-made">
      <h2 id="h-made">{t('about.made')}</h2>
      <p>{t('about.madeBody')}</p>
      <p>{t('about.madeHelp')}</p>
      <p>
        {#if repo}
          <a href={repo} rel="noopener noreferrer" referrerpolicy="no-referrer" target="_blank"
            >{t('about.repoLink')}</a
          >
        {:else}
          {t('about.repoPending')}
        {/if}
      </p>
    </section>

    <section aria-labelledby="h-licence">
      <h2 id="h-licence">{t('about.licence')}</h2>
      <p>{t('about.licenceBody')}</p>
      <p>
        <!-- A plain file from the server, not an app route: reload instead of client-side routing. -->
        <a href="/LICENSE" data-sveltekit-reload>{t('about.licenceLink')}</a> (AGPL-3.0-or-later)
      </p>
    </section>

    <section aria-labelledby="h-source">
      <h2 id="h-source">{t('about.source')}</h2>
      {#if about.error}
        <p>{t('about.sourceError')}</p>
      {:else if about.data}
        {#if about.data.source_url}
          <p>
            {t('about.sourceOffered')}
            <a href={about.data.source_url} rel="noopener noreferrer" target="_blank"
              >{t('about.sourceLink')}</a
            >
          </p>
        {:else}
          <p>{t('about.sourceMissing')}</p>
        {/if}
        <p class="build">
          {t('about.version', { version: about.data.version })}{#if about.data.commit}
            · {t('about.commit', { commit: about.data.commit })}{/if}
        </p>
      {/if}
    </section>

    {#if about.data?.credits?.length}
      <section aria-labelledby="h-credits">
        <h2 id="h-credits">{t('about.credits')}</h2>
        <p>{t('about.creditsBody')}</p>
        <ul>
          {#each about.data.credits as c (c.id)}
            <li>
              <!-- The server's list; only web links are made links. -->
              {#if /^https?:\/\//.test(c.url)}
                <a href={c.url} rel="noopener noreferrer" target="_blank">{c.name}</a>
              {:else}
                {c.name}
              {/if}
              {t('about.creditLine', { holder: c.holder, license: c.license })}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section aria-labelledby="h-attr">
      <h2 id="h-attr">{t('about.attribution')}</h2>
      <p>{t('about.attributionBody')}</p>
    </section>

    <section aria-labelledby="h-name">
      <h2 id="h-name">{t('about.name')}</h2>
      <p>{t('about.nameBody')}</p>
    </section>
  </div>
</Page>

<style>
  .about {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    max-width: var(--measure);
  }
  .mark {
    color: var(--c-ink);
  }
  .lead {
    font-size: var(--fs-md);
    line-height: var(--lh-body);
  }
  h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-2);
  }
  section p + p {
    margin-top: var(--sp-2);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding-inline-start: 1.4em;
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding-inline-start: 1.4em;
  }
  .build {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .disclaimer {
    padding: var(--sp-4);
    border-inline-start: 3px solid var(--c-accent);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    background: var(--c-paper-raised);
  }
</style>
