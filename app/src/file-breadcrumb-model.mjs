import { pathWithinRoot } from './generated/code-current/breadcrumb-paths.mjs';
import { isAbsolutePath } from './generated/code-current/file-output-normalize.mjs';
import { joinPath } from './host-path-model.mjs';

// The shipped breadcrumb uses absolute paths. The host stores in-root file
// tabs by relative path; preserve that identity when opening from a segment.
export function createBreadcrumbLister({ root, list, onOpenFile, posix = !/^[A-Za-z]:|^\\\\/.test(root) }) {
  const base = root.replace(posix ? /\/+$/ : /[\\/]+$/, '');
  const relative = (path) => {
    if (!pathWithinRoot(path, root, posix)) return path;
    const rest = path.slice(base.length).replace(posix ? /^\/+/ : /^[\\/]+/, '');
    return posix ? rest : rest.replace(/\\/g, '/');
  };
  const absolute = (path) => {
    if (isAbsolutePath(path)) return path;
    return posix ? `${base}/${path}` : joinPath(root, path, { windows: true });
  };
  return {
    root,
    list: async dir => (await list(relative(dir))).map(entry => ({ ...entry, path: absolute(entry.path) })),
    onOpenFile: (path, options) => onOpenFile(relative(path), options),
  };
}
