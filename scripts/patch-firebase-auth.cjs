const fs = require('fs');
const path = require('path');

function patchDir(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      patchDir(fullPath);
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      let content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes("Pending promise was never set")) {
        console.log("Found assertion in:", fullPath);
        // Replace assertion in resolve and reject
        const patched = content.replace(
          /debugAssert\(this\.pendingPromise,\s*['"]Pending promise was never set['"]\);/g,
          'if (!this.pendingPromise) { try { this.unregisterAndCleanUp(); } catch (e) {} return; }'
        );
        if (patched !== content) {
          fs.writeFileSync(fullPath, patched, 'utf8');
          console.log("Successfully patched:", fullPath);
        }
      }
    }
  }
}

const authDirs = [
  path.join(__dirname, '../node_modules/@firebase/auth'),
  path.join(__dirname, '../node_modules/firebase/auth')
];

for (const d of authDirs) {
  patchDir(d);
}
console.log("Firebase Auth assertion patching completed.");
