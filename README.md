# dsh_githubmemory_plugin

**English** | [简体中文](README.zh-CN.md)

Open **Local file backup** in the DSH sidebar to back up selected local folders to GitHub.

## Installation

1. On GitHub, choose **Code → Download ZIP** and extract it, or clone the repository. You should end up with a `dsh_githubmemory_plugin` folder containing `package.json` and `cordis.patch.yml`.
2. In DSH, open **Plugins → Add plugin** and select that folder.
3. In the plugin list, enable **Local file backup**. Once enabled, the same icon appears in the DSH sidebar; click it to open the backup panel.
4. No `npm install` or build step is required. The plugin has no third-party npm dependencies. It requires DSH `^0.3.0-rc.5` and a working `git` command on `PATH`.
5. The package contains no backup records or Git credentials. Backup state is stored in `$DSH_HOME/data/local-file-backup/state.json`. On another computer or DSH profile, add your repositories and local folders again and configure Git authentication as described in **Requirements and limitations** below.

If an older local development copy of this plugin is already installed, remove or disable it before installing this copy so only one copy is active.

## Usage

1. Click **Add repo** and paste a GitHub repository URL, for example `https://github.com/owner/repo.git`. GitHub SSH URLs are also accepted.
2. To create a repository from the plugin, click **New repo**, enter a repository name, and tick **Public repository** only if you want a public repository (private is the default). The plugin uses the GitHub account already signed in to Git Credential Manager on this computer to call the GitHub API and create an empty repository, then adds it to the list. If several GitHub accounts are signed in, the dialog asks which account to use. Names may contain letters, digits, dots, hyphens, and underscores, up to 100 characters. Repository creation is limited to personal accounts, not organizations.
3. Under a repo, click **Add folder**, then choose a local folder or paste its absolute path. By default the folder is stored in a subfolder named after it; a repo can have multiple folders, and the same local folder can be added to more than one repo. To place the folder's contents directly at the repository root (for example, so a project README appears on the GitHub home page), tick **Sync to repository root** in the add-folder dialog. Root mode is exclusive to that repo: it allows only this one folder and cannot be mixed with normal folder mappings. To switch modes, remove all folder mappings from the repo and add them again.
4. Click **Back up all** or a repo's **Back up now** button. During a backup, the top activity bar keeps sliding and shows the folder being copied plus a percentage for each folder (there is no overall percentage). When finished, the status bar shows the last backup time and the confirmed remote commit, and a toast appears at the top right (success about 7 seconds, warnings about 16 seconds, errors about 12 seconds; dismiss with ×; manual stops show no completion toast). If files GitHub will not accept are skipped, the status bar and toast show a yellow warning listing some of the skipped files.
5. Backups run in the DSH Host background: switching to chat or another panel does not interrupt them. Return to **Local file backup** to reconnect to an active backup and restore its progress. If the backup finished while you were away, returning shows its completion toast and result.
6. To interrupt a backup, click **Stop backup** next to the progress area. The plugin aborts the running copy or Git child process. A backup is recorded only after the push succeeds and the remote commit is confirmed.

Repository names come from the URL. The branch follows the remote default branch. A new empty repository uses `main` for its first backup.

## Backup behavior

- **Dedicated backup repository:** The root of each repository is a full snapshot. A backup replaces the repository's existing working tree with the currently mapped folders. Files placed there manually from elsewhere are removed on the next backup. Use a dedicated repository.
- **Read-only local folders:** The plugin does not initialize Git inside local folders or rewrite an existing `.git` there. Copies to the temporary repository exclude `.git` and Visual Studio's `.vs` user cache (its index files may be locked while the IDE is open); those local directories are not modified.
- **Mapped paths:** By default each local folder is placed under its own name at the repository root. Duplicate names in one repo get `-2`, `-3`, and so on. The UI shows the in-repo path. With **Sync to repository root** ticked when adding, that folder's contents go directly to the repository root with no same-named subfolder (for example, a top-level `README.md` becomes the GitHub home-page README). Root mode is exclusive to that repo: it allows only one folder and cannot be mixed with normal mappings. Remove the old mapping and add again to switch modes.
- **Disposable repository:** Each backup is cloned separately into a temporary directory, and the current mapped content is written as a new commit. The temporary directory is deleted only after the push succeeds and the remote commit SHA is verified. No permanent clone is left behind after success.
- **Changes and history:** Changing, adding, or deleting local files creates a new commit. Removing a mapping removes it from that repository's snapshot on its next backup. Remote history is kept through ordinary pushes; the plugin does not force-rewrite it. Very large amounts of new content are uploaded across multiple commits in batches; see **Oversized snapshots** in the list below.
- **No changes:** If the snapshot and the remote are already identical, no empty commit is created. The exception is creating a mapping to an empty folder for the first time, which creates an empty commit.
- **Failure safety:** A failure while fetching, writing, committing, pushing, or verifying the remote returns a failure, never success. The temporary directory is still cleaned up. The remote keeps the last snapshot confirmed by the plugin.
- **Background jobs:** Backup jobs are queued by a Host service and do not depend on the panel being open. The panel polls a job snapshot for progress and acknowledges it after showing the completion toast, so opening the panel again does not replay the toast. Only one backup job runs at a time; repeated clicks reconnect to the current job.
- **Progress and stopping:** Each folder's percentage is based on bytes copied, reaching 100% when copying finishes. Committing, batched pushing, updating the remote snapshot, and remote verification are then shown as phase text. Stopping discards the unfinished temporary repository and does not update the last successful backup. If Git already pushed a commit before stopping, commits already confirmed on the default branch are not rolled back or deleted.
- **Large files:** GitHub rejects individual files larger than 100 MB. The plugin skips these files while copying the snapshot (it does not read or commit them), leaves them in the local folder, and pushes and verifies the remaining files normally. When finished, skipped file paths and sizes are listed (the UI shows up to 5; local files are not deleted or modified).
- **Oversized snapshots:** If files to add or modify in this backup exceed 1800 MiB in total raw size, the plugin automatically splits them into batches, creates one commit per batch, and pushes them to a remote temporary branch named `dsh-local-file-backup-staging`. After all batches are uploaded, it verifies that the final tree exactly matches the local snapshot, updates the repository's default branch once, and deletes the temporary branch. If any batch fails or is stopped, the default branch keeps the last successfully confirmed snapshot; clicking backup again retries safely from the start. The temporary branch can only remain if cleanup itself fails; it can be deleted manually.

