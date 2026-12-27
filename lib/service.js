import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { pathToFileURL } from 'node:url'

export const STATE_VERSION = 1

const GIT_TIMEOUT = 5 * 60 * 1000
// Clone and push move the whole snapshot over the network. A large backup can
// legitimately take longer than five minutes, so only these transfers get the
// extended ceiling. Git's low-speed check still aborts a stalled connection.
export const GIT_NETWORK_TIMEOUT = 60 * 60 * 1000
const PROBE_TIMEOUT = 60 * 1000
const NETWORK_GIT_CONFIG = ['-c', 'http.lowSpeedLimit=1024', '-c', 'http.lowSpeedTime=60']
// GitHub rejects files larger than 100 MB. Keep those files in the local
// folder, report them to the caller, and leave them out of the snapshot.
export const GITHUB_MAX_FILE_SIZE = 100 * 1000 * 1000
// GitHub rejects a single push whose pack exceeds 2 GiB. Keep each batch
// below that hard limit with room for commit objects, deltas and pack framing.
export const GITHUB_PUSH_BATCH_BYTES = 1800 * 1024 * 1024
const GIT_CLEANUP_TIMEOUT = 2 * 60 * 1000
const STAGING_BRANCH = 'dsh-local-file-backup-staging'
const DEFAULT_GITHUB_API_BASE = 'https://api.github.com'
const GITHUB_API_TIMEOUT = 60 * 1000

export function gitCommandName(args) {
  for (let index = 0; index < args.length; index += 1) {
    const arg = String(args[index])
    if (arg === '-C' || arg === '-c' || arg === '--git-dir' || arg === '--work-tree' || arg === '--namespace') {
      index += 1
      continue
    }
    if (arg.startsWith('-')) continue
    return arg
  }
  return 'git'
}

// .git is the local repository itself. .vs is Visual Studio's per-user cache
// (including index files it can keep locked while the IDE is open), so neither
// belongs in a source snapshot.
const IGNORED_COPY_ENTRIES = new Set(['.git', '.vs'])

function isoNow() {
  return new Date().toISOString()
}

function newId(prefix) {
  return `${prefix}_${randomUUID()}`
}

function cleanUserInput(raw) {
  let value = String(raw ?? '').trim()
  if (value.length >= 2) {
    const first = value[0]
    const last = value.at(-1)
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      value = value.slice(1, -1).trim()
    }
  }
  return value
}

function emptyState() {
  return { version: STATE_VERSION, repos: [] }
}

function assertStateShape(raw, stateFile) {
  if (!raw || typeof raw !== 'object' || raw.version !== STATE_VERSION || !Array.isArray(raw.repos)) {
    throw new Error(`备份数据文件格式无效或版本不受支持：${stateFile}`)
  }
  for (const repo of raw.repos) {
    if (!repo || typeof repo.id !== 'string' || typeof repo.url !== 'string' || typeof repo.name !== 'string'
      || !Array.isArray(repo.folders)) {
      throw new Error(`备份数据文件内容无效：${stateFile}`)
    }
    if (!repo.branch) repo.branch = 'main'
  }
  return raw
}

/**
 * Parse and normalize a GitHub repository URL. Only public URL forms without
 * embedded credentials are accepted; authentication stays in the user's Git
 * credential helper or SSH agent.
 *
 * @returns {{ url: string, name: string, key: string }}
 */
