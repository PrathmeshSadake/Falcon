export type DiffRow =
  | { type: "hunk"; text: string }
  | { type: "add" | "ctx"; text: string; newLine: number }
  | { type: "del"; text: string };

export function parsePatch(patch: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let newLine = 0;

  for (const line of patch.split("\n")) {
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      newLine = Number(hunk[1]);
      rows.push({ type: "hunk", text: line });
    } else if (line.startsWith("\\")) {
      continue;
    } else if (line.startsWith("-")) {
      rows.push({ type: "del", text: line });
    } else {
      rows.push({
        type: line.startsWith("+") ? "add" : "ctx",
        text: line,
        newLine,
      });
      newLine++;
    }
  }
  return rows;
}

export function patchForAI(patch: string) {
  const commentable = new Set<number>();
  const text = parsePatch(patch)
    .map((row) => {
      if (row.type === "hunk") return row.text;
      if (row.type === "del") return `     ${row.text}`;
      if (row.type === "add") commentable.add(row.newLine);
      return `${String(row.newLine).padStart(4)} ${row.text}`;
    })
    .join("\n");
  return { text, commentable };
}
