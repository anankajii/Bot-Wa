// lightweight health check: ensure index.js parses (ESM-compatible)
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const indexPath = join(__dirname, 'index.js');

const nodeCmd = process.execPath;
console.log('Running syntax check: ', nodeCmd, '--check', indexPath);

const child = spawn(nodeCmd, ['--check', indexPath], { stdio: 'inherit' });

child.on('error', (err) => {
	console.error('ERROR: failed to run node --check', err);
	process.exit(2);
});

child.on('exit', (code) => {
	if (code === 0) {
		console.log('OK: index.js syntax check passed');
		process.exit(0);
	} else {
		console.error('ERROR: node --check failed with exit code', code);
		process.exit(code || 1);
	}
});

