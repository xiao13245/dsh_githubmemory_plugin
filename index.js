import os from 'node:os'
import path from 'node:path'
import { BackupService, markRemotePrototype } from './lib/service.js'

markRemotePrototype(BackupService.prototype)

export const name = 'dsh_githubmemory_plugin'

/**
 * Host entry. All Git work happens in disposable clones owned by the service;
 * the client talks to the service through the Typert gateway's SRC mode.
 */
export function apply(ctx, config = {}) {
  const home = String(process.env.DSH_HOME ?? '').trim() || path.join(os.homedir(), '.dsh')
  const stateFile = String(config?.stateFile ?? '').trim()
    || String(process.env.DSH_LOCAL_BACKUP_STATE_FILE ?? '').trim()
    || path.join(home, 'data', 'local-file-backup', 'state.json')
  const tempRoot = String(config?.tempRoot ?? '').trim() || undefined
  const service = new BackupService({ stateFile, tempRoot })
  // Cordis binds the provision to this plugin fiber and removes it on unload.
  ctx.provide('localFileBackup', service)
}
