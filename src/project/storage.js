import { validateDependencies, validateLibraries } from './libraries.js';

const format = 'pyblocks';
const version = 1;
export const PROJECT_EXTENSION = '.pyblocks.json';

export function projectFilename(name, fallback = 'project') {
  const safe = String(name ?? '').trim().replace(/[\\/:*?"<>|]/g, '_');
  return (safe || fallback) + PROJECT_EXTENSION;
}

export function projectNameFromFilename(filename) {
  // Earlier exports used .blockly.json; the actual project format is unchanged.
  return String(filename).replace(/(?:\.pyblocks|\.blockly)?\.json$/i, '');
}

export class ProjectError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function createProject(workspace, manualCode = null, libraries = [], dependencies = []) {
  return { format, version, workspace, manualCode, libraries, dependencies };
}

export function parseProject(text) {
  let project;
  try {
    project = JSON.parse(text);
  } catch {
    throw new ProjectError('projectInvalid');
  }
  if (project?.format !== format) throw new ProjectError('projectInvalid');
  if (project.version !== version) throw new ProjectError('projectUnsupported');
  const { workspace, manualCode, libraries = [], dependencies = [] } = project;
  if (!workspace || typeof workspace !== 'object' || Array.isArray(workspace) ||
      (manualCode !== null && typeof manualCode !== 'string')) {
    throw new ProjectError('projectInvalid');
  }
  if ('blocks' in workspace && (!workspace.blocks || !Array.isArray(workspace.blocks.blocks))) {
    throw new ProjectError('projectInvalid');
  }
  try {
    validateLibraries(libraries);
    validateDependencies(dependencies, libraries);
  } catch {
    throw new ProjectError('projectInvalid');
  }
  return createProject(workspace, manualCode, libraries, dependencies);
}
