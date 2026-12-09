export const PROJECT_FOLDERS = ['public', 'rust-rail-welding', 'server', 'src'] as const;

export type ProjectFolderEntry = {
  name: string;
  isDirectory: boolean;
};
