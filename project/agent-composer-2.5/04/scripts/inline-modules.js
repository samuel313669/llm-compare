const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

['gear-train', 'tourbillon', 'markers', 'themes'].forEach((m) => {
  const js = fs.readFileSync(path.join(root, 'modules', m + '.js'), 'utf8');
  const tag = '<script src="modules/' + m + '.js"></script>';
  html = html.replace(tag, '<script>\n' + js + '\n</script>');
});

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Inlined modules into index.html');