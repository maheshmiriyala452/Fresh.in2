const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/**
 * Windows OneDrive cloud-synced folders mark files with FILE_ATTRIBUTE_REPARSE_POINT,
 * which causes Node's fs.readdir({ withFileTypes: true }) to misreport regular files as symlinks.
 * Restore true file/directory types via lstatSync when a reparse point is not a genuine OS symlink
 * so Metro's file map can resolve workspace and node_modules packages reliably.
 */
if (process.platform === 'win32' && !fs.__freshinDirentPatched) {
  fs.__freshinDirentPatched = true;
  const origReaddir = fs.readdir;
  fs.readdir = function patchedReaddir(dirPath, options, cb) {
    const callback = typeof options === 'function' ? options : cb;
    const opts = typeof options === 'function' ? undefined : options;
    if (!opts || !opts.withFileTypes) {
      return origReaddir.call(this, dirPath, options, cb);
    }
    return origReaddir.call(this, dirPath, opts, (err, entries) => {
      if (err || !Array.isArray(entries)) return callback(err, entries);
      for (const entry of entries) {
        if (entry && entry.isSymbolicLink && entry.isSymbolicLink()) {
          try {
            const st = fs.lstatSync(path.join(String(dirPath), entry.name));
            if (!st.isSymbolicLink()) {
              entry.isSymbolicLink = () => false;
              entry.isDirectory = () => st.isDirectory();
              entry.isFile = () => st.isFile();
            }
          } catch {
            // Keep original dirent if lstat fails
          }
        }
      }
      callback(null, entries);
    });
  };
}

module.exports = getDefaultConfig(__dirname);
