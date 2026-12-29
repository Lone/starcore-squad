import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

/**
 * Minimal ESM resolve hook so Node's native TS type-stripping can load
 * Cocos Creator's extensionless relative imports inside assets/scripts/.
 */
export async function resolve(specifier, context, nextResolve) {
    if (
        (specifier.startsWith('./') || specifier.startsWith('../'))
        && !path.extname(specifier)
        && context.parentURL
        && context.parentURL.startsWith('file://')
    ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
        if (existsSync(tsCandidate)) {
            return nextResolve(pathToFileURL(tsCandidate).href, context);
        }
        const indexCandidate = path.resolve(parentDir, specifier, 'index.ts');
        if (existsSync(indexCandidate)) {
            return nextResolve(pathToFileURL(indexCandidate).href, context);
        }
    }
    return nextResolve(specifier, context);
}
