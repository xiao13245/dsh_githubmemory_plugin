window.__ModuleLoader__.load({
  id: 'dsh_githubmemory_plugin',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const NS = 'local-file-backup';
    const PANEL_ID = 'local-file-backup';
    const REMOTE = 'localFileBackup';

    const zh = {
      panel: '本地文件备份',
      panelDesc: '把选定的本地文件夹备份到 GitHub。每次备份都在临时仓库里完成，用完即删。',
      backupAll: '备份全部',
      addRepo: '添加仓库',
      createRepo: '新建仓库',
      addFolder: '添加文件夹',
      backupRepo: '立即备份',
      removeRepo: '移除仓库',
      remove: '移除',
      cancel: '取消',
      loading: '正在读取备份配置…',
      loadErrorTitle: '无法读取备份配置',
      loadErrorBody: '插件保存的仓库和文件夹映射暂时读不出来。',
      retry: '重试',
      repoCount: '{count} 个仓库',
      folderCount: '{count} 个本地文件夹',
      emptyTitle: '还没有备份仓库',
      emptyBody: '先添加一个 GitHub 仓库，再把它需要的本地文件夹放进来。点击“备份全部”，远端就会更新到这份文件夹的快照。',
      emptyNote: '公开仓库可以直接添加；私有仓库需要本机 Git 能登录你的 GitHub 账号（Git Credential Manager 或 SSH 密钥）。',
      noFolders: '还没有绑定本地文件夹。',
      folderTarget: '仓库内 /{target}/',
      folderTargetRoot: '仓库根目录',
      repoActionsAria: '仓库操作',
      folderListAria: '本地文件夹映射',
      removeFolderAria: '移除文件夹 {name}',
      branchLabel: '分支 {branch}',
      lastBackupLabel: '上次备份 {time}',
      commitSha: '提交 {sha}',
      neverBackedUp: '尚未备份',
      addRepoTitle: '添加 GitHub 仓库',
      addRepoDesc: '粘贴 GitHub 仓库链接。插件会读取仓库名称，并确认默认分支。',
      repoUrlLabel: '仓库链接',
      repoUrlPlaceholder: 'https://github.com/owner/repo.git',
      urlRequired: '请先粘贴 GitHub 仓库链接。',
      addRepoSubmit: '添加仓库',
      adding: '正在验证…',
      createRepoTitle: '新建 GitHub 仓库',
      createRepoDesc: '输入名称，插件会用本机 Git 已登录的 GitHub 账号创建仓库，并直接加入备份列表。',
      repoNameLabel: '仓库名称',
      repoNamePlaceholder: 'my-backup',
      repoNameHint: '只能包含字母、数字、点、短横线和下划线，最多 100 个字符。',
      repoNameRequired: '请先输入仓库名称。',
      repoOwnerLabel: '用于创建的 GitHub 账号',
      repoOwnerPlaceholder: '选择 GitHub 账号…',
      repoOwnerLoading: '正在读取本机 Git 登录账号…',
      repoOwnerSole: '将使用本机 Git 登录的账号 @{account}。',
      repoOwnerNone: '未读取到 Git Credential Manager 账号列表，将尝试使用系统默认 Git 凭据。',
      repoOwnerLoadFailed: '无法读取 GitHub 账号列表：{message}',
      repoOwnerRequired: '请选择用于创建仓库的 GitHub 账号。',
      repoPublicLabel: '公开仓库',
      repoPublicHint: '不勾选时创建为私有仓库。公开仓库中的文件任何人都能看到。',
      createRepoSubmit: '创建并添加',
      creatingRepo: '正在创建…',
      addFolderTitle: '添加本地文件夹',
      addFolderDesc: '选择要备份的本地文件夹，或粘贴它的绝对路径。添加后只会在备份时读取它。',
      folderPathLabel: '文件夹绝对路径',
      folderPathPlaceholder: 'C:\\Users\\you\\Documents\\project',
      folderPathRequired: '请先选择文件夹，或粘贴绝对路径。',
      chooseFolder: '选择文件夹…',
      choosing: '正在打开…',
      addFolderSubmit: '添加文件夹',
      addingFolder: '正在添加…',
      syncToRoot: '同步到仓库根目录',
      syncToRootHint: '把文件夹里的内容直接放到仓库根目录，不创建同名子文件夹；适合需要让 README 显示在仓库首页的项目仓库。根目录模式只能映射这一个文件夹，请先移除该仓库的其他映射。',
      pickFailed: '无法打开文件夹选择器：{message}',
      removeRepoTitle: '移除这个仓库？',
      removeRepoBody: '“{name}”的映射会从插件中移除。GitHub 仓库和本地文件都不会被删除。',
      removeRepoConfirm: '移除仓库',
      removing: '正在移除…',
      removeFolderTitle: '停止备份这个文件夹？',
      removeFolderBody: '“{name}”不会再被备份，本地文件不会被删除。下次备份该仓库时，它也会从仓库快照中移除。',
      removeFolderConfirm: '停止备份',
      removingFolder: '正在移除…',
      backupProgress: '正在备份 {current}/{total}：{name}',
      backupProgressAria: '正在备份本地文件夹',
      backupPreparing: '正在准备备份：{name}',
      backupCommitting: '正在生成快照提交…',
      backupCommittingBatch: '正在准备第 {current}/{total} 批提交…',
      backupPushing: '正在推送提交…',
      backupPushingBatch: '正在分批推送：第 {current}/{total} 批',
      backupFinalizing: '正在更新远端快照…',
      backupVerifying: '正在确认远端最新提交…',
      backupCancelling: '正在停止备份…',
      stopBackup: '停止备份',
      stoppingBackup: '正在停止…',
      backupStopped: '备份已停止，未完成的仓库不会更新远端。',
      backupStoppedSaved: '停止前已成功备份 {count} 个仓库。',
      stopFailedTitle: '无法发送停止请求。',
      backupJobLost: '后台备份任务已不存在（插件可能已重新加载）。请检查仓库状态后再试。',
      folderProgressAria: '文件夹 {name} 的备份进度',
      nothingToBackup: '还没有可备份的本地文件夹。先给仓库添加文件夹。',
      backupAllDone: '已备份 {count} 个仓库，远端已确认最新。',
      backupAllCurrent: '所有仓库都已是最新，无需新的提交。',
      backupOnePushed: '已备份“{name}”，远端已确认最新。',
      backupOneCurrent: '“{name}”已是最新。',
      backupCompleteTitle: '备份完成',
      backupSkippedTitle: '备份完成，但跳过了 {count} 个大文件。',
      backupSkippedNote: 'GitHub 不接受超过 100 MB 的单个文件。以下文件未上传，本地文件保持不变：',
      backupSkippedFile: '{path}（{size}）',
      backupSkippedMore: '另有 {count} 个文件未列出。',
      backupPartial: '已备份 {success} 个仓库，{failed} 个仓库备份失败。',
      backupFailedTitle: '{failed} 个仓库备份失败。',
      repoAdded: '已添加仓库“{name}”。',
      repoCreated: '已创建并添加仓库“{name}”。',
      folderAdded: '已添加“{name}”的备份映射。',
      folderRemoved: '已停止备份“{name}”。下次备份该仓库时会更新远端快照。',
      repoRemoved: '已移除仓库“{name}”，本地文件和 GitHub 仓库都未改动。',
      dismissNotice: '关闭通知',
      workflowNote: '每次备份先克隆到临时仓库，推送并确认远端提交后才删除临时目录。仓库根目录由当前映射生成，超过 100 MB 的单个文件会被跳过，大快照会自动分批推送；请使用专用备份仓库。',
      requestFailed: '备份操作失败，请稍后再试。',
      invalidResponse: 'Host 返回了无法识别的响应。',
      unknownError: '出现未知错误。',
    };

    const en = {
      panel: 'Local file backup',
      panelDesc: 'Back up selected local folders to GitHub. Every backup runs in a disposable temporary clone.',
      backupAll: 'Back up all',
      addRepo: 'Add repository',
      createRepo: 'New repository',
      addFolder: 'Add folder',
      backupRepo: 'Back up now',
      removeRepo: 'Remove repository',
      remove: 'Remove',
      cancel: 'Cancel',
      loading: 'Loading backup settings…',
      loadErrorTitle: 'Backup settings could not be loaded',
      loadErrorBody: 'The repository and folder mappings saved by the plugin are temporarily unavailable.',
      retry: 'Retry',
      repoCount: '{count} repositories',
      folderCount: '{count} local folders',
      emptyTitle: 'No backup repositories yet',
      emptyBody: 'Add a GitHub repository, then map the local folders it should receive. Choose “Back up all” to update the remote to a snapshot of those folders.',
      emptyNote: 'Public repositories work immediately. For a private repository, Git on this machine must be able to sign in to your GitHub account (Git Credential Manager or an SSH key).',
      noFolders: 'No local folders mapped yet.',
      folderTarget: 'In repo /{target}/',
      folderTargetRoot: 'Repository root',
      repoActionsAria: 'Repository actions',
      folderListAria: 'Mapped local folders',
      removeFolderAria: 'Remove folder {name}',
      branchLabel: 'Branch {branch}',
      lastBackupLabel: 'Last backup {time}',
      commitSha: 'Commit {sha}',
      neverBackedUp: 'Not backed up yet',
      addRepoTitle: 'Add GitHub repository',
      addRepoDesc: 'Paste the GitHub repository URL. The plugin reads its name and confirms the default branch.',
      repoUrlLabel: 'Repository URL',
      repoUrlPlaceholder: 'https://github.com/owner/repo.git',
      urlRequired: 'Paste a GitHub repository URL first.',
      addRepoSubmit: 'Add repository',
      adding: 'Verifying…',
      createRepoTitle: 'Create a GitHub repository',
      createRepoDesc: 'Enter a name. The plugin creates the repository with the GitHub account signed in to Git on this machine and adds it to the backup list.',
      repoNameLabel: 'Repository name',
      repoNamePlaceholder: 'my-backup',
      repoNameHint: 'Use letters, numbers, dots, hyphens and underscores. Maximum 100 characters.',
      repoNameRequired: 'Enter a repository name first.',
      repoOwnerLabel: 'GitHub account for this repository',
      repoOwnerPlaceholder: 'Choose a GitHub account…',
      repoOwnerLoading: 'Reading Git sign-in accounts on this machine…',
      repoOwnerSole: 'Will use the account signed in to Git on this machine: @{account}.',
      repoOwnerNone: 'No Git Credential Manager account list was found. The system default Git credential will be tried.',
      repoOwnerLoadFailed: 'Could not read the GitHub account list: {message}',
      repoOwnerRequired: 'Choose the GitHub account to create this repository under.',
      repoPublicLabel: 'Public repository',
      repoPublicHint: 'Leave unchecked to create a private repository. Anyone can see files in a public repository.',
      createRepoSubmit: 'Create and add',
      creatingRepo: 'Creating…',
      addFolderTitle: 'Add local folder',
      addFolderDesc: 'Choose the local folder to back up, or paste its absolute path. It is only read when a backup runs.',
      folderPathLabel: 'Absolute folder path',
      folderPathPlaceholder: 'C:\\Users\\you\\Documents\\project',
      folderPathRequired: 'Choose a folder or paste its absolute path first.',
      chooseFolder: 'Choose folder…',
      choosing: 'Opening…',
      addFolderSubmit: 'Add folder',
      addingFolder: 'Adding…',
      syncToRoot: 'Sync to repository root',
      syncToRootHint: 'Place this folder’s contents directly at the repository root instead of inside a same-named subfolder. Useful when a project README should appear on the GitHub home page. Root mode allows only this one folder; remove other mappings from the repository first.',
      pickFailed: 'Could not open the folder picker: {message}',
      removeRepoTitle: 'Remove this repository?',
      removeRepoBody: '“{name}” will be unmapped from the plugin. Neither the GitHub repository nor any local file is deleted.',
      removeRepoConfirm: 'Remove repository',
      removing: 'Removing…',
      removeFolderTitle: 'Stop backing up this folder?',
      removeFolderBody: '“{name}” will no longer be backed up, and local files are left untouched. It will also be removed from the remote snapshot the next time this repository is backed up.',
      removeFolderConfirm: 'Stop backing up',
      removingFolder: 'Removing…',
      backupProgress: 'Backing up {current}/{total}: {name}',
      backupProgressAria: 'Backing up local folders',
      backupPreparing: 'Preparing backup: {name}',
      backupCommitting: 'Creating the snapshot commit…',
      backupCommittingBatch: 'Preparing batch commit {current}/{total}…',
      backupPushing: 'Pushing the commit…',
      backupPushingBatch: 'Pushing snapshot batch {current}/{total}…',
      backupFinalizing: 'Updating the remote snapshot…',
      backupVerifying: 'Confirming the latest commit on the remote…',
      backupCancelling: 'Stopping the backup…',
      stopBackup: 'Stop backup',
      stoppingBackup: 'Stopping…',
      backupStopped: 'Backup stopped. Unfinished repositories were not updated on the remote.',
      backupStoppedSaved: '{count} repositories finished before stopping.',
      stopFailedTitle: 'Could not send the stop request.',
      backupJobLost: 'The background backup job is no longer available (the plugin may have reloaded). Check the repository state and try again.',
      folderProgressAria: 'Backup progress for folder {name}',
      nothingToBackup: 'There are no local folders to back up yet. Add a folder to a repository first.',
      backupAllDone: '{count} repositories backed up and confirmed on the remote.',
      backupAllCurrent: 'All repositories are already up to date. No new commit was needed.',
      backupOnePushed: '“{name}” was backed up and confirmed on the remote.',
      backupOneCurrent: '“{name}” is already up to date.',
      backupCompleteTitle: 'Backup complete',
      backupSkippedTitle: 'Backup complete, but {count} large files were skipped.',
      backupSkippedNote: 'GitHub does not accept files larger than 100 MB. These files were left out of the snapshot; your local files are unchanged:',
      backupSkippedFile: '{path} ({size})',
      backupSkippedMore: '{count} more files not listed.',
      backupPartial: '{success} repositories backed up; {failed} failed.',
      backupFailedTitle: '{failed} repositories failed to back up.',
      repoAdded: 'Repository “{name}” added.',
      repoCreated: 'Repository “{name}” created and added.',
      folderAdded: '“{name}” is now mapped for backup.',
      folderRemoved: '“{name}” is no longer backed up. The remote snapshot changes on the next backup of this repository.',
      repoRemoved: 'Repository “{name}” was removed. Local files and the GitHub repository were not changed.',
      dismissNotice: 'Dismiss notification',
      workflowNote: 'Each backup uses a temporary clone that is deleted after the push is confirmed. The remote root mirrors your mappings; files over 100 MB are skipped, and large snapshots are pushed in batches. Use a dedicated backup repository.',
      requestFailed: 'The backup operation failed. Try again in a moment.',
      invalidResponse: 'The Host returned a response that could not be recognized.',
      unknownError: 'Something went wrong.',
    };

    const CSS = `
.lfb-page {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  box-sizing: border-box;
  height: 100%;
  overflow: auto;
  padding: 30px clamp(20px, 4vw, 48px) 56px;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-border-l2) transparent;
}
.lfb-page *, .lfb-dialog *, .lfb-page *::before, .lfb-dialog *::before { box-sizing: border-box; }
.lfb-shell { width: 100%; max-width: 980px; margin: 0 auto; }
.lfb-head { display: flex; align-items: flex-start; gap: 14px; }
.lfb-titleMark { flex: none; width: 38px; height: 38px; margin-top: 1px; color: var(--dsw-alias-brand-primary); }
.lfb-titleMark svg { display: block; width: 100%; height: 100%; }
.lfb-headCopy { min-width: 0; }
.lfb-title { margin: 0; font-size: clamp(25px, 2.8vw, 31px); line-height: 1.2; font-weight: 620; letter-spacing: -0.025em; }
.lfb-desc { margin: 8px 0 0; max-width: 66ch; color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1.65; }
.lfb-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; margin-top: 24px; padding-top: 18px; border-top: 1px solid var(--dsw-alias-border-l1); }
.lfb-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-height: 28px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.5; }
.lfb-factSep { width: 1px; height: 12px; background: var(--dsw-alias-border-l2); }
.lfb-toolbarActions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }
.lfb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex: none; height: 34px; padding: 0 14px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 520; line-height: 1; white-space: nowrap; cursor: pointer; transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, opacity 150ms ease; }
.lfb-btn--sm { height: 30px; padding: 0 10px; font-size: 12.5px; border-radius: 7px; }
.lfb-btn--primary { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary); }
.lfb-btn--primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary)); }
.lfb-btn--secondary { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); }
.lfb-btn--secondary:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.lfb-btn--ghost { color: var(--dsw-alias-label-secondary); }
.lfb-btn--ghost:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.lfb-btn--danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, transparent); }
.lfb-btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent); }
.lfb-btn--dangerSolid { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-state-error-primary); }
.lfb-btn--dangerSolid:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary)); }
.lfb-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.lfb-btn:focus-visible, .lfb-dialogClose:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lfb-spinner { display: inline-block; flex: none; width: 13px; height: 13px; border: 2px solid color-mix(in srgb, currentColor 28%, transparent); border-top-color: currentColor; border-radius: 50%; animation: lfb-spin 800ms linear infinite; }
.lfb-loadingState { display: flex; align-items: center; gap: 10px; padding: 42px 0; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.lfb-errorState { margin-top: 24px; padding: 22px 0 22px 18px; border-left: 2px solid var(--dsw-alias-state-error-primary); }
.lfb-errorTitle { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.5; }
.lfb-errorBody { margin: 5px 0 0; max-width: 64ch; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.65; }
.lfb-errorDetail { margin: 10px 0 0; max-width: 76ch; color: var(--dsw-alias-state-error-primary); font-size: 12.5px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-wrap; }
.lfb-errorActions { margin-top: 14px; }
.lfb-notice { display: flex; align-items: flex-start; gap: 10px; margin-top: 20px; padding: 12px 10px 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.lfb-noticeMark { flex: none; width: 7px; height: 7px; margin-top: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); }
.lfb-notice--success { border-top-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, var(--dsw-alias-border-l1)); }
.lfb-notice--success .lfb-noticeMark { background: var(--dsw-alias-state-success-primary); }
.lfb-notice--warning { border-top-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, var(--dsw-alias-border-l1)); }
.lfb-notice--warning .lfb-noticeMark { background: var(--dsw-alias-state-warn-primary); }
.lfb-notice--error .lfb-noticeMark { background: var(--dsw-alias-state-error-primary); }
.lfb-noticeBody { flex: 1; min-width: 0; }
.lfb-noticeTitle { margin: 0; font-size: 13px; font-weight: 540; line-height: 1.55; overflow-wrap: anywhere; }
.lfb-noticeList { margin: 5px 0 0; padding-left: 17px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; }
.lfb-noticeList li { white-space: pre-wrap; overflow-wrap: anywhere; }
.lfb-dialogClose { flex: none; width: 26px; height: 26px; margin: -2px -3px 0 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 19px; line-height: 1; cursor: pointer; }
.lfb-dialogClose:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.lfb-toast { position: fixed; top: 24px; right: clamp(16px, 3vw, 32px); z-index: 1000; display: flex; align-items: flex-start; gap: 11px; width: min(420px, calc(100vw - 32px)); padding: 14px 10px 14px 14px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); animation: lfb-toast-in 180ms ease-out; }
.lfb-toast--success { border-left: 3px solid var(--dsw-alias-state-success-primary); }
.lfb-toast--warning { border-left: 3px solid var(--dsw-alias-state-warn-primary); }
.lfb-toast--error { border-left: 3px solid var(--dsw-alias-state-error-primary); }
.lfb-toastIcon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }
.lfb-toast--success .lfb-toastIcon { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.lfb-toast--warning .lfb-toastIcon { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.lfb-toast--error .lfb-toastIcon { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.lfb-toastBody { flex: 1; min-width: 0; }
.lfb-toastTitle { margin: 0; font-size: 13.5px; font-weight: 620; line-height: 1.5; overflow-wrap: anywhere; }
.lfb-toastMessage { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; overflow-wrap: anywhere; }
.lfb-toastList { margin: 5px 0 0; padding-left: 17px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; }
.lfb-toastList li { white-space: pre-wrap; overflow-wrap: anywhere; }
.lfb-toastClose { flex: none; width: 24px; height: 24px; margin: -2px 0 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 18px; line-height: 1; cursor: pointer; }
.lfb-toastClose:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); }
.lfb-toastClose:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lfb-progress { margin-top: 20px; padding: 13px 15px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); }
.lfb-progressHead { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 520; line-height: 1.5; }
.lfb-progressHead svg { flex: none; color: var(--dsw-alias-brand-primary); }
.lfb-progressText { flex: 1 1 180px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lfb-progressActions { flex: none; margin-left: 2px; }
.lfb-progressTrack { position: relative; height: 5px; margin-top: 10px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-border-l1); }
.lfb-progressBar { display: block; height: 100%; width: 38%; border-radius: inherit; background: var(--dsw-alias-brand-primary); animation: lfb-progress-slide 1.5s ease-in-out infinite; }
.lfb-list { margin: 24px 0 0; padding: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.lfb-repo { display: grid; grid-template-columns: 30px minmax(0, 1fr); column-gap: 12px; padding: 22px 0 24px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.lfb-repoMark { width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border-radius: 9px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.lfb-repoBody { min-width: 0; }
.lfb-repoHead { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 10px 16px; }
.lfb-repoIdentity { min-width: 0; flex: 1 1 220px; }
.lfb-repoTitleRow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.lfb-repoName { margin: 0; font-size: 16px; line-height: 1.45; font-weight: 620; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.lfb-chip { display: inline-flex; align-items: center; max-width: 100%; padding: 2px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); font-size: 11.5px; line-height: 1.45; overflow-wrap: anywhere; }
.lfb-url { margin-top: 4px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; user-select: text; }
.lfb-repoActions { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; margin: -2px -4px 0 0; }
.lfb-folders { margin: 14px 0 0; padding: 0; list-style: none; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
.lfb-folder { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; align-items: start; gap: 8px 9px; padding: 10px 9px 11px 12px; }
.lfb-folder + .lfb-folder { border-top: 1px solid var(--dsw-alias-border-l1); }
.lfb-folderIcon { margin-top: 2px; color: var(--dsw-alias-label-secondary); }
.lfb-folderMain { min-width: 0; }
.lfb-folderName { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 9px; font-size: 13px; font-weight: 560; line-height: 1.5; }
.lfb-folderNameText { overflow-wrap: anywhere; }
.lfb-target { color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-weight: 400; overflow-wrap: anywhere; }
.lfb-target.is-root { color: var(--dsw-alias-brand-primary); }
.lfb-path { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 11.5px; line-height: 1.55; overflow-wrap: anywhere; user-select: text; }
.lfb-folder .lfb-btn { margin-top: -2px; }
.lfb-folderProgress { display: flex; align-items: center; gap: 8px; margin-top: 7px; }
.lfb-folderProgressTrack { flex: 1 1 auto; height: 3px; border-radius: 999px; overflow: hidden; background: var(--dsw-alias-border-l1); }
.lfb-folderProgressBar { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width 200ms ease; }
.lfb-folderProgress.is-done .lfb-folderProgressBar { background: var(--dsw-alias-state-success-primary); }
.lfb-folderProgressText { flex: none; min-width: 34px; text-align: right; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; font-variant-numeric: tabular-nums; }
.lfb-addFolderRow { display: flex; justify-content: flex-start; margin-top: 9px; }
.lfb-noFolders { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; margin-top: 14px; padding: 12px 12px 12px 14px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.55; }
.lfb-repoFoot { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 9px; margin-top: 11px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
.lfb-statusDot { flex: none; width: 6px; height: 6px; margin-right: 2px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.lfb-statusDot.is-done { background: var(--dsw-alias-state-success-primary); }
.lfb-commit { padding: 1px 5px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 5px; color: var(--dsw-alias-label-secondary); font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 11px; line-height: 1.5; }
.lfb-empty { display: grid; grid-template-columns: minmax(0, 136px) minmax(0, 1fr); align-items: center; gap: clamp(20px, 4vw, 44px); margin-top: 26px; padding: clamp(26px, 4.6vw, 46px) clamp(20px, 4.4vw, 42px); border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.lfb-emptyArt { width: 100%; max-width: 136px; height: auto; color: var(--dsw-alias-brand-primary); }
.lfb-emptyArt svg { display: block; width: 100%; height: auto; overflow: visible; }
.lfb-emptyCopy { min-width: 0; }
.lfb-emptyTitle { margin: 0; font-size: clamp(19px, 2vw, 22px); font-weight: 600; line-height: 1.35; letter-spacing: -0.015em; }
.lfb-emptyBody { margin: 9px 0 0; max-width: 54ch; color: var(--dsw-alias-label-secondary); font-size: 13.5px; line-height: 1.7; }
.lfb-emptyNote { margin: 12px 0 0; max-width: 62ch; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65; }
.lfb-emptyActions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.lfb-footnote { margin: 24px 0 0; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }

.lfb-dialog { box-sizing: border-box; width: min(480px, calc(100vw - 32px)); max-height: min(86vh, 680px); margin: auto; padding: 0; overflow: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); border-radius: 16px; box-shadow: 0 24px 64px color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent); }
.lfb-dialog::backdrop { background: color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); backdrop-filter: blur(2px); }
.lfb-dialog:focus { outline: none; }
.lfb-dialogBody { padding: 22px 22px 20px; }
.lfb-dialogTitle { margin: 0; font-size: 18px; line-height: 1.4; font-weight: 620; letter-spacing: -0.015em; }
.lfb-dialogDesc { margin: 7px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.7; }
.lfb-dialogText { margin: 10px 0 0; color: var(--dsw-alias-label-primary); font-size: 13.5px; line-height: 1.7; overflow-wrap: anywhere; }
.lfb-form { display: block; }
.lfb-field { margin-top: 18px; }
.lfb-label { display: block; margin-bottom: 6px; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 540; line-height: 1.5; }
.lfb-input { display: block; width: 100%; height: 40px; min-width: 0; padding: 0 11px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; font: inherit; font-size: 13px; line-height: 1.4; outline: none; transition: border-color 150ms ease, box-shadow 150ms ease; }
.lfb-select { padding-right: 8px; }
.lfb-fieldHint { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.lfb-fieldHint--error { color: var(--dsw-alias-state-error-primary); }
.lfb-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.78; }
.lfb-input:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
.lfb-input:disabled { opacity: 0.6; cursor: not-allowed; }
.lfb-check { display: flex; align-items: flex-start; gap: 9px; margin-top: 14px; color: var(--dsw-alias-label-primary); cursor: pointer; }
.lfb-checkInput { flex: none; width: 15px; height: 15px; margin: 2px 0 0; accent-color: var(--dsw-alias-brand-primary); cursor: inherit; }
.lfb-checkInput:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lfb-checkInput:disabled { opacity: 0.6; cursor: not-allowed; }
.lfb-checkText { min-width: 0; }
.lfb-checkTitle { display: block; font-size: 13px; font-weight: 540; line-height: 1.5; }
.lfb-checkHint { display: block; margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.lfb-pathPick { display: flex; align-items: stretch; gap: 8px; }
.lfb-pathPick .lfb-input { flex: 1 1 auto; }
.lfb-pathPick .lfb-btn { flex: none; height: 40px; padding: 0 11px; }
.lfb-inlineError { margin: 12px 0 0; padding: 9px 11px; color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 26%, transparent); border-radius: 8px; font-size: 12.5px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-wrap; }
.lfb-dialogActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 20px; }

@keyframes lfb-spin { to { transform: rotate(360deg); } }
@keyframes lfb-progress-slide { from { transform: translateX(-110%); } to { transform: translateX(300%); } }
@keyframes lfb-toast-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 620px) {
  .lfb-page { padding: 22px 16px 44px; }
  .lfb-head { gap: 11px; }
  .lfb-titleMark { width: 32px; height: 32px; margin-top: 2px; }
  .lfb-toolbarActions { width: 100%; margin-left: 0; }
  .lfb-toolbarActions .lfb-btn { flex: 1 1 auto; }
  .lfb-repo { grid-template-columns: 26px minmax(0, 1fr); column-gap: 9px; }
  .lfb-repoMark { width: 26px; height: 26px; border-radius: 8px; }
  .lfb-repoActions { margin-right: 0; }
  .lfb-folder { grid-template-columns: 17px minmax(0, 1fr) auto; gap: 7px 7px; padding-left: 10px; padding-right: 6px; }
  .lfb-empty { grid-template-columns: 1fr; gap: 18px; }
  .lfb-emptyArt { max-width: 112px; }
  .lfb-dialogBody { padding: 20px 18px 18px; }
  .lfb-input { font-size: 16px; }
  .lfb-pathPick { flex-wrap: wrap; }
  .lfb-pathPick .lfb-btn { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .lfb-btn, .lfb-input { transition: none; }
  .lfb-spinner { animation: none; border-top-color: currentColor; opacity: 0.7; }
  .lfb-progressBar { width: 100%; opacity: 0.5; animation: none; }
  .lfb-folderProgressBar { transition: none; }
  .lfb-toast { animation: none; }
}
`;

    function interpolate(template, vars) {
      return String(template == null ? '' : template).replace(/\{(\w+)\}/g, (match, key) => (
        vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
      ));
    }

    function errorMessage(error) {
      if (error && typeof error.message === 'string' && error.message.trim() !== '') return error.message;
      if (typeof error === 'string' && error.trim() !== '') return error;
      return '';
    }

    function formatTime(value) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return String(value == null ? '' : value);
      try {
        return new Intl.DateTimeFormat(undefined, {
          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }).format(date);
      } catch {
        return date.toLocaleString();
      }
    }

    function formatFileSize(bytes) {
      const value = Number(bytes);
      if (!Number.isFinite(value) || value <= 0) return '0 MB';
      return (value / 1000000).toFixed(1) + ' MB';
    }

    function TitleMark() {
      return h('svg', { viewBox: '0 0 38 38', 'aria-hidden': 'true', fill: 'none' },
        h('rect', { x: 8.75, y: 6.75, width: 23, height: 7, rx: 2.3, stroke: 'currentColor', strokeWidth: 1.7, opacity: 0.42 }),
        h('rect', { x: 5.75, y: 14.75, width: 26.5, height: 8, rx: 2.6, stroke: 'currentColor', strokeWidth: 1.8 }),
        h('path', { d: 'M9.25 26.25h15.5M9.25 30.75h10', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
        h('circle', { cx: 29.25, cy: 29, r: 2.1, fill: 'currentColor' }),
      );
    }

    function RepoGlyph({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 3.2, width: 14, height: 5.2, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.45 }),
        h('rect', { x: 3, y: 11.6, width: 14, height: 5.2, rx: 1.6, stroke: 'currentColor', strokeWidth: 1.45 }),
        h('path', { d: 'M6.1 5.8h.1M6.1 14.2h.1', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round' }),
        h('path', { d: 'M13.5 5.8h.1M13.5 14.2h.1', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round' }),
      );
    }

    function FolderGlyph({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 18 18', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M2.25 5.4A1.65 1.65 0 0 1 3.9 3.75h3.05l1.55 1.55h5.6a1.65 1.65 0 0 1 1.65 1.65v5.95a1.65 1.65 0 0 1-1.65 1.65H3.9a1.65 1.65 0 0 1-1.65-1.65V5.4Z', stroke: 'currentColor', strokeWidth: 1.35, strokeLinejoin: 'round' }),
        h('path', { d: 'M2.6 7.1h12.8', stroke: 'currentColor', strokeWidth: 1.1, opacity: 0.45 }),
      );
    }

    function PlusGlyph({ size = 13 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M7 2.1v9.8M2.1 7h9.8', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      );
    }

    function BackupGlyph({ size = 13 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M7 1.4v8.1M3.9 4.5 7 1.4l3.1 3.1', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M2.1 8.8v1.9c0 1 .8 1.8 1.8 1.8h6.2c1 0 1.8-.8 1.8-1.8V8.8', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      );
    }

    function EmptyArt() {
      return h('svg', { viewBox: '0 0 144 104', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M9 36.5A6.5 6.5 0 0 1 15.5 30h23l8.5 8.5h42A6.5 6.5 0 0 1 95.5 45v35A6.5 6.5 0 0 1 89 86.5H15.5A6.5 6.5 0 0 1 9 80V36.5Z', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('path', { d: 'M23 52h42M23 61.5h32M23 71h23', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', opacity: 0.48 }),
        h('path', { d: 'M99 55h11', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeDasharray: '1.5 4' }),
        h('path', { d: 'm109 51 4 4-4 4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('circle', { cx: 126, cy: 55, r: 12.5, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'm120.5 55.2 3.7 3.7 7.2-8', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M119 23.5h13M126.5 17v13', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', opacity: 0.35 }),
        h('circle', { cx: 111, cy: 85, r: 2.2, fill: 'currentColor', opacity: 0.4 }),
      );
    }

    function Button({ variant = 'secondary', size, loading = false, type = 'button', className, children, ...rest }) {
      const classes = ['lfb-btn', 'lfb-btn--' + variant];
      if (size === 'sm') classes.push('lfb-btn--sm');
      if (className) classes.push(className);
      return h('button', {
        ...rest,
        type,
        className: classes.join(' '),
        disabled: Boolean(rest.disabled || loading),
        'aria-busy': loading ? 'true' : undefined,
      }, loading ? h('span', { className: 'lfb-spinner', 'aria-hidden': 'true' }) : null, children);
    }

    function Modal({ labelledBy, locked, onRequestClose, children }) {
      const ref = useRef(null);
      useEffect(() => {
        const node = ref.current;
        if (!node) return undefined;
        if (!node.open) {
          if (typeof node.showModal === 'function') node.showModal();
          else node.setAttribute('open', '');
        }
        return () => {
          if (node.open && typeof node.close === 'function') {
            try { node.close(); } catch { /* the node is already detached */ }
          }
        };
      }, []);
      return h('dialog', {
        ref,
        className: 'lfb-dialog',
        'aria-labelledby': labelledBy,
        onCancel: (event) => {
          event.preventDefault();
          if (!locked) onRequestClose();
        },
        onClick: (event) => {
          if (event.target === event.currentTarget && !locked) onRequestClose();
        },
      }, h('div', { className: 'lfb-dialogBody', onClick: (event) => event.stopPropagation() }, children));
    }

    function AddRepoDialog({ tx, submitting, onCancel, onSubmit }) {
      const [url, setUrl] = useState('');
      const [error, setError] = useState(null);

      async function submit(event) {
        event.preventDefault();
        if (submitting) return;
        const value = url.trim();
        if (!value) {
          setError(tx('urlRequired'));
          return;
        }
        setError(null);
        try {
          await onSubmit(value);
        } catch (caught) {
          setError(errorMessage(caught) || tx('requestFailed'));
        }
      }

      return h(Modal, { labelledBy: 'lfb-add-repo-title', locked: submitting, onRequestClose: onCancel },
        h('form', { className: 'lfb-form', onSubmit: submit, noValidate: true },
          h('h2', { className: 'lfb-dialogTitle', id: 'lfb-add-repo-title' }, tx('addRepoTitle')),
          h('p', { className: 'lfb-dialogDesc' }, tx('addRepoDesc')),
          h('div', { className: 'lfb-field' },
            h('label', { className: 'lfb-label', htmlFor: 'lfb-repo-url' }, tx('repoUrlLabel')),
            h('input', {
              id: 'lfb-repo-url',
              className: 'lfb-input',
              type: 'text',
              value: url,
              placeholder: tx('repoUrlPlaceholder'),
              onChange: (event) => setUrl(event.target.value),
              autoFocus: true,
              autoCapitalize: 'none',
              autoCorrect: 'off',
              spellCheck: false,
              disabled: submitting,
              'aria-invalid': error ? 'true' : undefined,
              'aria-describedby': error ? 'lfb-dialog-error' : undefined,
            }),
          ),
          error ? h('p', { className: 'lfb-inlineError', id: 'lfb-dialog-error', role: 'alert' }, error) : null,
          h('div', { className: 'lfb-dialogActions' },
            h(Button, { variant: 'ghost', onClick: onCancel, disabled: submitting }, tx('cancel')),
            h(Button, { variant: 'primary', type: 'submit', loading: submitting }, submitting ? tx('adding') : tx('addRepoSubmit')),
          ),
        ),
      );
    }

    function CreateRepoDialog({ tx, submitting, onCancel, onSubmit, call }) {
      const [name, setName] = useState('');
      const [isPrivate, setIsPrivate] = useState(true);
      const [accounts, setAccounts] = useState(null);
      const [account, setAccount] = useState('');
      const [accountError, setAccountError] = useState(null);
      const [error, setError] = useState(null);

      useEffect(() => {
        let alive = true;
        (async () => {
          try {
            const result = await call('getGitHubAccounts');
            if (!alive) return;
            const list = result && Array.isArray(result.accounts)
              ? result.accounts.filter((item) => typeof item === 'string')
              : [];
            setAccounts(list);
            if (list.length === 1) setAccount(list[0]);
          } catch (caught) {
            if (!alive) return;
            setAccounts([]);
            setAccountError(errorMessage(caught) || tx('requestFailed'));
          }
        })();
        return () => { alive = false; };
      }, [call, tx]);

      async function submit(event) {
        event.preventDefault();
        if (submitting) return;
        const value = name.trim();
        if (!value) {
          setError(tx('repoNameRequired'));
          return;
        }
        if (accounts && accounts.length > 1 && !account) {
          setError(tx('repoOwnerRequired'));
          return;
        }
        setError(null);
        try {
          await onSubmit({ name: value, private: isPrivate, account });
        } catch (caught) {
          setError(errorMessage(caught) || tx('requestFailed'));
        }
      }

      const loadingAccounts = accounts === null;
      const chooseAccount = accounts && accounts.length > 1;
      return h(Modal, { labelledBy: 'lfb-create-repo-title', locked: submitting, onRequestClose: onCancel },
        h('form', { className: 'lfb-form', onSubmit: submit, noValidate: true },
          h('h2', { className: 'lfb-dialogTitle', id: 'lfb-create-repo-title' }, tx('createRepoTitle')),
          h('p', { className: 'lfb-dialogDesc' }, tx('createRepoDesc')),
          h('div', { className: 'lfb-field' },
            h('label', { className: 'lfb-label', htmlFor: 'lfb-new-repo-name' }, tx('repoNameLabel')),
            h('input', {
              id: 'lfb-new-repo-name',
              className: 'lfb-input',
              type: 'text',
              value: name,
              placeholder: tx('repoNamePlaceholder'),
              onChange: (event) => setName(event.target.value),
              autoFocus: true,
              autoCapitalize: 'none',
              autoCorrect: 'off',
              spellCheck: false,
              disabled: submitting,
              'aria-invalid': error ? 'true' : undefined,
              'aria-describedby': error ? 'lfb-create-repo-error' : 'lfb-new-repo-hint',
            }),
            h('p', { className: 'lfb-fieldHint', id: 'lfb-new-repo-hint' }, tx('repoNameHint')),
          ),
          h('div', { className: 'lfb-field' },
            chooseAccount
              ? h(React.Fragment, null,
                h('label', { className: 'lfb-label', htmlFor: 'lfb-repo-account' }, tx('repoOwnerLabel')),
                h('select', {
                  id: 'lfb-repo-account',
                  className: 'lfb-input lfb-select',
                  value: account,
                  onChange: (event) => setAccount(event.target.value),
                  disabled: submitting,
                },
                  h('option', { value: '' }, tx('repoOwnerPlaceholder')),
                  accounts.map((item) => h('option', { key: item, value: item }, '@' + item)),
                ),
              )
              : h('div', null,
                  h('span', { className: 'lfb-label' }, tx('repoOwnerLabel')),
                  loadingAccounts
                    ? h('p', { className: 'lfb-fieldHint', role: 'status' }, tx('repoOwnerLoading'))
                    : accounts.length === 1
                      ? h('p', { className: 'lfb-fieldHint' }, tx('repoOwnerSole', { account: accounts[0] }))
                      : h('p', { className: 'lfb-fieldHint' }, tx('repoOwnerNone')),
                ),
            accountError
              ? h('p', { className: 'lfb-fieldHint lfb-fieldHint--error', role: 'alert' }, tx('repoOwnerLoadFailed', { message: accountError }))
              : null,
          ),
          h('label', { className: 'lfb-check', htmlFor: 'lfb-new-repo-public' },
            h('input', {
              id: 'lfb-new-repo-public',
              className: 'lfb-checkInput',
              type: 'checkbox',
              checked: !isPrivate,
              onChange: (event) => setIsPrivate(!event.target.checked),
              disabled: submitting,
            }),
            h('span', { className: 'lfb-checkText' },
              h('span', { className: 'lfb-checkTitle' }, tx('repoPublicLabel')),
              h('span', { className: 'lfb-checkHint' }, tx('repoPublicHint')),
            ),
          ),
          error ? h('p', { className: 'lfb-inlineError', id: 'lfb-create-repo-error', role: 'alert' }, error) : null,
          h('div', { className: 'lfb-dialogActions' },
            h(Button, { variant: 'ghost', onClick: onCancel, disabled: submitting }, tx('cancel')),
            h(Button, {
              variant: 'primary',
              type: 'submit',
              loading: submitting,
              disabled: loadingAccounts || (accounts && accounts.length > 1 && !account),
            }, submitting ? tx('creatingRepo') : tx('createRepoSubmit')),
          ),
        ),
      );
    }

    function AddFolderDialog({ tx, submitting, onCancel, onSubmit, pickDirectory }) {
      const [folderPath, setFolderPath] = useState('');
      const [toRoot, setToRoot] = useState(false);
      const [picking, setPicking] = useState(false);
      const [error, setError] = useState(null);

      async function choose() {
        if (picking || submitting) return;
        setPicking(true);
        setError(null);
        try {
          const picked = await pickDirectory();
          if (typeof picked === 'string' && picked !== '') setFolderPath(picked);
        } catch (caught) {
          setError(tx('pickFailed', { message: errorMessage(caught) || tx('unknownError') }));
        } finally {
          setPicking(false);
        }
      }

      async function submit(event) {
        event.preventDefault();
        if (submitting || picking) return;
        const value = folderPath.trim();
        if (!value) {
          setError(tx('folderPathRequired'));
          return;
        }
        setError(null);
        try {
          await onSubmit(value, toRoot);
        } catch (caught) {
          setError(errorMessage(caught) || tx('requestFailed'));
        }
      }

      return h(Modal, { labelledBy: 'lfb-add-folder-title', locked: submitting || picking, onRequestClose: onCancel },
        h('form', { className: 'lfb-form', onSubmit: submit, noValidate: true },
          h('h2', { className: 'lfb-dialogTitle', id: 'lfb-add-folder-title' }, tx('addFolderTitle')),
          h('p', { className: 'lfb-dialogDesc' }, tx('addFolderDesc')),
          h('div', { className: 'lfb-field' },
            h('label', { className: 'lfb-label', htmlFor: 'lfb-folder-path' }, tx('folderPathLabel')),
            h('div', { className: 'lfb-pathPick' },
              h('input', {
                id: 'lfb-folder-path',
                className: 'lfb-input',
                type: 'text',
                value: folderPath,
                placeholder: tx('folderPathPlaceholder'),
                onChange: (event) => setFolderPath(event.target.value),
                autoFocus: true,
                autoCapitalize: 'none',
                autoCorrect: 'off',
                spellCheck: false,
                disabled: submitting || picking,
                'aria-invalid': error ? 'true' : undefined,
                'aria-describedby': error ? 'lfb-dialog-error' : undefined,
              }),
              h(Button, { variant: 'secondary', loading: picking, onClick: () => { void choose(); }, disabled: submitting, 'aria-label': picking ? tx('choosing') : tx('chooseFolder') }, picking ? tx('choosing') : tx('chooseFolder')),
            ),
          ),
          h('label', { className: 'lfb-check', htmlFor: 'lfb-folder-root' },
            h('input', {
              id: 'lfb-folder-root',
              className: 'lfb-checkInput',
              type: 'checkbox',
              checked: toRoot,
              onChange: (event) => setToRoot(event.target.checked),
              disabled: submitting || picking,
            }),
            h('span', { className: 'lfb-checkText' },
              h('span', { className: 'lfb-checkTitle' }, tx('syncToRoot')),
              h('span', { className: 'lfb-checkHint' }, tx('syncToRootHint')),
            ),
          ),
          error ? h('p', { className: 'lfb-inlineError', id: 'lfb-dialog-error', role: 'alert' }, error) : null,
          h('div', { className: 'lfb-dialogActions' },
            h(Button, { variant: 'ghost', onClick: onCancel, disabled: submitting || picking }, tx('cancel')),
            h(Button, { variant: 'primary', type: 'submit', loading: submitting, disabled: picking }, submitting ? tx('addingFolder') : tx('addFolderSubmit')),
          ),
        ),
      );
    }

    function ConfirmDialog({ tx, title, body, confirmLabel, busyLabel, variant, submitting, onCancel, onConfirm }) {
      const [error, setError] = useState(null);

      async function confirm() {
        if (submitting) return;
        setError(null);
        try {
          await onConfirm();
        } catch (caught) {
          setError(errorMessage(caught) || tx('requestFailed'));
        }
      }

      return h(Modal, { labelledBy: 'lfb-confirm-title', locked: submitting, onRequestClose: onCancel },
        h('h2', { className: 'lfb-dialogTitle', id: 'lfb-confirm-title' }, title),
        h('p', { className: 'lfb-dialogText' }, body),
        error ? h('p', { className: 'lfb-inlineError', role: 'alert' }, error) : null,
        h('div', { className: 'lfb-dialogActions' },
          h('button', { type: 'button', className: 'lfb-btn lfb-btn--ghost', disabled: submitting, onClick: onCancel, autoFocus: true }, tx('cancel')),
          h(Button, { variant: variant || 'dangerSolid', loading: submitting, onClick: () => { void confirm(); } }, submitting ? busyLabel : confirmLabel),
        ),
      );
    }

    function Notice({ notice, tx, onDismiss }) {
      return h('div', {
        className: 'lfb-notice lfb-notice--' + notice.kind,
        role: notice.kind === 'error' ? 'alert' : 'status',
      },
        h('span', { className: 'lfb-noticeMark', 'aria-hidden': 'true' }),
        h('div', { className: 'lfb-noticeBody' },
          h('p', { className: 'lfb-noticeTitle' }, notice.title),
          notice.details && notice.details.length
            ? h('ul', { className: 'lfb-noticeList' }, notice.details.map((detail, index) => h('li', { key: index }, detail)))
            : null,
        ),
        h('button', { type: 'button', className: 'lfb-dialogClose', onClick: onDismiss, 'aria-label': tx('dismissNotice') }, '×'),
      );
    }

    function CompletionToast({ toast, tx, onDismiss }) {
      const isError = toast.kind === 'error';
      const isWarning = toast.kind === 'warning';
      const kind = isError || isWarning ? toast.kind : 'success';
      return h('div', {
        className: 'lfb-toast lfb-toast--' + kind,
        role: isError ? 'alert' : 'status',
        'aria-live': isError ? 'assertive' : 'polite',
        'aria-atomic': 'true',
      },
        h('span', { className: 'lfb-toastIcon', 'aria-hidden': 'true' },
          h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none' },
            isError
              ? h('path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' })
              : isWarning
                ? h('path', { d: 'M8 3.4v5.4M8 11.7v.4', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' })
                : h('path', { d: 'M3.2 8.4l3 3 6.6-6.8', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }),
          ),
        ),
        h('div', { className: 'lfb-toastBody' },
          h('p', { className: 'lfb-toastTitle' }, toast.title),
          toast.message ? h('p', { className: 'lfb-toastMessage' }, toast.message) : null,
          toast.details && toast.details.length
            ? h('ul', { className: 'lfb-toastList' }, toast.details.map((detail, index) => h('li', { key: index }, detail)))
            : null,
        ),
        h('button', { type: 'button', className: 'lfb-toastClose', onClick: onDismiss, 'aria-label': tx('dismissNotice') }, '×'),
      );
    }

    function BackupPage({ call, tx, pickDirectory }) {
      const [state, setState] = useState(null);
      const [loading, setLoading] = useState(true);
      const [loadError, setLoadError] = useState(null);
      const [notice, setNotice] = useState(null);
      const [busy, setBusy] = useState(null);
      const [progress, setProgress] = useState(null);
      const [folderProgress, setFolderProgress] = useState({});
      const [stopping, setStopping] = useState(false);
      const [dialog, setDialog] = useState(null);
      const [toast, setToast] = useState(null);
      const busyRef = useRef(false);
      const finishingRef = useRef(null);
      const toastIdRef = useRef(0);

      const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
          const next = await call('listState');
          setState(next);
        } catch (caught) {
          setLoadError(errorMessage(caught) || tx('requestFailed'));
        } finally {
          setLoading(false);
        }
      }, [call, tx]);

      useEffect(() => {
        let alive = true;
        (async () => {
          try {
            const [next, snapshot] = await Promise.all([call('listState'), call('getBackupJob')]);
            if (!alive) return;
            setState(next);
            if (snapshot && snapshot.active === true) {
              busyRef.current = true;
              setBusy('backup');
              applyJobProgress(snapshot);
            } else if (snapshot && snapshot.hasJob === true && snapshot.acknowledged === false) {
              await finishJob(snapshot, next);
            }
          } catch (caught) {
            if (alive) setLoadError(errorMessage(caught) || tx('requestFailed'));
          } finally {
            if (alive) setLoading(false);
          }
        })();
        return () => { alive = false; };
      }, [call, tx]);

      useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => {
          setToast((current) => (current && current.id === toast.id ? null : current));
        }, toast.kind === 'error' ? 12000 : toast.kind === 'warning' ? 16000 : 7000);
        return () => clearTimeout(timer);
      }, [toast]);

      function presentToast(next) {
        toastIdRef.current += 1;
        setToast({ ...next, id: toastIdRef.current });
      }

      function announceCompletion(nextNotice) {
        setNotice(nextNotice);
        if (nextNotice.kind === 'success') {
          presentToast({ kind: 'success', title: tx('backupCompleteTitle'), message: nextNotice.title });
        } else if (nextNotice.kind === 'warning') {
          presentToast({ kind: 'warning', title: nextNotice.title, message: nextNotice.message, details: nextNotice.details });
        } else if (nextNotice.kind === 'error') {
          presentToast({ kind: 'error', title: nextNotice.title, details: nextNotice.details });
        }
      }

      function applyJobProgress(snapshot) {
        if (!snapshot || snapshot.active !== true) return;
        const current = snapshot.current || null;
        setStopping(Boolean(snapshot.cancelling || (current && current.cancelling)));
        if (!current) {
          setProgress((previous) => previous || {
            repoName: '',
            name: '',
            current: Math.max(1, (Number(snapshot.currentIndex) || 0) + 1),
            total: Math.max(1, Number(snapshot.targetCount) || 1),
            phase: 'preparing',
            percent: 0,
            cancelling: Boolean(snapshot.cancelling),
            folderIndex: -1,
            folderTotal: 0,
            folderName: null,
            folderTarget: null,
          });
          return;
        }
        setProgress({
          repoId: current.repoId,
          repoName: current.repoName,
          name: current.repoName,
          current: Math.min(
            Math.max(1, (Number(snapshot.currentIndex) || 0) + 1),
            Math.max(1, Number(snapshot.targetCount) || 1),
          ),
          total: Math.max(1, Number(snapshot.targetCount) || 1),
          phase: current.phase,
          percent: current.percent,
          cancelling: Boolean(current.cancelling || snapshot.cancelling),
          folderIndex: current.folderIndex,
          folderTotal: current.folderTotal,
          folderName: current.folderName,
          folderTarget: current.folderTarget,
          batchIndex: Number(current.batchIndex) || 0,
          batchTotal: Number(current.batchTotal) || 0,
        });
        const nextFolders = {};
        const folders = Array.isArray(current.folders) ? current.folders : [];
        for (const folder of folders) {
          nextFolders[folder.id] = { percent: folder.percent, state: folder.state };
        }
        setFolderProgress(nextFolders);
      }

      async function finishJob(snapshot, preloadedState) {
        if (!snapshot || !snapshot.jobId || finishingRef.current === snapshot.jobId) return;
        finishingRef.current = snapshot.jobId;
        const outcomes = Array.isArray(snapshot.outcomes) ? snapshot.outcomes : [];
        const succeededOutcomes = outcomes.filter((item) => item.status === 'pushed' || item.status === 'up-to-date');
        const succeeded = succeededOutcomes.length;
        const pushed = outcomes.filter((item) => item.status === 'pushed').length;
        const failures = outcomes.filter((item) => item.status === 'failed');
        const stopped = Boolean(snapshot.cancelled) || snapshot.status === 'cancelled'
          || outcomes.some((item) => item.status === 'cancelled');

        try {
          if (!snapshot.acknowledged) {
            let nextState = preloadedState || null;
            if (!nextState) {
              try {
                nextState = await call('listState');
              } catch {
                // The completion notice below still reflects the background job.
              }
            }
            if (nextState) setState(nextState);

            const skippedFiles = [];
            for (const outcome of outcomes) {
              if (!Array.isArray(outcome.skipped)) continue;
              for (const file of outcome.skipped) {
                skippedFiles.push({ repoName: outcome.name, path: String(file.path == null ? '' : file.path), size: file.size });
              }
            }
            const skippedDetails = skippedFiles.slice(0, 5).map((file) => tx('backupSkippedFile', {
              path: file.repoName + '/' + file.path,
              size: formatFileSize(file.size),
            }));
            if (skippedFiles.length > 5) skippedDetails.push(tx('backupSkippedMore', { count: skippedFiles.length - 5 }));

            if (stopped) {
              const details = [];
              if (succeeded > 0) details.push(tx('backupStoppedSaved', { count: succeeded }));
              for (const failure of failures) {
                details.push(failure.name + ': ' + (failure.error || tx('unknownError')));
              }
              setNotice({ kind: failures.length ? 'error' : 'info', title: tx('backupStopped'), details });
            } else if (failures.length || snapshot.status === 'failed') {
              const details = failures.map((failure) => failure.name + ': ' + (failure.error || tx('unknownError')));
              if (snapshot.error) details.push(snapshot.error);
              if (skippedFiles.length) details.push(tx('backupSkippedTitle', { count: skippedFiles.length }), tx('backupSkippedNote'), ...skippedDetails);
              const failedCount = failures.length || 1;
              announceCompletion({
                kind: 'error',
                title: succeeded > 0
                  ? tx('backupPartial', { success: succeeded, failed: failedCount })
                  : tx('backupFailedTitle', { failed: failedCount }),
                details,
              });
            } else if (snapshot.status === 'nothing') {
              setNotice({ kind: 'info', title: tx('nothingToBackup') });
            } else if (snapshot.mode === 'all') {
              if (skippedFiles.length) {
                announceCompletion({
                  kind: 'warning',
                  title: tx('backupSkippedTitle', { count: skippedFiles.length }),
                  message: tx('backupSkippedNote'),
                  details: skippedDetails,
                });
              } else {
                announceCompletion({
                  kind: 'success',
                  title: pushed === 0 ? tx('backupAllCurrent') : tx('backupAllDone', { count: succeeded }),
                });
              }
            } else if (outcomes.length === 1) {
              const outcome = outcomes[0];
              if (skippedFiles.length) {
                announceCompletion({
                  kind: 'warning',
                  title: tx('backupSkippedTitle', { count: skippedFiles.length }),
                  message: tx('backupSkippedNote'),
                  details: skippedDetails,
                });
              } else {
                announceCompletion({
                  kind: 'success',
                  title: outcome.status === 'pushed'
                    ? tx('backupOnePushed', { name: outcome.name })
                    : tx('backupOneCurrent', { name: outcome.name }),
                });
              }
            }

            try {
              await call('acknowledgeBackupJob', { jobId: snapshot.jobId });
            } catch {
              // If acknowledgement fails, the result is shown again on the next visit.
            }
          }
        } finally {
          busyRef.current = false;
          setBusy(null);
          setStopping(false);
          setProgress(null);
          setFolderProgress({});
        }
      }

      function openDialog(next) {
        if (!busyRef.current) setDialog(next);
      }

      function closeDialog() {
        if (!busyRef.current) setDialog(null);
      }

      async function handleAddRepo(url) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy('addingRepo');
        setNotice(null);
        setToast(null);
        try {
          const next = await call('addRepo', { url });
          setState(next);
          const added = next && Array.isArray(next.repos) && next.repos.length
            ? next.repos[next.repos.length - 1]
            : null;
          setNotice({ kind: 'success', title: tx('repoAdded', { name: added ? added.name : url }) });
          setDialog(null);
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }

      async function handleCreateRepo({ name, private: isPrivate, account }) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy('creatingRepo');
        setNotice(null);
        setToast(null);
        try {
          const result = await call('createRepo', { name, private: isPrivate, account });
          setState(result.state);
          setNotice({ kind: 'success', title: tx('repoCreated', { name: result.repo ? result.repo.name : name }) });
          setDialog(null);
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }

      async function handleAddFolder(repoId, path, rootMode) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy('addingFolder');
        setNotice(null);
        setToast(null);
        try {
          const next = await call('addFolder', { repoId, path, root: rootMode === true });
          setState(next);
          const repo = next && Array.isArray(next.repos) ? next.repos.find((item) => item.id === repoId) : null;
          const added = repo && Array.isArray(repo.folders) && repo.folders.length
            ? repo.folders[repo.folders.length - 1]
            : null;
          setNotice({ kind: 'success', title: tx('folderAdded', { name: added ? added.name : path }) });
          setDialog(null);
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }

      async function handleRemoveRepo(repoId, name) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy('removingRepo');
        setNotice(null);
        setToast(null);
        try {
          const next = await call('removeRepo', { repoId });
          setState(next);
          setNotice({ kind: 'success', title: tx('repoRemoved', { name }) });
          setDialog(null);
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }

      async function handleRemoveFolder(repoId, folderId, name) {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy('removingFolder');
        setNotice(null);
        setToast(null);
        try {
          const next = await call('removeFolder', { repoId, folderId });
          setState(next);
          setNotice({ kind: 'success', title: tx('folderRemoved', { name }) });
          setDialog(null);
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }

      async function stopBackup() {
        if (!busyRef.current) return;
        setStopping(true);
        try {
          await call('cancelBackup');
        } catch (caught) {
          setStopping(false);
          setNotice({
            kind: 'error',
            title: tx('stopFailedTitle'),
            details: [errorMessage(caught) || tx('unknownError')],
          });
        }
      }

      async function backupRepos(targets, all) {
        if (busyRef.current) return;
        if (!targets.length) {
          setNotice({ kind: 'info', title: tx('nothingToBackup') });
          return;
        }
        busyRef.current = true;
        setBusy('startingBackup');
        setNotice(null);
        setToast(null);
        setStopping(false);
        const first = targets[0];
        const firstFolders = Array.isArray(first.folders) ? first.folders : [];
        const initialFolders = {};
        for (const folder of firstFolders) initialFolders[folder.id] = { percent: 0, state: 'pending' };
        setFolderProgress(initialFolders);
        setProgress({
          repoId: first.id,
          repoName: first.name,
          name: first.name,
          current: 1,
          total: targets.length,
          phase: 'preparing',
          percent: 0,
          cancelling: false,
          folderIndex: -1,
          folderTotal: firstFolders.length,
          folderName: null,
          folderTarget: null,
        });
        try {
          const snapshot = await call('startBackup', all ? {} : { repoId: first.id });
          if (!snapshot || snapshot.active !== true) throw new Error(tx('invalidResponse'));
          busyRef.current = true;
          applyJobProgress(snapshot);
          setBusy('backup');
        } catch (caught) {
          busyRef.current = false;
          setBusy(null);
          setStopping(false);
          setProgress(null);
          setFolderProgress({});
          announceCompletion({
            kind: 'error',
            title: tx('backupFailedTitle', { failed: 1 }),
            details: [errorMessage(caught) || tx('unknownError')],
          });
        }
      }

      useEffect(() => {
        if (busy !== 'backup') return undefined;
        let disposed = false;
        let inFlight = false;
        let timer = null;

        async function pollOnce() {
          if (disposed || inFlight) return;
          inFlight = true;
          try {
            const snapshot = await call('getBackupJob');
            if (disposed) return;
            if (snapshot && snapshot.active === true) {
              applyJobProgress(snapshot);
              return;
            }
            if (snapshot && snapshot.hasJob === true) {
              await finishJob(snapshot);
              return;
            }
            busyRef.current = false;
            setBusy(null);
            setStopping(false);
            setProgress(null);
            setFolderProgress({});
            setNotice({
              kind: 'error',
              title: tx('backupFailedTitle', { failed: 1 }),
              details: [tx('backupJobLost')],
            });
          } catch {
            // Polling is best-effort. A transient connection error must not stop the Host job.
          } finally {
            inFlight = false;
          }
        }

        void pollOnce();
        timer = setInterval(() => { void pollOnce(); }, 250);
        return () => {
          disposed = true;
          if (timer) clearInterval(timer);
        };
      }, [busy, call, tx]);

      const repos = state && Array.isArray(state.repos) ? state.repos : [];
      const folderCount = repos.reduce((total, repo) => total + (Array.isArray(repo.folders) ? repo.folders.length : 0), 0);
      const locked = Boolean(busy) || loading || !state;
      const allTargets = repos.filter((repo) => Array.isArray(repo.folders) && repo.folders.length > 0);
      const dialogRepo = dialog && dialog.repoId ? repos.find((repo) => repo.id === dialog.repoId) : null;

      function progressLabel(entry) {
        if (entry.cancelling) return tx('backupCancelling');
        if (entry.phase === 'copying') {
          return tx('backupProgress', {
            current: Math.max(1, (Number(entry.folderIndex) || 0) + 1),
            total: entry.folderTotal || 1,
            name: entry.folderName || entry.repoName || '',
          });
        }
        if (entry.phase === 'committing') {
          if (entry.batchTotal > 1 && entry.batchIndex > 0) {
            return tx('backupCommittingBatch', { current: entry.batchIndex, total: entry.batchTotal });
          }
          return tx('backupCommitting');
        }
        if (entry.phase === 'pushing') {
          if (entry.batchTotal > 1 && entry.batchIndex > 0) {
            return tx('backupPushingBatch', { current: entry.batchIndex, total: entry.batchTotal });
          }
          return tx('backupPushing');
        }
        if (entry.phase === 'finalizing') return tx('backupFinalizing');
        if (entry.phase === 'verifying') return tx('backupVerifying');
        return tx('backupPreparing', { name: entry.repoName || '' });
      }

      const toolbar = h('div', { className: 'lfb-toolbar' },
        h('div', { className: 'lfb-facts', 'aria-live': 'polite' },
          state ? h('span', null, tx('repoCount', { count: repos.length })) : null,
          state ? h('span', { className: 'lfb-factSep', 'aria-hidden': 'true' }) : null,
          state ? h('span', null, tx('folderCount', { count: folderCount })) : null,
        ),
        h('div', { className: 'lfb-toolbarActions' },
          h(Button, {
            variant: 'secondary',
            onClick: () => openDialog({ kind: 'addRepo' }),
            disabled: locked,
          }, h(PlusGlyph, { size: 12 }), tx('addRepo')),
          h(Button, {
            variant: 'secondary',
            onClick: () => openDialog({ kind: 'createRepo' }),
            disabled: locked,
          }, h(PlusGlyph, { size: 12 }), tx('createRepo')),
          h(Button, {
            variant: 'primary',
            loading: busy === 'backup',
            onClick: () => { void backupRepos(allTargets, true); },
            disabled: loading || !state || (busy && busy !== 'backup'),
          }, busy === 'backup' ? null : h(BackupGlyph, { size: 13 }), tx('backupAll')),
        ),
      );

      let content;
      if (loading) {
        content = h('div', { className: 'lfb-loadingState', role: 'status' },
          h('span', { className: 'lfb-spinner', 'aria-hidden': 'true' }),
          h('span', null, tx('loading')),
        );
      } else if (loadError) {
        content = h('div', { className: 'lfb-errorState', role: 'alert' },
          h('p', { className: 'lfb-errorTitle' }, tx('loadErrorTitle')),
          h('p', { className: 'lfb-errorBody' }, tx('loadErrorBody')),
          h('p', { className: 'lfb-errorDetail' }, loadError),
          h('div', { className: 'lfb-errorActions' },
            h(Button, { variant: 'secondary', onClick: () => { void load(); } }, tx('retry')),
          ),
        );
      } else if (repos.length === 0) {
        content = h('section', { className: 'lfb-empty', 'aria-labelledby': 'lfb-empty-title' },
          h('div', { className: 'lfb-emptyArt' }, h(EmptyArt)),
          h('div', { className: 'lfb-emptyCopy' },
            h('h2', { className: 'lfb-emptyTitle', id: 'lfb-empty-title' }, tx('emptyTitle')),
            h('p', { className: 'lfb-emptyBody' }, tx('emptyBody')),
            h('p', { className: 'lfb-emptyNote' }, tx('emptyNote')),
            h('div', { className: 'lfb-emptyActions' },
              h(Button, {
                variant: 'primary',
                onClick: () => openDialog({ kind: 'addRepo' }),
                disabled: locked,
              }, h(PlusGlyph, { size: 13 }), tx('addRepo')),
              h(Button, {
                variant: 'secondary',
                onClick: () => openDialog({ kind: 'createRepo' }),
                disabled: locked,
              }, h(PlusGlyph, { size: 13 }), tx('createRepo')),
            ),
          ),
        );
      } else {
        content = h('div', { className: 'lfb-list' }, repos.map((repo) => {
          const last = repo.lastBackup;
          const folders = Array.isArray(repo.folders) ? repo.folders : [];
          return h('article', { className: 'lfb-repo', key: repo.id, 'aria-label': repo.name },
            h('div', { className: 'lfb-repoMark', 'aria-hidden': 'true' }, h(RepoGlyph, { size: 18 })),
            h('div', { className: 'lfb-repoBody' },
              h('div', { className: 'lfb-repoHead' },
                h('div', { className: 'lfb-repoIdentity' },
                  h('div', { className: 'lfb-repoTitleRow' },
                    h('h2', { className: 'lfb-repoName' }, repo.name),
                    h('span', { className: 'lfb-chip', title: tx('branchLabel', { branch: repo.branch || 'main' }) }, repo.branch || 'main'),
                  ),
                  h('div', { className: 'lfb-url', title: repo.url }, repo.url),
                ),
                h('div', { className: 'lfb-repoActions', role: 'group', 'aria-label': tx('repoActionsAria') },
                  h(Button, {
                    variant: 'secondary',
                    size: 'sm',
                    loading: busy === 'backup' && progress && progress.current && progress.total === 1 && targetsIsRepo(progress, repo, allTargets),
                    onClick: () => { void backupRepos([repo], false); },
                    disabled: Boolean(busy) || folders.length === 0,
                  }, busy === 'backup' ? null : h(BackupGlyph, { size: 12 }), tx('backupRepo')),
                  h(Button, {
                    variant: 'ghost',
                    size: 'sm',
                    onClick: () => openDialog({ kind: 'removeRepo', repoId: repo.id, name: repo.name }),
                    disabled: Boolean(busy),
                  }, tx('removeRepo')),
                ),
              ),
              folders.length
                ? h('ul', { className: 'lfb-folders', 'aria-label': tx('folderListAria') }, folders.map((folder) => {
                    const current = folderProgress[folder.id];
                    const percent = current ? Math.max(0, Math.min(100, Math.floor(Number(current.percent) || 0))) : 0;
                    return h('li', { className: 'lfb-folder', key: folder.id },
                    h('span', { className: 'lfb-folderIcon', 'aria-hidden': 'true' }, h(FolderGlyph, { size: 15 })),
                    h('div', { className: 'lfb-folderMain' },
                      h('div', { className: 'lfb-folderName' },
                        h('span', { className: 'lfb-folderNameText' }, folder.name),
                        h('span', { className: 'lfb-target' + (folder.root === true ? ' is-root' : '') },
                          folder.root === true ? tx('folderTargetRoot') : tx('folderTarget', { target: folder.target })),
                      ),
                      h('div', { className: 'lfb-path', title: folder.path, dir: 'ltr' }, folder.path),
                      current ? h('div', {
                        className: 'lfb-folderProgress' + (current.state === 'done' ? ' is-done' : ''),
                        role: 'progressbar',
                        'aria-label': tx('folderProgressAria', { name: folder.name }),
                        'aria-valuemin': 0,
                        'aria-valuemax': 100,
                        'aria-valuenow': percent,
                      },
                        h('div', { className: 'lfb-folderProgressTrack' },
                          h('span', { className: 'lfb-folderProgressBar', style: { width: percent + '%' } }),
                        ),
                        h('span', { className: 'lfb-folderProgressText' }, percent + '%'),
                      ) : null,
                    ),
                    h(Button, {
                      variant: 'ghost',
                      size: 'sm',
                      onClick: () => openDialog({ kind: 'removeFolder', repoId: repo.id, folderId: folder.id, name: folder.name }),
                      disabled: Boolean(busy),
                      'aria-label': tx('removeFolderAria', { name: folder.name }),
                    }, tx('remove')),
                  );
                  }))
                : h('div', { className: 'lfb-noFolders' },
                    h('span', null, tx('noFolders')),
                  ),
              h('div', { className: 'lfb-addFolderRow' },
                h(Button, {
                  variant: 'secondary',
                  size: 'sm',
                  onClick: () => openDialog({ kind: 'addFolder', repoId: repo.id, name: repo.name }),
                  disabled: Boolean(busy),
                  'aria-label': tx('addFolder') + ' — ' + repo.name,
                }, h(PlusGlyph, { size: 11 }), tx('addFolder')),
              ),
              h('div', { className: 'lfb-repoFoot' },
                h('span', { className: 'lfb-statusDot' + (last ? ' is-done' : ''), 'aria-hidden': 'true' }),
                h('span', null, last ? tx('lastBackupLabel', { time: formatTime(last.at) }) : tx('neverBackedUp')),
                last && last.sha ? h('code', { className: 'lfb-commit', title: tx('commitSha', { sha: last.sha }) }, last.sha.slice(0, 8)) : null,
              ),
            ),
          );
        }));
      }

      function targetsIsRepo(progressState, repo, targets) {
        if (!progressState || progressState.total !== 1) return false;
        return Boolean(targets.find((item) => item.id === repo.id && item.name === progressState.name));
      }

      const dialogs = [];
      if (dialog && dialog.kind === 'createRepo') {
        dialogs.push(h(CreateRepoDialog, {
          key: 'create-repo',
          tx,
          call,
          submitting: busy === 'creatingRepo',
          onCancel: closeDialog,
          onSubmit: handleCreateRepo,
        }));
      } else if (dialog && dialog.kind === 'addRepo') {
        dialogs.push(h(AddRepoDialog, {
          key: 'add-repo',
          tx,
          submitting: busy === 'addingRepo',
          onCancel: closeDialog,
          onSubmit: handleAddRepo,
        }));
      } else if (dialog && dialog.kind === 'addFolder' && dialogRepo) {
        dialogs.push(h(AddFolderDialog, {
          key: 'add-folder',
          tx,
          submitting: busy === 'addingFolder',
          onCancel: closeDialog,
          pickDirectory,
          onSubmit: (path, root) => handleAddFolder(dialog.repoId, path, root),
        }));
      } else if (dialog && dialog.kind === 'removeRepo') {
        dialogs.push(h(ConfirmDialog, {
          key: 'remove-repo',
          tx,
          title: tx('removeRepoTitle'),
          body: tx('removeRepoBody', { name: dialog.name }),
          confirmLabel: tx('removeRepoConfirm'),
          busyLabel: tx('removing'),
          variant: 'dangerSolid',
          submitting: busy === 'removingRepo',
          onCancel: closeDialog,
          onConfirm: () => handleRemoveRepo(dialog.repoId, dialog.name),
        }));
      } else if (dialog && dialog.kind === 'removeFolder') {
        dialogs.push(h(ConfirmDialog, {
          key: 'remove-folder',
          tx,
          title: tx('removeFolderTitle'),
          body: tx('removeFolderBody', { name: dialog.name }),
          confirmLabel: tx('removeFolderConfirm'),
          busyLabel: tx('removingFolder'),
          variant: 'dangerSolid',
          submitting: busy === 'removingFolder',
          onCancel: closeDialog,
          onConfirm: () => handleRemoveFolder(dialog.repoId, dialog.folderId, dialog.name),
        }));
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'lfb-page' },
          h('div', { className: 'lfb-shell' },
            h('header', { className: 'lfb-head' },
              h('div', { className: 'lfb-titleMark' }, h(TitleMark)),
              h('div', { className: 'lfb-headCopy' },
                h('h1', { className: 'lfb-title' }, tx('panel')),
                h('p', { className: 'lfb-desc' }, tx('panelDesc')),
              ),
            ),
            toolbar,
            notice ? h(Notice, { notice, tx, onDismiss: () => setNotice(null) }) : null,
            progress ? h('div', { className: 'lfb-progress' },
              h('div', { className: 'lfb-progressHead' },
                h(BackupGlyph, { size: 14 }),
                h('span', { className: 'lfb-progressText', role: 'status', 'aria-live': 'polite' }, progressLabel(progress)),
                h('div', { className: 'lfb-progressActions' },
                  h(Button, {
                    variant: 'danger',
                    size: 'sm',
                    loading: stopping,
                    disabled: stopping || busy === 'startingBackup',
                    onClick: () => { void stopBackup(); },
                  }, stopping ? tx('stoppingBackup') : tx('stopBackup')),
                ),
              ),
              h('div', {
                className: 'lfb-progressTrack',
                role: 'progressbar',
                'aria-label': tx('backupProgressAria'),
              },
                h('span', { className: 'lfb-progressBar' }),
              ),
            ) : null,
            content,
            h('p', { className: 'lfb-footnote' }, tx('workflowNote')),
            dialogs,
          ),
        ),
        toast ? h(CompletionToast, {
          toast,
          tx,
          onDismiss: () => setToast(null),
        }) : null,
      );
    }

    function SidebarIcon({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M4.5 7.2A2.2 2.2 0 0 1 6.7 5h3.9l2.1 2.1h4.6a2.2 2.2 0 0 1 2.2 2.2v7.5a2.2 2.2 0 0 1-2.2 2.2H6.7a2.2 2.2 0 0 1-2.2-2.2V7.2Z', stroke: 'currentColor', strokeWidth: 1.55, strokeLinejoin: 'round' }),
        h('path', { d: 'M12 10.3v5.1m0-5.1-2.2 2.2M12 10.3l2.2 2.2', stroke: 'currentColor', strokeWidth: 1.55, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M8.4 17.3h7.2', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round', opacity: 0.55 }),
      );
    }

    return {
      name: 'local-file-backup',
      inject: ['slots', 'locale', 'connection', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'local-file-backup: dictionaries');
        const t = ctx.locale.bind(NS);
        const tx = (key, vars) => interpolate(t(key), vars);

        const payloadMethods = new Set([
          'addRepo', 'removeRepo', 'addFolder', 'removeFolder', 'backupRepo',
          'startBackup', 'acknowledgeBackupJob', 'createRepo',
        ]);

        async function call(method, args = {}) {
          // Host Remote methods are invoked by their declared parameter names.
          const wireArgs = payloadMethods.has(method) ? { payload: args } : {};
          const result = await ctx.connection.rpc.call('/api', REMOTE + '/' + method, { args: wireArgs }, undefined);
          if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean') {
            throw new Error(t('invalidResponse'));
          }
          if (!result.ok) {
            const message = result.error && typeof result.error.message === 'string' && result.error.message.trim() !== ''
              ? result.error.message
              : t('requestFailed');
            throw new Error(message);
          }
          return result.value;
        }

        const face = {
          call,
          tx,
          pickDirectory: () => ctx.uiWorkspace.pickDirectory(),
        };

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => face,
        }, BackupPage));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: () => t('panel'),
          locale: NS,
        }, SidebarIcon));
      },
    };
  },
});
