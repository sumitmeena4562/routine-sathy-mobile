// scripts/mocks/loader.mjs
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'react-native') {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,export const Platform = { OS: "ios" };',
    };
  }
  if (specifier === 'expo-constants') {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,export default { expoConfig: {} };',
    };
  }
  if (specifier === 'expo-device') {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,export const isDevice = true;',
    };
  }
  if (specifier === '@/utils/storage') {
    return {
      shortCircuit: true,
      url: new URL('./storage.mjs', import.meta.url).href,
    };
  }
  if (specifier === '@/services/routine') {
    return {
      shortCircuit: true,
      url: new URL('./routine.mjs', import.meta.url).href,
    };
  }
  if (specifier === '@/services/api') {
    return {
      shortCircuit: true,
      url: new URL('./api.mjs', import.meta.url).href,
    };
  }
  if (specifier.startsWith('@/types/')) {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,export {};',
    };
  }
  if (specifier.startsWith('@/')) {
    const relativePath = specifier.slice(2);
    let resolvedPath = path.resolve(process.cwd(), 'src', relativePath);
    if (!fs.existsSync(resolvedPath) && fs.existsSync(resolvedPath + '.ts')) {
      resolvedPath = resolvedPath + '.ts';
    }
    return {
      shortCircuit: true,
      url: pathToFileURL(resolvedPath).href,
    };
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
    try {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const targetPath = path.resolve(parentDir, specifier);
      if (!fs.existsSync(targetPath) && fs.existsSync(targetPath + '.ts')) {
        return {
          shortCircuit: true,
          url: pathToFileURL(targetPath + '.ts').href,
        };
      }
    } catch {
      // ignore
    }
  }
  return nextResolve(specifier, context);
}