export function parseGitHubUrl(raw) {
  let value = cleanUserInput(raw)
  if (/^(?:www\.)?github\.com\//i.test(value)) value = `https://${value}`

  let owner
  let repoRaw
  let protocol = 'https'

  let match = /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/?$/i.exec(value)
  if (match) {
    owner = match[1]
    repoRaw = match[2]
  } else {
    match = /^git@github\.com:([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/?$/i.exec(value)
      ?? /^ssh:\/\/git@github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/?$/i.exec(value)
    if (match) {
      owner = match[1]
      repoRaw = match[2]
      protocol = 'ssh'
    }
  }

  if (!owner || !repoRaw) {
    throw new Error('请输入 GitHub 仓库地址，例如 https://github.com/owner/repo（也支持 git@github.com:owner/repo.git）。')
  }

  const repo = repoRaw.replace(/\.git$/i, '')
  if (!repo || repo === '.' || repo === '..' || repo === '.git') {
    throw new Error('GitHub 仓库地址中的仓库名无效。')
  }

  const name = `${owner}/${repo}`
  const url = protocol === 'ssh'
    ? `git@github.com:${owner}/${repo}.git`
    : `https://github.com/${owner}/${repo}.git`
  return { url, name, key: name.toLowerCase() }
}

/**
 * Choose a stored GitHub account without showing Git Credential Manager's
 * account picker. Prefer the repository owner (the common personal-repo
 * case), then the only account. Return null when the choice is ambiguous.
 */
export function normalizeGitHubAccountNames(accounts) {
  return [...new Set((Array.isArray(accounts) ? accounts : [])
    .map(name => String(name).trim())
    .filter(name => /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(name)))]
}

export function pickGitHubCredentialAccount(accounts, owner) {
  const names = normalizeGitHubAccountNames(accounts)
  const wanted = String(owner ?? '').toLowerCase()
  const matching = names.find(name => name.toLowerCase() === wanted)
  if (matching) return matching
  return names.length === 1 ? names[0] : null
}

export function validateGitHubRepoName(raw) {
  const name = String(raw ?? '').trim()
  if (!name) throw new Error('请输入新仓库的名称。')
  if (name.length > 100) throw new Error('GitHub 仓库名称最多 100 个字符。')
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name === '.' || name === '..') {
    throw new Error('GitHub 仓库名称无效：只能包含字母、数字、点、短横线和下划线。')
  }
  return name
}

function normalizeRemoteInput(raw, allowAnyUrl) {
  const value = cleanUserInput(raw)
  if (!value) throw new Error('请粘贴 GitHub 仓库地址。')
  try {
    return parseGitHubUrl(value)
  } catch (error) {
    if (!allowAnyUrl) throw error
  }

  // Tests use local bare repositories. Production input never takes this path.
  let url
  try {
    url = path.isAbsolute(value) ? pathToFileURL(value).href : value
  } catch {
    throw new Error('仓库地址格式无效。')
  }
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('仓库地址格式无效。')
  }
  if (!['file:', 'https:', 'http:', 'ssh:'].includes(parsed.protocol)) {
    throw new Error('仓库地址格式无效。')
  }
  let base = ''
  try {
    base = decodeURIComponent(parsed.pathname)
  } catch {
    base = parsed.pathname
  }
  const repo = path.basename(base.replace(/[\\/]+$/, '')).replace(/\.git$/i, '')
  if (!repo) throw new Error('无法从仓库地址读取仓库名。')
  return { url, name: repo, key: url.toLowerCase() }
}

function pathKey(value) {
  const normalized = path.normalize(path.resolve(value))
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

function isSafeTargetName(value) {
  return typeof value === 'string'
    && value.length > 0
    && value !== '.'
    && value !== '..'
    && value.toLowerCase() !== '.git'
    && !value.includes('/')
    && !value.includes('\\')
    && !value.includes('\0')
}

function uniqueTarget(folders, basename) {
  const wanted = basename.toLowerCase()
  const taken = new Set(folders.map(folder => String(folder.target).toLowerCase()))
  if (!taken.has(wanted)) return basename
  for (let index = 2; index < 10000; index += 1) {
    const candidate = `${basename}-${index}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
  throw new Error('同名文件夹过多，无法分配仓库内路径。')
}

function parseNullSeparatedPaths(output) {
  return String(output).split('\0').filter(Boolean)
}

function planPushBatches(entries, maxBytes) {
  const batches = []
  let current = []
  let bytes = 0
  for (const entry of entries) {
    const size = Math.max(0, Number(entry.size) || 0)
    if (current.length && bytes + size > maxBytes) {
      batches.push(current)
      current = []
      bytes = 0
    }
    current.push(entry.path)
    bytes += size
  }
  if (current.length) batches.push(current)
  return batches
}

function gitErrorDetail(error) {
  const stderr = String(error?.stderr ?? '').trim()
  const stdout = String(error?.stdout ?? '').trim()
  const raw = stderr || stdout || error?.message || String(error)
  return raw.split(/\r?\n/).filter(Boolean).slice(-6).join('\n').slice(0, 2000)
}

function cancelledError() {
  const error = new Error('备份已停止。')
  error.code = 'BACKUP_CANCELLED'
  return error
}

function isCancelledError(error) {
  return Boolean(error && error.code === 'BACKUP_CANCELLED')
}

function throwIfCancelled(signal) {
  if (signal && signal.aborted) throw cancelledError()
}

function wrapCopyError(error) {
  if (error && ['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) {
    const target = error.path ? `（${error.path}）` : ''
    return new Error(`复制本地文件失败：有文件正被其他程序占用或无权读取${target}。请关闭占用该文件的程序后重试。原始错误：${error.message}`)
  }
  return error
}

async function collectTreeForCopy(source, signal, maxFileSize = Infinity) {
  const files = []
  const links = []
  const skipped = []
  let totalBytes = 0

  async function visit(dir, relativeDir) {
    throwIfCancelled(signal)
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      throwIfCancelled(signal)
      if (IGNORED_COPY_ENTRIES.has(entry.name.toLowerCase())) continue
      const absolute = path.join(dir, entry.name)
      const relative = relativeDir ? path.join(relativeDir, entry.name) : entry.name
      const stats = await fs.lstat(absolute)
      if (stats.isSymbolicLink()) {
        let targetIsDirectory = false
        try {
          targetIsDirectory = (await fs.stat(absolute)).isDirectory()
        } catch {
          // Keep dangling links as links; do not follow them while snapshotting.
        }
        links.push({ absolute, relative, target: await fs.readlink(absolute), targetIsDirectory })
      } else if (stats.isDirectory()) {
        await visit(absolute, relative)
      } else if (stats.isFile()) {
        if (stats.size > maxFileSize) {
          skipped.push({ relative, size: stats.size })
          continue
        }
        files.push({
          absolute,
          relative,
          size: stats.size,
          mode: stats.mode,
          atime: stats.atime,
          mtime: stats.mtime,
        })
        totalBytes += stats.size
      }
    }
  }

  await visit(source, '')
  return { files, links, skipped, totalBytes }
}

export class BackupService {
  /**
   * @param {object} options
   * @param {string} options.stateFile absolute path of the persisted state file
   * @param {boolean} [options.allowAnyUrl] tests only: accept local bare repo URLs
   * @param {string} [options.tempRoot] parent directory for disposable clones
   * @param {number|null} [options.maxFileSize] largest file copied, or null for no limit
   * @param {number|null} [options.pushBatchBytes] largest changed payload per push, or null to disable batching
   * @param {string} [options.githubApiBase] GitHub REST API base (tests use a fake)
   * @param {Function} [options.fetchImpl] fetch implementation used for GitHub API calls
   */
  constructor({
    stateFile,
    allowAnyUrl = false,
    tempRoot,
    maxFileSize = GITHUB_MAX_FILE_SIZE,
    pushBatchBytes = GITHUB_PUSH_BATCH_BYTES,
    githubApiBase = DEFAULT_GITHUB_API_BASE,
    fetchImpl = globalThis.fetch,
  } = {}) {
    if (!stateFile) throw new Error('BackupService requires a stateFile')
    if (maxFileSize !== null && (!Number.isFinite(maxFileSize) || maxFileSize <= 0)) {
      throw new Error('BackupService maxFileSize must be a positive number or null')
    }
    if (pushBatchBytes !== null && (!Number.isFinite(pushBatchBytes) || pushBatchBytes <= 0)) {
      throw new Error('BackupService pushBatchBytes must be a positive number or null')
    }
    this.stateFile = path.resolve(stateFile)
    this.allowAnyUrl = allowAnyUrl
    this.tempRoot = path.resolve(tempRoot ?? path.join(os.tmpdir(), 'dsh-local-file-backup'))
    this.maxFileSize = maxFileSize === null ? Infinity : maxFileSize
    this.pushBatchBytes = pushBatchBytes === null ? Infinity : pushBatchBytes
    if (typeof fetchImpl !== 'function') throw new Error('BackupService requires a fetch implementation for GitHub API calls')
    this.githubApiBase = String(githubApiBase).replace(/\/+$/, '')
    this.fetchImpl = fetchImpl
    this.env = { ...process.env }
    this._tail = Promise.resolve()
    this._activeRun = null
    this._job = null
    this._githubAccountsCache = null
    // The public RPC gateway uses this binding plus the prototype markers.
    this.typertRemote = Object.freeze({
      service: this,
      serviceKey: 'localFileBackup',
      namespace: 'localFileBackup',
    })
  }

  _enqueue(task) {
    const run = this._tail.then(task, task)
    this._tail = run.catch(() => {})
    return run
  }

  async _loadState() {
    let text
    try {
      text = await fs.readFile(this.stateFile, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return emptyState()
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
    } catch {
      throw new Error(`备份数据文件已损坏，无法解析：${this.stateFile}`)
    }
    return assertStateShape(parsed, this.stateFile)
  }

  async _saveState(state) {
    await fs.mkdir(path.dirname(this.stateFile), { recursive: true })
    const tempFile = `${this.stateFile}.${process.pid}.${randomUUID()}.tmp`
    await fs.writeFile(tempFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    try {
      await fs.rename(tempFile, this.stateFile)
    } catch (error) {
      await fs.rm(tempFile, { force: true }).catch(() => {})
      throw error
    }
  }

  _terminateChild(child) {
    if (!child || !child.pid || child.exitCode !== null) return
    if (process.platform === 'win32') {
      try {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
          windowsHide: true,
          stdio: 'ignore',
        })
        killer.on('error', () => {
          try { child.kill() } catch { /* the process already exited */ }
        })
        killer.unref()
      } catch {
        try { child.kill() } catch { /* the process already exited */ }
      }
      return
    }
    try { child.kill('SIGKILL') } catch { /* the process already exited */ }
  }

  _runGit(args, { cwd, timeout = GIT_TIMEOUT, signal, input } = {}) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(cancelledError())
        return
      }
      let child = null
      let settled = false
      let onAbort = null
      const cleanup = () => {
        if (signal && onAbort) signal.removeEventListener('abort', onAbort)
      }
      try {
        child = execFile('git', [...NETWORK_GIT_CONFIG, ...args], {
          cwd,
          env: {
            ...this.env,
            GIT_TERMINAL_PROMPT: '0',
            // A private repository may need the user to finish Git Credential
            // Manager's sign-in flow once. Keep console prompts disabled, but
            // allow GCM to use saved credentials or show its own sign-in UI.
            GCM_INTERACTIVE: 'auto',
          },
          encoding: 'utf8',
          maxBuffer: 32 * 1024 * 1024,
          timeout,
          killSignal: 'SIGTERM',
          windowsHide: true,
        }, (error, stdout, stderr) => {
          cleanup()
          if (settled) return
          settled = true
          if (signal?.aborted) {
            reject(cancelledError())
            return
          }
          if (error) {
            const detail = gitErrorDetail({ message: error.message, stderr, stdout })
            const commandName = gitCommandName(args)
            const wrapped = new Error(error.killed
              ? `Git 命令超时（git ${commandName}，已等待 ${Math.max(1, Math.round(timeout / 60000))} 分钟）。`
              : `Git 命令失败（git ${commandName}）：${detail}`)
            wrapped.cause = error
            wrapped.stdout = String(stdout)
            wrapped.stderr = String(stderr)
            reject(wrapped)
            return
          }
          resolve({ stdout: String(stdout), stderr: String(stderr) })
        })
        if (input !== undefined && child.stdin) {
          child.stdin.on('error', () => { /* the process may exit before reading all input */ })
          child.stdin.end(String(input))
        }
      } catch (error) {
        cleanup()
        reject(error)
        return
      }
      if (signal) {
        onAbort = () => {
          if (settled) return
          settled = true
          cleanup()
          this._terminateChild(child)
          reject(cancelledError())
        }
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) onAbort()
      }
    })
  }

  _git(cwd, args, options = {}) {
    return this._runGit(cwd === null ? args : ['-C', cwd, ...args], options)
  }

  async _githubAccounts(signal) {
    try {
      const { stdout, stderr } = await this._runGit(
        ['credential-manager', 'github', 'list', '--no-ui'],
        { timeout: 15000, signal },
      )
      return normalizeGitHubAccountNames(`${stdout}\n${stderr}`.split(/\r?\n/))
    } catch (error) {
      if (isCancelledError(error) || signal?.aborted) throw cancelledError()
      return []
    }
  }

  /** Accounts known to Git Credential Manager; never includes credentials. */
  async getGitHubAccounts() {
    const accounts = normalizeGitHubAccountNames(await this._githubAccounts())
    if (accounts.length > 0) this._githubAccountsCache = { at: Date.now(), accounts }
    return { accounts }
  }

  // Read a GitHub token on demand from the machine's Git credential helper.
  // The token stays in this call chain: it is never saved, returned to the
  // client, or included in an error message.
  async _githubToken(account, { signal } = {}) {
    const username = String(account ?? '').trim()
    const input = `protocol=https\nhost=github.com\n${username ? `username=${username}\n` : ''}\n`
    let result
    try {
      result = await this._runGit(['credential', 'fill'], { timeout: 60000, signal, input })
    } catch (error) {
      if (isCancelledError(error) || signal?.aborted) throw cancelledError()
      const detail = String(error?.stderr ?? '').trim().split(/\r?\n/).filter(Boolean).slice(-4).join('\n').slice(0, 1000)
      throw new Error(`无法读取 GitHub 登录凭据。请先在终端用 Git 登录 GitHub 后再试。${detail ? `\n${detail}` : ''}`)
    }
    let password = ''
    let returnedUser = username
    for (const line of String(result.stdout ?? '').split(/\r?\n/)) {
      const match = /^([^=]+)=(.*)$/.exec(line)
      if (!match) continue
      if (match[1] === 'password') password = match[2]
      if (match[1] === 'username' && !returnedUser) returnedUser = match[2]
    }
    if (!password) {
      throw new Error('未找到可用的 GitHub 登录凭据。请先在终端用 Git 登录 GitHub 后再试。')
    }
    return { token: password, username: returnedUser }
  }

  async _githubRequest(method, apiPath, { account = '', body, signal, timeout = GITHUB_API_TIMEOUT } = {}) {
    const { token } = await this._githubToken(account, { signal })
    const controller = new AbortController()
    let timedOut = false
    const onAbort = () => controller.abort()
    if (signal) {
      if (signal.aborted) throw cancelledError()
      signal.addEventListener('abort', onAbort, { once: true })
    }
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeout)
    const networkFailure = (error) => {
      if (signal?.aborted) return cancelledError()
      if (timedOut) return new Error(`连接 GitHub API 超时（已等待 ${Math.round(timeout / 1000)} 秒），请检查网络后重试。`)
      const code = error && error.cause && error.cause.code ? `（${error.cause.code}）` : ''
      return new Error(`无法连接 GitHub API，请检查网络后重试。${code}`)
    }
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'DSH-Local-File-Backup',
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    try {
      let response
      try {
        response = await this.fetchImpl(`${this.githubApiBase}${apiPath}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        })
      } catch (error) {
        throw networkFailure(error)
      }
      let text = ''
      try {
        text = await response.text()
      } catch (error) {
        throw networkFailure(error)
      }
      let data = null
      if (text) {
        try { data = JSON.parse(text) } catch { data = null }
      }
      if (!response.ok) {
        const status = Number(response.status) || 0
        const remoteMessage = data && typeof data.message === 'string' ? data.message.trim() : ''
        const details = data && Array.isArray(data.errors)
          ? data.errors.map((entry) => {
              if (typeof entry === 'string') return entry
              if (entry && typeof entry.message === 'string') return entry.message
              if (entry && typeof entry.code === 'string') return entry.code
              return ''
            }).filter(Boolean).join('；')
          : ''
        const detail = [remoteMessage, details].filter(Boolean).join('：')
        if (status === 401) {
          throw new Error('GitHub 登录凭据无效或已过期，请重新用 Git 登录 GitHub 后再试。')
        }
        if (status === 403) {
          throw new Error(`当前 GitHub 登录凭据没有创建仓库的权限（HTTP 403）。请重新授权 Git Credential Manager 的 repo 权限后再试。${detail ? `\nGitHub 返回：${detail}` : ''}`)
        }
        if (status === 422) {
          throw new Error(`无法创建仓库：${detail || 'GitHub 拒绝了该仓库名称或参数。'}`)
        }
        if (status >= 500) {
          throw new Error(`GitHub API 暂时不可用（HTTP ${status}），请稍后重试。${detail ? `\nGitHub 返回：${detail}` : ''}`)
        }
        throw new Error(`GitHub API 请求失败（HTTP ${status}）：${detail || '未返回错误信息。'}`)
      }
      return data
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onAbort)
    }
  }

  // GCM's GitHub provider shows an account picker whenever multiple accounts
  // are stored and the request has no username. Put the matching account in
  // the transient operation URLs so it uses the cached credential directly;
  // the saved repository URL in plugin state keeps its original form.
  async _remoteGitUrl(url, { signal } = {}) {
    let parsed
    try { parsed = new URL(url) } catch { return url }
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') return url
    let accounts
    if (this._githubAccountsCache && Date.now() - this._githubAccountsCache.at < 30000) {
      accounts = this._githubAccountsCache.accounts
    } else {
      accounts = await this._githubAccounts(signal)
      if (accounts.length > 0) this._githubAccountsCache = { at: Date.now(), accounts }
    }
    const owner = parsed.pathname.split('/').filter(Boolean)[0] ?? ''
    const username = pickGitHubCredentialAccount(accounts, owner)
    if (!username) return url
    parsed.username = username
    return parsed.toString()
  }

  async _probeRemote(url, { signal } = {}) {
    const remoteUrl = await this._remoteGitUrl(url, { signal })
    const { stdout } = await this._runGit(['ls-remote', '--symref', remoteUrl, 'HEAD'], { timeout: PROBE_TIMEOUT, signal })
    let branch = null
    let headSha = null
    for (const line of stdout.split(/\r?\n/)) {
      if (!line) continue
      const symref = /^ref:\s+refs\/heads\/(.+)\tHEAD$/.exec(line)
      if (symref) {
        branch = symref[1]
        continue
      }
      const head = /^([0-9a-f]{40,64})\tHEAD$/i.exec(line)
      if (head) headSha = head[1].toLowerCase()
    }
    return { branch, headSha, empty: headSha === null }
  }

  async _probeBranch(url, branch, { signal } = {}) {
    const remoteUrl = await this._remoteGitUrl(url, { signal })
    const { stdout } = await this._runGit(['ls-remote', remoteUrl, `refs/heads/${branch}`], { timeout: PROBE_TIMEOUT, signal })
    for (const line of stdout.split(/\r?\n/)) {
      const match = /^([0-9a-f]{40,64})\t(.+)$/i.exec(line)
      if (match && match[2] === `refs/heads/${branch}`) return match[1].toLowerCase()
    }
    return null
  }

  async _probeForAdd(url) {
    try {
      return await this._probeRemote(url)
    } catch (error) {
      throw new Error(`无法访问仓库，请检查地址、网络和 Git 登录状态。${gitErrorDetail(error)}`)
    }
  }

  /** @returns {Promise<{version:number,repos:Array<object>}>} */
  async listState() {
    return this._loadState()
  }

  async addRepo(payload) {
    const rawUrl = payload && typeof payload === 'object' ? payload.url : undefined
    return this._enqueue(async () => {
      const parsed = normalizeRemoteInput(rawUrl, this.allowAnyUrl)
      const state = await this._loadState()
      if (state.repos.some(repo => repo.name.toLowerCase() === parsed.name.toLowerCase()
        || (repo.url.toLowerCase() === parsed.url.toLowerCase()))) {
        throw new Error(`该仓库已在列表中：${parsed.name}`)
      }
      const info = await this._probeForAdd(parsed.url)
      const repo = {
        id: newId('repo'),
        url: parsed.url,
        name: parsed.name,
        branch: info.branch || 'main',
        folders: [],
        lastBackup: null,
      }
      state.repos.push(repo)
      await this._saveState(state)
      return state
    })
  }

  async createRepo(payload) {
    const input = payload && typeof payload === 'object' ? payload : {}
    const name = validateGitHubRepoName(input.name)
    const isPrivate = input.private !== false
    const requestedAccount = typeof input.account === 'string' ? input.account.trim() : ''
    return this._enqueue(async () => {
      const accounts = normalizeGitHubAccountNames(await this._githubAccounts())
      if (accounts.length > 0) this._githubAccountsCache = { at: Date.now(), accounts }
      if (requestedAccount && accounts.length > 0 && !accounts.includes(requestedAccount)) {
        throw new Error('所选 GitHub 账号不在本机已登录的账号列表中，请重新打开对话框。')
      }
      let account = requestedAccount
      if (!account) {
        if (accounts.length > 1) throw new Error('检测到多个 GitHub 账号，请选择用于创建仓库的账号。')
        if (accounts.length === 1) account = accounts[0]
      }
      const created = await this._githubRequest('POST', '/user/repos', {
        account,
        body: {
          name,
          private: isPrivate,
          auto_init: false,
          description: 'Backup repository created by DSH Local File Backup',
        },
      })
      if (!created || typeof created !== 'object' || typeof created.clone_url !== 'string' || !created.clone_url) {
        throw new Error('GitHub 返回了无法识别的建仓结果。')
      }
      const parsed = normalizeRemoteInput(created.clone_url, false)
      const state = await this._loadState()
      const repo = {
        id: newId('repo'),
        url: parsed.url,
        name: typeof created.full_name === 'string' && created.full_name.trim() ? created.full_name.trim() : parsed.name,
        branch: typeof created.default_branch === 'string' && created.default_branch.trim() ? created.default_branch.trim() : 'main',
        folders: [],
        lastBackup: null,
      }
      state.repos.push(repo)
      try {
        await this._saveState(state)
      } catch (error) {
        throw new Error(`GitHub 仓库已创建，但无法保存到插件：${error?.message || error}。请手动添加 ${parsed.url}`)
      }
      return { state, repo }
    })
  }

  async removeRepo(payload) {
    const repoId = payload && typeof payload === 'object' ? payload.repoId : undefined
    return this._enqueue(async () => {
      const state = await this._loadState()
      const index = state.repos.findIndex(repo => repo.id === repoId)
      if (index < 0) throw new Error('找不到要移除的仓库。')
      state.repos.splice(index, 1)
      await this._saveState(state)
      return state
    })
  }

  async addFolder(payload) {
    const repoId = payload && typeof payload === 'object' ? payload.repoId : undefined
    const rawPath = payload && typeof payload === 'object' ? payload.path : undefined
    const rootMode = payload && typeof payload === 'object' && payload.root === true
    return this._enqueue(async () => {
      const cleaned = cleanUserInput(rawPath)
      if (!cleaned) throw new Error('请输入本地文件夹的绝对路径。')
      if (!path.isAbsolute(cleaned)) {
        throw new Error('请输入本地文件夹的绝对路径，例如 D:\\\\Projects\\\\notes。')
      }
      let canonical
      try {
        canonical = await fs.realpath(cleaned)
        const stat = await fs.stat(canonical)
        if (!stat.isDirectory()) throw new Error('不是文件夹')
      } catch (error) {
        throw new Error(`本地文件夹不可用：${cleaned}${error?.message ? `（${error.message}）` : ''}`)
      }
      const name = path.basename(canonical)
      if (!name || !isSafeTargetName(name) || path.dirname(canonical) === canonical) {
        throw new Error('无法备份磁盘根目录或保留目录，请选择一个具体的子文件夹。')
      }

      const state = await this._loadState()
      const repo = state.repos.find(item => item.id === repoId)
      if (!repo) throw new Error('找不到要添加文件夹的仓库。')
      const key = pathKey(canonical)
      if (repo.folders.some(folder => pathKey(folder.path) === key)) {
        throw new Error(`该文件夹已在此仓库中：${canonical}`)
      }
      if (rootMode && repo.folders.length > 0) {
        throw new Error('根目录模式只能映射一个文件夹。请先移除该仓库现有的文件夹映射，再重新添加并选择“同步到仓库根目录”。')
      }
      if (!rootMode && repo.folders.some(folder => folder.root === true)) {
        throw new Error('该仓库正在使用根目录映射。请先移除根目录映射，再添加其他文件夹。')
      }
      const folder = rootMode
        ? {
            id: newId('folder'),
            path: canonical,
            name,
            target: '',
            root: true,
          }
        : {
            id: newId('folder'),
            path: canonical,
            name,
            target: uniqueTarget(repo.folders, name),
          }
      repo.folders.push(folder)
      await this._saveState(state)
      return state
    })
  }

  async removeFolder(payload) {
    const repoId = payload && typeof payload === 'object' ? payload.repoId : undefined
    const folderId = payload && typeof payload === 'object' ? payload.folderId : undefined
    return this._enqueue(async () => {
      const state = await this._loadState()
      const repo = state.repos.find(item => item.id === repoId)
      if (!repo) throw new Error('找不到仓库。')
      const index = repo.folders.findIndex(folder => folder.id === folderId)
      if (index < 0) throw new Error('找不到要移除的文件夹。')
      repo.folders.splice(index, 1)
      await this._saveState(state)
      return state
    })
  }

  async _copyTree(source, destination, { signal, onProgress, maxFileSize = this.maxFileSize } = {}) {
    const report = typeof onProgress === 'function' ? onProgress : () => {}
    try {
      await fs.mkdir(destination, { recursive: true })
      throwIfCancelled(signal)
      const tree = await collectTreeForCopy(source, signal, maxFileSize)
      const totalItems = tree.files.length + tree.links.length
      const useBytes = tree.totalBytes > 0
      let bytesDone = 0
      let itemsDone = 0
      let lastPercent = -1

      const emit = (rawPercent) => {
        const percent = Math.max(0, Math.min(99, Math.floor(rawPercent)))
        if (percent !== lastPercent) {
          lastPercent = percent
          report(percent)
        }
      }
      const reportProgress = () => {
        if (useBytes) emit((bytesDone * 100) / tree.totalBytes)
        else if (totalItems > 0) emit((itemsDone * 100) / totalItems)
      }

      report(0)
      reportProgress()
      for (const entry of tree.files) {
        throwIfCancelled(signal)
        const output = path.join(destination, entry.relative)
        await fs.mkdir(path.dirname(output), { recursive: true })
        const input = createReadStream(entry.absolute, { highWaterMark: 1024 * 1024 })
        if (entry.size > 0) {
          input.on('data', (chunk) => {
            bytesDone += chunk.length
            reportProgress()
          })
        }
        const outputStream = createWriteStream(output, { flags: 'w' })
        try {
          await pipeline(input, outputStream, signal ? { signal } : undefined)
        } catch (error) {
          if (signal?.aborted || error?.name === 'AbortError' || error?.code === 'ABORT_ERR') {
            throw cancelledError()
          }
          throw error
        }
        itemsDone += 1
        await fs.chmod(output, entry.mode & 0o777)
        await fs.utimes(output, entry.atime, entry.mtime)
        reportProgress()
      }
      for (const link of tree.links) {
        throwIfCancelled(signal)
        const output = path.join(destination, link.relative)
        await fs.mkdir(path.dirname(output), { recursive: true })
        const type = process.platform === 'win32' ? (link.targetIsDirectory ? 'junction' : 'file') : undefined
        await fs.symlink(link.target, output, type)
        itemsDone += 1
        reportProgress()
      }
      report(100)
      return { skipped: tree.skipped }
    } catch (error) {
      if (isCancelledError(error) || signal?.aborted || error?.name === 'AbortError' || error?.code === 'ABORT_ERR') {
        throw isCancelledError(error) ? error : cancelledError()
      }
      throw wrapCopyError(error)
    }
  }

  async _backupOne(state, repo) {
    if (repo.folders.length === 0) {
      throw new Error(`请先为 ${repo.name} 添加至少一个本地文件夹。`)
    }
    if (repo.folders.some(folder => folder.root === true)
      && (repo.folders.length !== 1 || repo.folders[0].root !== true)) {
      throw new Error(`仓库“${repo.name}”的映射无效：根目录模式只能包含一个文件夹，请重新配置该仓库的映射。`)
    }

    const run = {
      id: randomUUID(),
      repoId: repo.id,
      repoName: repo.name,
      controller: new AbortController(),
      phase: 'preparing',
      percent: 0,
      folderIndex: -1,
      folderId: null,
      folderName: null,
      folderTarget: null,
      folderTotal: repo.folders.length,
      batchIndex: 0,
      batchTotal: 0,
      skipped: [],
      folders: repo.folders.map(folder => ({
        id: folder.id,
        name: folder.name,
        target: folder.target,
        root: folder.root === true,
        percent: 0,
        state: 'pending',
      })),
      startedAt: isoNow(),
    }
    run.signal = run.controller.signal
    this._activeRun = run
    const git = (cwd, args, options = {}) => this._git(cwd, args, { ...options, signal: run.signal })
    const abortIfStopped = () => throwIfCancelled(run.signal)

    try {
      for (const folder of repo.folders) {
        abortIfStopped()
        let stat
        try {
          stat = await fs.stat(folder.path)
        } catch {
          abortIfStopped()
          throw new Error(`本地文件夹不存在：${folder.path}`)
        }
        if (!stat.isDirectory()) throw new Error(`本地路径不是文件夹：${folder.path}`)
        const rootMode = folder.root === true
        if (rootMode ? folder.target !== '' : !isSafeTargetName(folder.target)) {
          throw new Error(`仓库内路径无效：${String(folder.target)}`)
        }
      }

      const remoteUrl = await this._remoteGitUrl(repo.url, { signal: run.signal })
      let info
      try {
        info = await this._probeRemote(repo.url, { signal: run.signal })
      } catch (error) {
        if (isCancelledError(error) || run.signal.aborted) throw cancelledError()
        throw new Error(`无法读取远端仓库状态。${gitErrorDetail(error)}`)
      }
      const branch = info.branch || (info.empty ? (repo.branch || 'main') : null)
      if (!branch) throw new Error('无法确定远端仓库的默认分支。')

      await fs.mkdir(this.tempRoot, { recursive: true })
      const runDir = await fs.mkdtemp(path.join(this.tempRoot, 'run-'))
      const repoDir = path.join(runDir, 'work')
      let stagingBranch = null
      let stagingTouched = false
      try {
        if (info.empty) {
          await git(null, ['init', repoDir])
          await git(repoDir, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`])
          await git(repoDir, ['remote', 'add', 'origin', remoteUrl])
        } else {
          await git(null, [
            'clone', '--depth', '1', '--single-branch', `--branch=${branch}`, '--', remoteUrl, repoDir,
          ], { timeout: GIT_NETWORK_TIMEOUT })
        }
        await git(repoDir, ['config', 'user.name', 'DSH Local File Backup'])
        await git(repoDir, ['config', 'user.email', 'local-file-backup@localhost'])

        abortIfStopped()
        // The clone is disposable. Keep only its .git directory; the remote
        // repository is always a snapshot of the currently mapped local folders.
        for (const entry of await fs.readdir(repoDir, { withFileTypes: true })) {
          if (entry.name === '.git') continue
          await fs.rm(path.join(repoDir, entry.name), { recursive: true, force: true })
        }

        for (let index = 0; index < repo.folders.length; index += 1) {
          abortIfStopped()
          const folder = repo.folders[index]
          const rootMode = folder.root === true
          const destination = rootMode ? repoDir : path.join(repoDir, folder.target)
          if (!rootMode) {
            const relative = path.relative(repoDir, destination)
            if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.includes(path.sep)) {
              throw new Error(`仓库内路径无效：${folder.target}`)
            }
          }
          run.folderIndex = index
          run.folderId = folder.id
          run.folderName = folder.name
          run.folderTarget = folder.target
          run.phase = 'copying'
          run.percent = 0
          const folderProgress = run.folders[index]
          folderProgress.state = 'copying'
          folderProgress.percent = 0

          const copyResult = await this._copyTree(folder.path, destination, {
            signal: run.signal,
            maxFileSize: this.maxFileSize,
            onProgress: (percent) => {
              if (this._activeRun !== run) return
              const bounded = Math.max(0, Math.min(100, Math.floor(Number(percent) || 0)))
              folderProgress.percent = bounded
              run.percent = bounded
            },
          })
          if (copyResult && Array.isArray(copyResult.skipped)) {
            for (const item of copyResult.skipped) {
              const relativePath = String(item.relative).replaceAll('\\', '/')
              run.skipped.push({
                folderId: folder.id,
                folderName: folder.name,
                path: rootMode ? relativePath : `${folder.target}/${relativePath}`,
                size: item.size,
              })
            }
          }
          abortIfStopped()
          folderProgress.percent = 100
          folderProgress.state = 'done'
          run.percent = 100
        }

        run.phase = 'committing'
        await git(repoDir, ['add', '-A'])
        const status = await git(repoDir, ['status', '--porcelain'])
        const changed = status.stdout.trim().length > 0
        const timestamp = isoNow()
        let usedBatches = false
        if (!changed && info.empty) {
          await git(repoDir, ['commit', '--allow-empty', '-m', `Initialize backup from DSH Local File Backup at ${timestamp}`])
        } else if (changed) {
          const changedOutput = info.empty
            ? (await git(repoDir, ['ls-files', '-z'])).stdout
            : (await git(repoDir, ['diff', '--cached', '--name-only', '-z', '--no-renames', 'HEAD'])).stdout
          const changedEntries = []
          for (const filePath of parseNullSeparatedPaths(changedOutput)) {
            let size = 0
            try {
              const stat = await fs.lstat(path.join(repoDir, filePath))
              if (!stat.isDirectory()) size = stat.size
            } catch (error) {
              if (error?.code !== 'ENOENT') throw error
            }
            changedEntries.push({ path: filePath, size })
          }
          const totalChangedBytes = changedEntries.reduce((total, entry) => total + entry.size, 0)

          if (totalChangedBytes <= this.pushBatchBytes) {
            await git(repoDir, ['commit', '-m', `Backup from DSH Local File Backup at ${timestamp}`])
          } else {
            const batches = planPushBatches(changedEntries, this.pushBatchBytes)
            if (batches.length < 2) {
              // A single changed path can never be split. Files above the
              // GitHub size limit were already skipped during the copy.
              await git(repoDir, ['commit', '-m', `Backup from DSH Local File Backup at ${timestamp}`])
            } else {
              usedBatches = true
              const finalTree = (await git(repoDir, ['write-tree'])).stdout.trim()
              if (info.empty) await git(repoDir, ['read-tree', '--empty'])
              else await git(repoDir, ['read-tree', 'HEAD'])

              stagingBranch = branch === STAGING_BRANCH ? `${STAGING_BRANCH}-snapshot` : STAGING_BRANCH
              run.batchTotal = batches.length
              for (let index = 0; index < batches.length; index += 1) {
                abortIfStopped()
                const batchNumber = index + 1
                run.batchIndex = batchNumber
                run.phase = 'committing'
                const paths = batches[index].map(filePath => `:(literal)${filePath}`)
                const listFile = path.join(runDir, `batch-${batchNumber}.paths`)
                await fs.writeFile(listFile, `${paths.join('\0')}\0`, 'utf8')
                await git(repoDir, [
                  'add', '-A', `--pathspec-from-file=${listFile.replaceAll('\\', '/')}`, '--pathspec-file-nul',
                ])
                await git(repoDir, [
                  'commit', '-m', `Backup from DSH Local File Backup at ${timestamp} (batch ${batchNumber}/${batches.length})`,
                ])
                run.phase = 'pushing'
                stagingTouched = true
                try {
                  await git(repoDir, [
                    'push', '--force', 'origin', `HEAD:refs/heads/${stagingBranch}`,
                  ], { timeout: GIT_NETWORK_TIMEOUT })
                } catch (error) {
                  if (isCancelledError(error) || run.signal.aborted) throw cancelledError()
                  throw new Error(`分批推送失败（第 ${batchNumber}/${batches.length} 批），远端快照未更新。${gitErrorDetail(error)}`)
                }
              }
              const { stdout: afterTree } = await git(repoDir, ['rev-parse', 'HEAD^{tree}'])
              if (afterTree.trim() !== finalTree) {
                throw new Error('分批提交后的快照与待备份内容不一致，已取消更新远端快照。')
              }
              const finalStatus = await git(repoDir, ['status', '--porcelain'])
              if (finalStatus.stdout.trim()) {
                throw new Error('分批提交后仍有未提交的更改，已取消更新远端快照。')
              }
              run.batchIndex = 0
              run.phase = 'finalizing'
              abortIfStopped()
              try {
                await git(repoDir, ['push', 'origin', `HEAD:refs/heads/${branch}`], { timeout: GIT_NETWORK_TIMEOUT })
              } catch (error) {
                if (isCancelledError(error) || run.signal.aborted) throw cancelledError()
                throw new Error(`推送失败，远端未确认本次备份。${gitErrorDetail(error)}`)
              }
            }
          }
        }

        const { stdout: headOut } = await git(repoDir, ['rev-parse', 'HEAD'])
        const localSha = headOut.trim().toLowerCase()
        if (!/^[0-9a-f]{40,64}$/.test(localSha)) throw new Error('无法读取临时仓库的提交 SHA。')

        if ((changed || info.empty) && !usedBatches) {
          run.phase = 'pushing'
          try {
            await git(repoDir, ['push', 'origin', `HEAD:refs/heads/${branch}`], { timeout: GIT_NETWORK_TIMEOUT })
          } catch (error) {
            if (isCancelledError(error) || run.signal.aborted) throw cancelledError()
            throw new Error(`推送失败，远端未确认本次备份。${gitErrorDetail(error)}`)
          }
        }

        run.phase = 'verifying'
        abortIfStopped()
        let verifiedSha
        try {
          verifiedSha = await this._probeBranch(repo.url, branch, { signal: run.signal })
        } catch (error) {
          if (isCancelledError(error) || run.signal.aborted) throw cancelledError()
          throw new Error(`无法确认远端最新提交。${gitErrorDetail(error)}`)
        }
        if (verifiedSha !== localSha) {
          throw new Error(`远端确认失败：远端 ${branch} 不是本次提交，暂不视为备份成功。`)
        }

        repo.branch = branch
        repo.lastBackup = { sha: localSha, branch, at: timestamp }
        await this._saveState(state)
        return {
          state,
          status: changed || info.empty ? 'pushed' : 'up-to-date',
          sha: localSha,
          branch,
          repoId: repo.id,
          skipped: run.skipped.map(item => ({ ...item })),
        }
      } finally {
        if (stagingTouched && stagingBranch) {
          try {
            await this._git(repoDir, ['push', 'origin', '--delete', stagingBranch], { timeout: GIT_CLEANUP_TIMEOUT })
          } catch (error) {
            console.warn(`[local-file-backup] 无法删除临时远端分支 ${stagingBranch}: ${gitErrorDetail(error)}`)
          }
        }
        const resolvedRoot = path.resolve(this.tempRoot)
        const resolvedRun = path.resolve(runDir)
        if (path.dirname(resolvedRun) === resolvedRoot && path.basename(resolvedRun).startsWith('run-')) {
          await fs.rm(resolvedRun, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }).catch((error) => {
            console.warn(`[local-file-backup] 无法清理临时仓库 ${resolvedRun}: ${error?.message ?? error}`)
          })
        }
      }
    } catch (error) {
      if (run.signal.aborted || isCancelledError(error)) throw cancelledError()
      throw error
    } finally {
      if (this._activeRun === run) this._activeRun = null
    }
  }

  async getBackupProgress() {
    const run = this._activeRun
    if (!run) return { active: false }
    return {
      active: true,
      runId: run.id,
      repoId: run.repoId,
      repoName: run.repoName,
      phase: run.phase,
      percent: run.percent,
      folderIndex: run.folderIndex,
      folderTotal: run.folderTotal,
      folderId: run.folderId,
      folderName: run.folderName,
      folderTarget: run.folderTarget,
      cancelling: run.signal.aborted,
      startedAt: run.startedAt,
      batchIndex: run.batchIndex,
      batchTotal: run.batchTotal,
      skipped: run.skipped.map(item => ({ ...item })),
      folders: run.folders.map(folder => ({ ...folder })),
    }
  }

  async cancelBackup() {
    const job = this._job
    const run = this._activeRun
    let requested = false
    if (job && job.active) {
      job.cancelRequested = true
      requested = true
    }
    if (run) {
      if (!run.signal.aborted) run.controller.abort()
      requested = true
    }
    return { requested, active: Boolean(run || (job && job.active)) }
  }

  async backupRepo(payload) {
    const repoId = payload && typeof payload === 'object' ? payload.repoId : undefined
    return this._enqueue(async () => {
      const state = await this._loadState()
      const repo = state.repos.find(item => item.id === repoId)
      if (!repo) throw new Error('找不到要备份的仓库。')
      try {
        return await this._backupOne(state, repo)
      } catch (error) {
        if (isCancelledError(error)) {
          return { status: 'cancelled', state, repoId: repo.id }
        }
        throw error
      }
    })
  }

  _jobSnapshot() {
    const job = this._job
    if (!job) return { active: false, hasJob: false }
    const run = job.active && job.status === 'running' ? this._activeRun : null
    let current = null
    if (run) {
      current = {
        runId: run.id,
        repoId: run.repoId,
        repoName: run.repoName,
        phase: run.phase,
        percent: run.percent,
        folderIndex: run.folderIndex,
        folderTotal: run.folderTotal,
        folderId: run.folderId,
        folderName: run.folderName,
        folderTarget: run.folderTarget,
        cancelling: run.signal.aborted,
        startedAt: run.startedAt,
        batchIndex: run.batchIndex,
        batchTotal: run.batchTotal,
        skipped: run.skipped.map(item => ({ ...item })),
        folders: run.folders.map(folder => ({ ...folder })),
      }
    }
    return {
      active: Boolean(job.active),
      hasJob: true,
      jobId: job.id,
      status: job.status,
      mode: job.mode,
      startedAt: job.startedAt,
      endedAt: job.endedAt,
      error: job.error || null,
      cancelling: Boolean(job.cancelRequested || (run && run.signal.aborted)),
      acknowledged: Boolean(job.acknowledged),
      targetCount: job.targetCount,
      currentIndex: job.currentIndex,
      outcomes: job.outcomes.map(outcome => ({
        ...outcome,
        ...(Array.isArray(outcome.skipped) ? { skipped: outcome.skipped.map(item => ({ ...item })) } : {}),
      })),
      current,
    }
  }

  /**
   * Starts a background job that outlives the initiating RPC and any UI panel.
   * With payload.repoId only that repository is backed up; otherwise every
   * repository with at least one mapped folder is processed in order.
   */
  async startBackup(payload) {
    if (this._job && this._job.active) return this._jobSnapshot()
    const repoId = payload && typeof payload === 'object' ? payload.repoId : undefined
    const job = {
      id: randomUUID(),
      active: true,
      status: 'queued',
      mode: repoId ? 'single' : 'all',
      startedAt: isoNow(),
      endedAt: null,
      error: null,
      cancelRequested: false,
      cancelled: false,
      acknowledged: false,
      targetCount: 0,
      currentIndex: -1,
      outcomes: [],
    }
    this._job = job
    const task = this._tail.then(
      () => this._runBackupJob(job, repoId),
      () => this._runBackupJob(job, repoId),
    )
    this._tail = task.catch(() => {})
    task.catch(error => {
      console.error('[local-file-backup] 后台备份任务异常：', error?.message ?? error)
    })
    return this._jobSnapshot()
  }

  async _runBackupJob(job, repoId) {
    try {
      const state = await this._loadState()
      let targets
      if (repoId !== undefined) {
        const repo = state.repos.find(item => item.id === repoId)
        if (!repo) throw new Error('找不到要备份的仓库。')
        if (!repo.folders.length) throw new Error(`请先为 ${repo.name} 添加至少一个本地文件夹。`)
        targets = [repo]
      } else {
        targets = state.repos.filter(repo => repo.folders.length > 0)
        if (!targets.length) {
          job.active = false
          job.status = 'nothing'
          job.endedAt = isoNow()
          return
        }
      }
      job.targetCount = targets.length
      job.status = 'running'
      for (let index = 0; index < targets.length; index += 1) {
        if (job.cancelRequested) {
          job.cancelled = true
          break
        }
        job.currentIndex = index
        const repo = targets[index]
        try {
          const result = await this._backupOne(state, repo)
          const outcome = { repoId: repo.id, name: repo.name, status: result.status }
          if (Array.isArray(result.skipped) && result.skipped.length) {
            outcome.skipped = result.skipped.map(item => ({ ...item }))
          }
          job.outcomes.push(outcome)
        } catch (error) {
          if (isCancelledError(error)) {
            job.outcomes.push({ repoId: repo.id, name: repo.name, status: 'cancelled' })
            job.cancelled = true
            break
          }
          job.outcomes.push({
            repoId: repo.id,
            name: repo.name,
            status: 'failed',
            error: error?.message ? String(error.message) : String(error),
          })
        }
      }
      if (job.cancelRequested && job.outcomes.length < targets.length) job.cancelled = true
      job.status = job.cancelled ? 'cancelled' : 'completed'
      job.endedAt = isoNow()
    } catch (error) {
      job.error = error?.message ? String(error.message) : String(error)
      job.status = 'failed'
      job.endedAt = isoNow()
    } finally {
      job.active = false
    }
  }

  async getBackupJob() {
    return this._jobSnapshot()
  }

  async acknowledgeBackupJob(payload) {
    const job = this._job
    const jobId = payload && typeof payload === 'object' ? payload.jobId : undefined
    if (!job || job.active || (jobId !== undefined && job.id !== jobId)) {
      return { acknowledged: false }
    }
    job.acknowledged = true
    return { acknowledged: true }
  }
}

export const REMOTE_METHOD_NAMES = [
  'listState',
  'addRepo',
  'removeRepo',
  'addFolder',
  'removeFolder',
  'backupRepo',
  'getBackupProgress',
  'cancelBackup',
  'startBackup',
  'getBackupJob',
  'acknowledgeBackupJob',
  'getGitHubAccounts',
  'createRepo',
]

/** Add the metadata read by the Typert gateway for SRC-mode Remote methods. */
export function markRemotePrototype(prototype) {
  const descriptor = '@deepseek-ai/dsh-typert-protocol/remote-methods'
  const methods = Object.freeze(REMOTE_METHOD_NAMES.map(method => Object.freeze({
    method,
    invocation: Object.freeze({ kind: 'direct' }),
  })))
  Object.defineProperty(prototype, descriptor, {
    configurable: true,
    value: Object.freeze({ version: 1, methods }),
  })
}
