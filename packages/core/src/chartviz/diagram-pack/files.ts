// The text of a diagram pack's files (`GET /api/chart-diagrams/:ref`) as `parseChartDiagram` takes them: parsed documents, keyed by the same
// names. YAML is read with the pack reader's safe YAML (no tags, unique keys, bounded aliases), JSON with `JSON.parse`; any other file is
// refused. Browser-safe (the `yaml` package only).
import { parseYaml } from '../../packs/yaml.js';

/** The parsed files, or the files that could not be read (a plain sentence each, never the file's content). */
export function diagramFilesFromText(text: Readonly<Record<string, string>>): {
  files: Record<string, unknown>;
  problems: { file: string; message: string }[];
} {
  const files: Record<string, unknown> = {};
  const problems: { file: string; message: string }[] = [];
  for (const [file, body] of Object.entries(text)) {
    if (/\.ya?ml$/.test(file)) {
      const r = parseYaml(body, file);
      if (r.ok) files[file] = r.value;
      else problems.push({ file, message: r.issues[0]?.message ?? 'The file is not valid YAML.' });
    } else if (file.endsWith('.json')) {
      try {
        files[file] = JSON.parse(body);
      } catch {
        problems.push({ file, message: 'The file is not valid JSON.' });
      }
    } else problems.push({ file, message: 'A diagram pack has YAML and JSON files only.' });
  }
  return { files, problems };
}
