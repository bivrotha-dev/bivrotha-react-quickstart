import { relative, sep } from "node:path";

/** Regular expression for a glob: `**` crosses folders, `*` and `?` do not, `{a,b}` is a choice. */
export function globToRegExp(glob: string): RegExp {
  let out = "";
  let depth = 0;
  for (let i = 0; i < glob.length; i++) {
    const c = glob.charAt(i);
    if (c === "*") {
      if (glob.charAt(i + 1) === "*") {
        const slash = glob.charAt(i + 2) === "/";
        out += slash ? "(?:.*/)?" : ".*";
        i += slash ? 2 : 1;
      } else out += "[^/]*";
    } else if (c === "?") out += "[^/]";
    else if (c === "{") {
      out += "(?:";
      depth++;
    } else if (c === "}" && depth > 0) {
      out += ")";
      depth--;
    } else if (c === "," && depth > 0) out += "|";
    else out += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

/** The file's path relative to the working directory, with `/` separators. */
export function relPath(filename: string, cwd: string): string {
  return relative(cwd, filename).split(sep).join("/");
}

export const matchesAny = (globs: string[], path: string): boolean =>
  globs.some((g) => globToRegExp(g).test(path));
