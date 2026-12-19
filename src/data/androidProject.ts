import { ControlProfile, EngineConfig, ProjectFile, ProjectMetadata } from '../types/project';
import { generateCppJni } from './generators/cppJni';
import { generateGradleAndManifest } from './generators/gradleAndManifest';
import { generateKotlinCore } from './generators/kotlinCore';
import { generateKotlinUi } from './generators/kotlinUi';
import { generateRustCore } from './generators/rustCore';
import { generateScriptsAndDocs } from './generators/scriptsAndDocs';

export function buildAndroidProjectFiles(
  meta: ProjectMetadata,
  engineConfig: EngineConfig,
  controlProfiles: ControlProfile[]
): ProjectFile[] {
  return [
    ...generateGradleAndManifest(meta),
    ...generateRustCore(meta),
    ...generateCppJni(meta),
    ...generateKotlinCore(meta),
    ...generateKotlinUi(meta),
    ...generateScriptsAndDocs(meta, engineConfig, controlProfiles),
  ];
}
