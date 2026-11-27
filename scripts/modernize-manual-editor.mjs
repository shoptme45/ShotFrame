import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('web/src/pages/ManualEditorPage.tsx');
let content = fs.readFileSync(file, 'utf8');

console.log('Original length:', content.length);

// 1. Add icons if missing
if (!content.includes('SquareDashed')) {
  content = content.replace(
    "import {\n  Scissors,",
    "import {\n  SquareDashed,\n  Settings2,\n  GripVertical,\n  Scissors,"
  );
}

fs.writeFileSync(file, content, 'utf8');
console.log('Saved icons update.');
