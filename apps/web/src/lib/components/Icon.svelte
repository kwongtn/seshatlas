<script lang="ts" module>
  // Line icons drawn for Seshatlas on a 24-unit grid (no icon font, no third-party set).
  const PATHS = {
    home: ['M4 10.5 12 4l8 6.5', 'M6 9v10h12V9', 'M10 19v-5h4v5'],
    plus: ['M12 5v14', 'M5 12h14'],
    sun: [
      'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
      'M12 2.5v2',
      'M12 19.5v2',
      'M2.5 12h2',
      'M19.5 12h2',
      'M5.3 5.3l1.4 1.4',
      'M17.3 17.3l1.4 1.4',
      'M5.3 18.7l1.4-1.4',
      'M17.3 6.7l1.4-1.4',
    ],
    moon: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z'],
    auto: [
      'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
      'M12 3v18',
      'M12 7.5h4.5',
      'M12 12h6.5',
      'M12 16.5h4.5',
    ],
    list: ['M5 6h14', 'M5 12h14', 'M5 18h9'],
    search: ['M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0', 'M15 15l5 5'],
    loop: ['M19 12a7 7 0 1 1-2.05-4.95', 'M19 4v4h-4'],
    library: [
      'M6.5 6h9a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
      'M9 3.5h9a1.5 1.5 0 0 1 1.5 1.5v12',
    ],
    sliders: [
      'M4 7h7',
      'M17 7h3',
      'M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
      'M4 17h3',
      'M13 17h7',
      'M12 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    ],
    info: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M12 11v5', 'M12 8h.01'],
    lightbulb: [
      'M9 17.5h6',
      'M10 21h4',
      'M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z',
    ],
    logout: ['M10 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4', 'M14 8l4 4-4 4', 'M18 12H9'],
    close: ['M6 6l12 12', 'M18 6 6 18'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    'chevron-down': ['M6 9l6 6 6-6'],
    'chevron-up': ['M6 15l6-6 6 6'],
    'chevron-right': ['M9 6l6 6-6 6'],
    'chevron-left': ['M15 6l-6 6 6 6'],
    undo: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
    camera: [
      'M4 8a1 1 0 0 1 1-1h3l1.5-2h5L16 7h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z',
      'M15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
    ],
    image: [
      'M4 5h16v14H4Z',
      'M4 16l5-5 4 4 2-2 5 5',
      'M16.5 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
    ],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
    edit: ['M4 20h4L19 9l-4-4L4 16Z', 'M13 7l4 4'],
    copy: ['M8 8h11v12H8Z', 'M16 8V4H5v12h3'],
    download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
    upload: ['M12 16V5', 'M7 10l5-5 5 5', 'M5 20h14'],
    alert: ['M12 4 2.5 20h19Z', 'M12 10v4', 'M12 17h.01'],
    keyboard: ['M3 7h18v10H3Z', 'M7 11h.01', 'M11 11h.01', 'M15 11h.01', 'M8 14h8'],
    flip: [
      'M4 12a8 8 0 0 1 13.66-5.66L20 8.7',
      'M20 4v4.7h-4.7',
      'M20 12a8 8 0 0 1-13.66 5.66L4 15.3',
      'M4 20v-4.7h4.7',
    ],
    card: ['M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z'],
    eye: [
      'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z',
      'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    ],
    'eye-off': [
      'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z',
      'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
      'M4 4l16 16',
    ],
    calendar: ['M4 6h16v14H4Z', 'M4 10h16', 'M8 3v5', 'M16 3v5'],
    tag: ['M3.5 12.5 11 5h8v8l-7.5 7.5a1 1 0 0 1-1.4 0l-6.6-6.6a1 1 0 0 1 0-1.4Z', 'M15.5 8.5h.01'],
    chat: ['M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z'],
    star: ['M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9Z'],
    more: ['M6 12h.01', 'M12 12h.01', 'M18 12h.01'],
    external: [
      'M14 4h6v6',
      'M20 4l-9 9',
      'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    ],
    file: ['M6 3h8l4 4v14H6Z', 'M14 3v4h4'],
    grid: ['M4 4h6v6H4Z', 'M14 4h6v6h-6Z', 'M4 14h6v6H4Z', 'M14 14h6v6h-6Z'],
    history: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', 'M12 7v5l3 2'],
    lock: ['M7 11V8a5 5 0 0 1 10 0v3', 'M5 11h14v9H5Z'],
    dial: ['M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0', 'M12 12l4-4', 'M12 4v1.5'],
    users: [
      'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
      'M2.5 20a6.5 6.5 0 0 1 13 0',
      'M16 4.3a3.5 3.5 0 0 1 0 6.4',
      'M18 14a6.5 6.5 0 0 1 3.5 6',
    ],
    chart: ['M4 4v16h16', 'M8 16v-4', 'M12 16V8', 'M16 16v-6'],
    shield: ['M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6Z', 'M9 12l2 2 4-4'],
    at: ['M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0', 'M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1'],
    link: [
      'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1',
      'M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
    ],
    up: ['M12 19V5', 'M6 11l6-6 6 6'],
    down: ['M12 5v14', 'M6 13l6 6 6-6'],
    grip: ['M9 6h.01', 'M15 6h.01', 'M9 12h.01', 'M15 12h.01', 'M9 18h.01', 'M15 18h.01'],
    inbox: ['M4 13.5 6.2 5.5h11.6l2.2 8', 'M4 13.5V19h16v-5.5', 'M4 13.5h4.5l1 2.5h5l1-2.5H20'],
  } as const satisfies Record<string, readonly string[]>;

  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  interface Props {
    name: IconName;
    size?: number;
    /** Give a label only when the icon is the sole content of something meaningful. */
    label?: string;
    strokeWidth?: number;
  }

  let { name, size = 20, label, strokeWidth = 1.6 }: Props = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={name === 'more' ? 2.6 : strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  role={label ? 'img' : undefined}
  aria-label={label}
  aria-hidden={label ? undefined : 'true'}
  focusable="false"
>
  {#each PATHS[name] as d (d)}
    <path {d} />
  {/each}
</svg>

<style>
  .icon {
    flex: none;
    display: inline-block;
    vertical-align: middle;
  }
</style>
