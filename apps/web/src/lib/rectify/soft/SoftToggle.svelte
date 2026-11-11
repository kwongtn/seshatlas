<script lang="ts">
  // A stub made by S3 (MRE.3) with the props SO6 keeps; SO6 replaces this file whole.
  import type { CaseSettings, QuestionPack } from '@seshatlas/core';

  interface Props {
    settings: CaseSettings;
    pack: QuestionPack | null;
    onchange: (soft: CaseSettings['soft']) => void;
  }
  const _props: Props = $props();
</script>

<div data-stub="soft-toggle"></div>