## Requirements and limitations

- Only `github.com` HTTPS and SSH Git URLs are supported. URLs containing credentials or extra path components are rejected.
- `git` must be available. Public repositories work directly. Private repositories need credentials accepted by GitHub (Git Credential Manager, GitHub CLI login, SSH keys, and so on). On first access to a private repository, Git Credential Manager can use credentials already stored on the machine or show its own sign-in window depending on system configuration. The plugin does not store tokens. When multiple GitHub accounts are stored, HTTPS backups prefer the account matching the repository owner, or use the only account when there is just one, avoiding an account picker for every Git request. Sign in once in a terminal and confirm `git ls-remote <repository URL>` works first.
- **New repo** requires a GitHub account signed in to Git Credential Manager on this computer with permission to create repositories (`repo` scope). The plugin reads the stored token only when you click create, uses it for that GitHub REST API request, and does not save it in plugin state or display it in the UI or error messages. The empty repository is created under the selected personal account (`auto_init: false`); organization repositories are not created.
- Backups are manual: the plugin contacts the remote only when you click **Back up all** or **Back up now**. **New repo** also contacts GitHub only after you confirm the dialog.
- Clone and push timeouts are 60 minutes each. If the network stays below roughly 1 KB/s for 60 seconds, Git aborts the operation. Large folder uploads can take longer; DSH remains usable meanwhile and you can stop the backup in the panel. Error messages name the Git subcommand that timed out or failed (for example, `git push`).
- GitHub hosting limits: an individual file must not exceed 100 MB, and a single push must not exceed 2 GiB. Exceeding a limit may produce HTTP 500, a disconnected connection, or `pack exceeds maximum allowed size`. The plugin automatically skips files over 100 MB with a warning. A single file over 100 MB cannot be accepted by GitHub through multiple pushes, and the plugin does not split it into fragments. After skipping such files, if the total size of files to upload exceeds 1800 MiB, the plugin automatically pushes in batches; you do not need to split the repository manually. Each individual file must still be 100 MB or smaller.
- Each repository uses its current remote default branch; the plugin does not switch the default branch.
- DSH `^0.3.0-rc.5`. Backup state is stored in `$DSH_HOME/data/local-file-backup/state.json` (normally `~/.dsh`). Set `DSH_LOCAL_BACKUP_STATE_FILE` to override the path.
- The Git author name and email for backup commits use neutral local override values; the plugin does not use your global `user.name` or `user.email` as the commit identity.
- This release has been tested on Windows with Git for Windows and Git Credential Manager. macOS and Linux have not been verified.

## Security and privacy

- The package embeds no GitHub token, password, SSH private key, or other secret. It delegates authentication to system Git. On HTTPS it may read locally stored Git Credential Manager account names to select an account, but it does not copy credentials into the plugin, backup repository, or state file.
- The plugin is not a secret scanner. It copies everything in the mapped folders except `.git`, `.vs`, and files larger than 100 MB. Only map folders you intend to back up to GitHub. Use a private repository for private or sensitive material.
- Before backing up, make sure the destination repository visibility is appropriate. The backup repository becomes a readable snapshot of the mapped folders according to GitHub's permissions.

## Development and verification

```powershell
# Run from the plugin directory
node --test tests/*.test.mjs
```

The tests use only local bare Git repositories and fake GitHub API responses; they do not contact GitHub. They cover URL validation; first and incremental backups; multiple folder mappings; root-mapping layout and exclusivity; remote tree and commit verification; temporary clone cleanup; preserving local `.git`; excluding the `.vs` cache; empty folders; failed pushes; corrupt state; per-folder progress; cancellation during copy; cancellation before push; background job reconnect and acknowledgement; continuing after a repository failure; background cancellation; skipping and reporting oversized files; threshold validation; batched upload and atomic update for oversized snapshots; retaining the old snapshot when a batch or final push fails; extended timeouts for network operations; identification of the failing Git command; GitHub account-list filtering; credential lookup; in-plugin repository creation and API error mapping; and checks that tokens are not persisted.

## License

MIT. See [LICENSE](LICENSE).
