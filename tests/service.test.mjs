import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BackupService, GITHUB_MAX_FILE_SIZE, GITHUB_PUSH_BATCH_BYTES, GIT_NETWORK_TIMEOUT, REMOTE_METHOD_NAMES, gitCommandName, normalizeGitHubAccountNames, parseGitHubUrl, pickGitHubCredentialAccount, validateGitHubRepoName } from '../lib/service.js'

function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', ...options })
}

async function exists(target) {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function makeTempDir(t, prefix) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }))
  return dir
}

async function makeBare(root, name = 'remote') {
  const bare = path.join(root, `${name}.git`)
  git(['init', '--bare', '--initial-branch=main', bare])
  return { bare, url: pathToFileURL(bare).href }
}

async function writeFiles(dir, files) {
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(dir, relative)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, content, 'utf8')
  }
}

async function makeSource(root, ...segments) {
  const dir = path.join(root, ...segments)
  await fs.mkdir(dir, { recursive: true })
  return dir
}

function initSourceRepo(dir) {
  git(['-C', dir, 'init', '--initial-branch=main'])
  git(['-C', dir, 'config', 'user.name', 'Source Owner'])
  git(['-C', dir, 'config', 'user.email', 'source@example.test'])
  git(['-C', dir, 'add', '-A'])
  git(['-C', dir, 'commit', '-m', 'source baseline'])
}

function treeNames(bare, branch = 'main') {
  const output = git(['--git-dir', bare, 'ls-tree', '-r', '--name-only', branch]).trim()
  return output ? output.split(/\r?\n/).sort() : []
}

function remoteHead(bare, branch = 'main') {
  const output = git(['--git-dir', bare, 'rev-parse', branch]).trim()
  return output.toLowerCase()
}

function commitCount(bare, branch = 'main') {
  return Number(git(['--git-dir', bare, 'rev-list', '--count', branch]).trim())
}

function branchNames(bare) {
  const output = git(['--git-dir', bare, 'for-each-ref', '--format=%(refname:short)', 'refs/heads']).trim()
  return output ? output.split(/\r?\n/).sort() : []
}

function batchFiles() {
  return {
    'alpha.bin': Buffer.alloc(300 * 1024, 1),
    'nested/space file.bin': Buffer.alloc(300 * 1024, 2),
    'odd [name] & tale.bin': Buffer.alloc(300 * 1024, 3),
    'omega.bin': Buffer.alloc(300 * 1024, 4),
    'zeta.bin': Buffer.alloc(300 * 1024, 5),
  }
}

function setupService(root, options = {}) {
  return new BackupService({
    stateFile: path.join(root, 'data', 'state.json'),
    tempRoot: path.join(root, 'temp-clones'),
    allowAnyUrl: true,
    ...options,
  })
}

async function waitForJob(service, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const snapshot = await service.getBackupJob()
    if (!snapshot.active) return snapshot
    if (Date.now() > deadline) throw new Error('Timed out waiting for the background backup job')
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}

function fakeJsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      if (data === undefined) return ''
      return typeof data === 'string' ? data : JSON.stringify(data)
    },
  }
}

test('GitHub URL parsing normalizes accepted forms and rejects credential-bearing or extra-path URLs', () => {
  assert.deepEqual(parseGitHubUrl('https://github.com/Owner/My.Repo/'), {
    url: 'https://github.com/Owner/My.Repo.git',
    name: 'Owner/My.Repo',
    key: 'owner/my.repo',
  })
  assert.equal(parseGitHubUrl('https://github.com/owner/repo.git').url, 'https://github.com/owner/repo.git')
  assert.equal(parseGitHubUrl('github.com/owner/repo').name, 'owner/repo')
  assert.equal(parseGitHubUrl('git@github.com:owner/repo').url, 'git@github.com:owner/repo.git')
  assert.equal(parseGitHubUrl('ssh://git@github.com/owner/repo.git').url, 'git@github.com:owner/repo.git')
  assert.equal(parseGitHubUrl('  "https://github.com/owner/repo"  ').name, 'owner/repo')
  for (const invalid of [
    '',
    'https://gitlab.com/owner/repo',
    'https://token@github.com/owner/repo',
    'https://github.com/owner/repo/tree/main',
    'https://github.com/owner/repo?token=secret',
    'https://github.com/owner',
    'https://github.com/owner/.git',
    'file:///C:/owner/repo.git',
    'javascript:alert(1)',
    null,
  ]) {
    assert.throws(() => parseGitHubUrl(invalid), /GitHub|仓库/, `expected rejection for ${String(invalid)}`)
  }
})

test('production service rejects a non-GitHub URL before running Git', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-url-')
  const service = new BackupService({ stateFile: path.join(root, 'state.json') })
  await assert.rejects(service.addRepo({ url: 'file:///C:/local/repo.git' }), /GitHub/)
  await assert.rejects(service.addRepo({ url: 'https://gitlab.com/a/b' }), /GitHub/)
})

test('backup snapshots into a disposable clone, verifies the remote, and leaves the source repository untouched', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-main-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'project')
  await writeFiles(source, {
    'readme.md': 'hello backup\n',
    'nested/note.txt': 'nested\n',
    'nested/.git/ignored.txt': 'must not travel\n',
    '.vs/ConsoleApplication1.slnx/FileContentIndex/session.vsidx': 'Visual Studio cache\n',
    'nested/.vs/local.suo': 'more IDE state\n',
  })
  initSourceRepo(source)
  const sourceHeadBefore = git(['-C', source, 'rev-parse', 'HEAD']).trim()
  const sourceStatusBefore = git(['-C', source, 'status', '--porcelain'])
  const sourceGitHeadBefore = await fs.readFile(path.join(source, '.git', 'HEAD'), 'utf8')

  let state = await service.addRepo({ url: remote.url, ignored: 'extra fields are fine' })
  assert.equal(state.repos.length, 1)
  const repo = state.repos[0]
  assert.equal(repo.name, 'remote')
  assert.equal(repo.branch, 'main')
  assert.equal(repo.lastBackup, null)

  await assert.rejects(service.addRepo({ url: remote.url }), /已在列表/)
  await assert.rejects(service.addFolder({ repoId: repo.id, path: 'relative/path' }), /绝对路径/)
  await assert.rejects(service.addFolder({ repoId: repo.id, path: path.join(root, 'missing') }), /不可用/)
  const filePath = path.join(root, 'a-file.txt')
  await fs.writeFile(filePath, 'x')
  await assert.rejects(service.addFolder({ repoId: repo.id, path: filePath }), /不可用/)

  state = await service.addFolder({ repoId: repo.id, path: `"${source}"` })
  assert.equal(state.repos[0].folders.length, 1)
  const folder = state.repos[0].folders[0]
  assert.equal(folder.target, 'project')
  assert.equal(folder.name, 'project')
  await assert.rejects(service.addFolder({ repoId: repo.id, path: source }), /已在.*仓库中/)

  const first = await service.backupRepo({ repoId: repo.id })
  assert.equal(first.status, 'pushed')
  assert.equal(first.branch, 'main')
  assert.equal(first.sha, remoteHead(remote.bare))
  assert.equal(first.state.repos[0].lastBackup.sha, first.sha)
  assert.equal(first.state.repos[0].lastBackup.branch, 'main')
  assert.ok(first.state.repos[0].lastBackup.at)

  const remoteTree = treeNames(remote.bare)
  assert.deepEqual(remoteTree, ['project/nested/note.txt', 'project/readme.md'])
  assert.ok(!remoteTree.some(name => name.split('/').includes('.git')))
  assert.ok(!remoteTree.some(name => name.split('/').includes('.vs')))
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])

  const verifyDir = path.join(root, 'verify-clone')
  git(['-c', 'core.autocrlf=false', 'clone', '--quiet', remote.url, verifyDir])
  assert.equal(await fs.readFile(path.join(verifyDir, 'project', 'readme.md'), 'utf8'), 'hello backup\n')
  assert.equal(await fs.readFile(path.join(verifyDir, 'project', 'nested', 'note.txt'), 'utf8'), 'nested\n')
  assert.equal(await exists(path.join(verifyDir, 'project', '.git')), false)
  assert.equal(await exists(path.join(verifyDir, 'project', 'nested', '.git')), false)
  assert.equal(await exists(path.join(verifyDir, 'project', '.vs')), false)
  assert.equal(await exists(path.join(verifyDir, 'project', 'nested', '.vs')), false)

  assert.equal(git(['-C', source, 'rev-parse', 'HEAD']).trim(), sourceHeadBefore)
  assert.equal(git(['-C', source, 'status', '--porcelain']), sourceStatusBefore)
  assert.equal(await fs.readFile(path.join(source, '.git', 'HEAD'), 'utf8'), sourceGitHeadBefore)
  assert.equal(await fs.readFile(path.join(source, 'nested', '.git', 'ignored.txt'), 'utf8'), 'must not travel\n')
  assert.equal(await fs.readFile(path.join(source, '.vs', 'ConsoleApplication1.slnx', 'FileContentIndex', 'session.vsidx'), 'utf8'), 'Visual Studio cache\n')
  assert.equal(await fs.readFile(path.join(source, 'nested', '.vs', 'local.suo'), 'utf8'), 'more IDE state\n')

  const persisted = await new BackupService({ stateFile: path.join(root, 'data', 'state.json') }).listState()
  assert.equal(persisted.repos[0].lastBackup.sha, first.sha)

  const commitsBeforeNoop = commitCount(remote.bare)
  const second = await service.backupRepo({ repoId: repo.id })
  assert.equal(second.status, 'up-to-date')
  assert.equal(second.sha, first.sha)
  assert.equal(commitCount(remote.bare), commitsBeforeNoop)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])

  await fs.writeFile(path.join(source, 'readme.md'), 'changed locally\n')
  await fs.rm(path.join(source, 'nested', 'note.txt'))
  await fs.writeFile(path.join(source, 'added.txt'), 'new file\n')
  const third = await service.backupRepo({ repoId: repo.id })
  assert.equal(third.status, 'pushed')
  assert.notEqual(third.sha, first.sha)
  assert.equal(third.sha, remoteHead(remote.bare))
  assert.deepEqual(treeNames(remote.bare), ['project/added.txt', 'project/readme.md'])
  assert.equal(git(['-C', source, 'rev-parse', 'HEAD']).trim(), sourceHeadBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('multiple local folders map to unique repository folders and removing a mapping removes it on the next snapshot', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-multi-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const alpha = await makeSource(root, 'alpha')
  const otherAlpha = await makeSource(root, 'other', 'alpha')
  const beta = await makeSource(root, 'beta')
  await writeFiles(alpha, { 'a.txt': 'alpha\n' })
  await writeFiles(otherAlpha, { 'a.txt': 'other alpha\n' })
  await writeFiles(beta, { 'b.txt': 'beta\n' })

  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  state = await service.addFolder({ repoId, path: alpha })
  state = await service.addFolder({ repoId, path: otherAlpha })
  state = await service.addFolder({ repoId, path: beta })
  assert.deepEqual(state.repos[0].folders.map(folder => folder.target), ['alpha', 'alpha-2', 'beta'])

  let result = await service.backupRepo({ repoId })
  assert.deepEqual(treeNames(remote.bare), ['alpha-2/a.txt', 'alpha/a.txt', 'beta/b.txt'])

  const betaId = state.repos[0].folders.find(folder => folder.target === 'beta').id
  state = await service.removeFolder({ repoId, folderId: betaId })
  assert.equal(state.repos[0].folders.length, 2)
  assert.equal(await fs.readFile(path.join(beta, 'b.txt'), 'utf8'), 'beta\n')
  result = await service.backupRepo({ repoId })
  assert.equal(result.status, 'pushed')
  assert.deepEqual(treeNames(remote.bare), ['alpha-2/a.txt', 'alpha/a.txt'])

  await assert.rejects(service.removeFolder({ repoId, folderId: betaId }), /找不到/)
  state = await service.removeRepo({ repoId })
  assert.deepEqual(state.repos, [])
  assert.equal(await fs.readFile(path.join(alpha, 'a.txt'), 'utf8'), 'alpha\n')
  await assert.rejects(service.backupRepo({ repoId }), /找不到/)
  await assert.rejects(service.removeRepo({ repoId }), /找不到/)
})

test('an empty folder still establishes a remote commit and an empty repository mapping is rejected', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-empty-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const empty = await makeSource(root, 'empty-folder')
  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  await assert.rejects(service.backupRepo({ repoId }), /至少一个/)
  state = await service.addFolder({ repoId, path: empty })
  const result = await service.backupRepo({ repoId })
  assert.equal(result.status, 'pushed')
  assert.equal(remoteHead(remote.bare), result.sha)
  assert.deepEqual(treeNames(remote.bare), [])
  assert.equal(commitCount(remote.bare), 1)
})

test('a failed push never reports success, keeps the previous checkpoint, and still removes its temp clone', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-fail-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'src')
  await writeFiles(source, { 'file.txt': 'first\n' })
  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  await service.addFolder({ repoId, path: source })
  const first = await service.backupRepo({ repoId })
  const stateBefore = await service.listState()

  await fs.writeFile(path.join(source, 'file.txt'), 'second\n')
  await fs.writeFile(path.join(root, 'sentinel.txt'), 'sentinel\n')
  const originalRunGit = service._runGit.bind(service)
  service._runGit = async (args, options) => {
    if (args.includes('push')) {
      const error = new Error('simulated push rejection')
      error.stderr = 'remote: simulated rejection'
      throw error
    }
    return originalRunGit(args, options)
  }
  await assert.rejects(service.backupRepo({ repoId }), /推送失败/)
  const after = await service.listState()
  assert.equal(after.repos[0].lastBackup.sha, first.sha)
  assert.equal(after.repos[0].lastBackup.at, stateBefore.repos[0].lastBackup.at)
  assert.equal(remoteHead(remote.bare), first.sha)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
  assert.equal(await fs.readFile(path.join(root, 'sentinel.txt'), 'utf8'), 'sentinel\n')
  assert.equal(await fs.readFile(path.join(source, 'file.txt'), 'utf8'), 'second\n')
  assert.equal(await fs.readFile(path.join(source, '.git', 'HEAD'), 'utf8').catch(() => null), null)
})

test('a corrupt state file is reported instead of being silently overwritten', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-corrupt-')
  const stateFile = path.join(root, 'data', 'state.json')
  await fs.mkdir(path.dirname(stateFile), { recursive: true })
  await fs.writeFile(stateFile, '{not json', 'utf8')
  const service = setupService(root)
  await assert.rejects(service.listState(), /损坏/)
  await assert.rejects(service.addRepo({ url: 'https://github.com/owner/repo' }), /损坏/)
  assert.equal(await fs.readFile(stateFile, 'utf8'), '{not json')
})

test('backup exposes per-folder progress through the new remote methods and clears it when finished', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-progress-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'progress-src')
  await writeFiles(source, {
    'one.txt': 'a'.repeat(4096),
    'deep/two.txt': 'b'.repeat(4096),
  })
  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  state = await service.addFolder({ repoId, path: source })
  const folderId = state.repos[0].folders[0].id
  const folderName = state.repos[0].folders[0].name

  assert.ok(REMOTE_METHOD_NAMES.includes('getBackupProgress'))
  assert.ok(REMOTE_METHOD_NAMES.includes('cancelBackup'))
  assert.deepEqual(await service.getBackupProgress(), { active: false })

  const originalCopy = service._copyTree.bind(service)
  const snapshots = []
  service._copyTree = async (src, destination, options = {}) => originalCopy(src, destination, {
    ...options,
    onProgress: (percent) => {
      options.onProgress?.(percent)
      snapshots.push(service.getBackupProgress())
    },
  })

  const result = await service.backupRepo({ repoId })
  assert.equal(result.status, 'pushed')
  const captured = await Promise.all(snapshots)
  assert.ok(captured.length >= 2, 'expected at least the start and completion progress reports')
  for (const snapshot of captured) {
    assert.equal(snapshot.active, true)
    assert.equal(snapshot.repoId, repoId)
    assert.equal(snapshot.phase, 'copying')
    assert.equal(snapshot.folderIndex, 0)
    assert.equal(snapshot.folderId, folderId)
    assert.equal(snapshot.folderName, folderName)
    assert.equal(snapshot.folderTotal, 1)
    assert.equal(snapshot.folders[0].id, folderId)
    assert.equal(snapshot.folders[0].state, 'copying')
    assert.equal(snapshot.folders[0].percent, snapshot.percent)
    assert.ok(snapshot.percent >= 0 && snapshot.percent <= 100)
  }
  assert.ok(captured.some(snapshot => snapshot.percent > 0), 'expected non-zero copy progress')
  assert.deepEqual(await service.getBackupProgress(), { active: false })
  assert.equal(remoteHead(remote.bare), result.sha)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('cancelBackup aborts a streaming copy, keeps the previous checkpoint and remote commit, and cleans the temp clone', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-cancel-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'cancel-src')
  await writeFiles(source, { 'file.txt': 'first\n' })
  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  state = await service.addFolder({ repoId, path: source })

  const first = await service.backupRepo({ repoId })
  const stateBefore = await service.listState()
  const headBefore = remoteHead(remote.bare)

  await fs.writeFile(path.join(source, 'large.bin'), Buffer.alloc(8 * 1024 * 1024, 7))
  const originalCopy = service._copyTree.bind(service)
  let cancelPromise = null
  let snapshotAtCancel = null
  service._copyTree = async (src, destination, options = {}) => originalCopy(src, destination, {
    ...options,
    onProgress: (percent) => {
      options.onProgress?.(percent)
      if (!cancelPromise && percent > 0) {
        cancelPromise = service.cancelBackup()
        snapshotAtCancel = service.getBackupProgress()
      }
    },
  })

  const stopped = await service.backupRepo({ repoId })
  assert.equal(stopped.status, 'cancelled')
  assert.equal(stopped.repoId, repoId)
  assert.equal(stopped.state.repos[0].lastBackup.sha, first.sha)
  assert.ok(cancelPromise, 'expected cancelBackup to be called during the copy')
  assert.equal((await cancelPromise).requested, true)
  const atCancel = await snapshotAtCancel
  assert.equal(atCancel.active, true)
  assert.equal(atCancel.cancelling, true)
  assert.equal(remoteHead(remote.bare), headBefore)
  assert.deepEqual(await service.listState(), stateBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
  assert.equal(await fs.readFile(path.join(source, 'file.txt'), 'utf8'), 'first\n')
  assert.equal((await fs.stat(path.join(source, 'large.bin'))).size, 8 * 1024 * 1024)

  const originalRunGit = service._runGit.bind(service)
  let cancelDuringPush = null
  service._runGit = async (args, options) => {
    if (args.includes('push')) {
      cancelDuringPush = service.cancelBackup()
    }
    return originalRunGit(args, options)
  }
  const stoppedAtPush = await service.backupRepo({ repoId })
  assert.equal(stoppedAtPush.status, 'cancelled')
  assert.equal((await cancelDuringPush).requested, true)
  assert.equal(remoteHead(remote.bare), headBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('a background backup job starts without waiting, stays attachable, completes and acknowledges', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-job-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'job-src')
  await writeFiles(source, { 'readme.txt': 'background snapshot\n' })
  const state = await service.addRepo({ url: remote.url })
  const repo = state.repos[0]
  await service.addFolder({ repoId: repo.id, path: source })

  for (const method of ['startBackup', 'getBackupJob', 'acknowledgeBackupJob']) {
    assert.ok(REMOTE_METHOD_NAMES.includes(method), `expected ${method} to be exposed`)
  }

  let release
  const gate = new Promise(resolve => { release = resolve })
  const originalCopy = service._copyTree.bind(service)
  service._copyTree = async (...args) => {
    await gate
    return originalCopy(...args)
  }

  const started = await service.startBackup({ repoId: repo.id })
  assert.equal(started.active, true)
  assert.equal(started.hasJob, true)
  assert.equal(started.mode, 'single')
  assert.equal(typeof started.jobId, 'string')
  let running = await service.getBackupJob()
  for (let attempt = 0; attempt < 400 && !running.current; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 25))
    running = await service.getBackupJob()
  }
  assert.equal(running.active, true)
  assert.equal(running.current.repoId, repo.id)
  const duplicate = await service.startBackup({})
  assert.equal(duplicate.jobId, started.jobId, 'starting again while active must reuse the job')
  assert.equal(duplicate.mode, 'single')

  release()
  const done = await waitForJob(service)
  assert.equal(done.active, false)
  assert.equal(done.hasJob, true)
  assert.equal(done.status, 'completed')
  assert.equal(done.acknowledged, false)
  assert.equal(done.current, null)
  assert.deepEqual(done.outcomes, [{ repoId: repo.id, name: repo.name, status: 'pushed' }])
  assert.ok(done.endedAt)

  const saved = await service.listState()
  assert.equal(saved.repos[0].lastBackup.sha, remoteHead(remote.bare))
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])

  assert.deepEqual(await service.acknowledgeBackupJob({ jobId: 'another-job' }), { acknowledged: false })
  assert.deepEqual(await service.acknowledgeBackupJob({ jobId: started.jobId }), { acknowledged: true })
  const acknowledged = await service.getBackupJob()
  assert.equal(acknowledged.acknowledged, true)
  assert.equal(acknowledged.status, 'completed')
})

test('a background job over all repositories continues after one repository fails', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-job-all-')
  const firstRemote = await makeBare(root, 'first-remote')
  const secondRemote = await makeBare(root, 'second-remote')
  const service = setupService(root)
  const firstSource = await makeSource(root, 'first-src')
  const secondSource = await makeSource(root, 'second-src')
  await writeFiles(firstSource, { 'first.txt': 'first\n' })
  await writeFiles(secondSource, { 'second.txt': 'second\n' })
  let state = await service.addRepo({ url: firstRemote.url })
  const firstId = state.repos[0].id
  await service.addFolder({ repoId: firstId, path: firstSource })
  state = await service.addRepo({ url: secondRemote.url })
  const secondId = state.repos[1].id
  await service.addFolder({ repoId: secondId, path: secondSource })

  const originalBackupOne = service._backupOne.bind(service)
  service._backupOne = async (currentState, repo) => {
    if (repo.id === firstId) throw new Error('simulated backup failure')
    return originalBackupOne(currentState, repo)
  }

  await service.startBackup({})
  const done = await waitForJob(service)
  assert.equal(done.status, 'completed')
  assert.equal(done.mode, 'all')
  assert.equal(done.targetCount, 2)
  assert.equal(done.outcomes.length, 2)
  assert.deepEqual(done.outcomes[0], {
    repoId: firstId,
    name: 'first-remote',
    status: 'failed',
    error: 'simulated backup failure',
  })
  assert.equal(done.outcomes[1].repoId, secondId)
  assert.equal(done.outcomes[1].status, 'pushed')

  const saved = await service.listState()
  assert.equal(saved.repos[0].lastBackup, null)
  assert.equal(saved.repos[1].lastBackup.sha, remoteHead(secondRemote.bare))
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('a background job cancels an active copy, keeps the prior checkpoint and remote commit, and cleans up', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-job-cancel-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'job-cancel-src')
  await writeFiles(source, { 'file.txt': 'first\n' })
  let state = await service.addRepo({ url: remote.url })
  const repo = state.repos[0]
  await service.addFolder({ repoId: repo.id, path: source })
  const first = await service.backupRepo({ repoId: repo.id })
  const stateBefore = await service.listState()
  const headBefore = remoteHead(remote.bare)
  await fs.writeFile(path.join(source, 'large.bin'), Buffer.alloc(8 * 1024 * 1024, 9))

  const originalCopy = service._copyTree.bind(service)
  let cancelTriggered = false
  let resolveCancelSnapshot
  const cancelSnapshot = new Promise(resolve => { resolveCancelSnapshot = resolve })
  service._copyTree = async (src, destination, options = {}) => originalCopy(src, destination, {
    ...options,
    onProgress: (percent) => {
      options.onProgress?.(percent)
      if (!cancelTriggered && percent > 0) {
        cancelTriggered = true
        void service.cancelBackup()
        void service.getBackupJob().then(resolveCancelSnapshot)
      }
    },
  })

  await service.startBackup({ repoId: repo.id })
  let cancelTimer
  const cancelTimeout = new Promise((_, reject) => {
    cancelTimer = setTimeout(() => reject(new Error('cancel was not requested during copy')), 15000)
  })
  let atCancel
  try {
    atCancel = await Promise.race([cancelSnapshot, cancelTimeout])
  } finally {
    clearTimeout(cancelTimer)
  }
  assert.equal(atCancel.active, true)
  assert.equal(atCancel.cancelling, true)
  assert.equal(atCancel.current.cancelling, true)
  const done = await waitForJob(service)
  assert.equal(done.status, 'cancelled')
  assert.equal(done.cancelling, true)
  assert.deepEqual(done.outcomes, [{ repoId: repo.id, name: repo.name, status: 'cancelled' }])
  assert.deepEqual(await service.listState(), stateBefore)
  assert.equal((await service.listState()).repos[0].lastBackup.sha, first.sha)
  assert.equal(remoteHead(remote.bare), headBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('a background all-repo job with no mapped folders finishes with nothing to back up', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-job-nothing-')
  const remote = await makeBare(root)
  const service = setupService(root)
  await service.addRepo({ url: remote.url })
  await service.startBackup({})
  const done = await waitForJob(service)
  assert.equal(done.active, false)
  assert.equal(done.hasJob, true)
  assert.equal(done.status, 'nothing')
  assert.equal(done.mode, 'all')
  assert.deepEqual(done.outcomes, [])
  assert.equal(done.current, null)
})

test('large files are skipped and reported while the remaining snapshot is pushed and confirmed', async (t) => {
  assert.equal(GITHUB_MAX_FILE_SIZE, 100 * 1000 * 1000)
  const root = await makeTempDir(t, 'lfb-test-skip-large-')
  const remote = await makeBare(root)
  const service = setupService(root, { maxFileSize: 16 })
  const source = await makeSource(root, 'job-skip-src')
  await writeFiles(source, { 'small.txt': 'small\n', 'nested/big.bin': Buffer.alloc(32, 7) })
  const bigPath = path.join(source, 'nested', 'big.bin')
  let state = await service.addRepo({ url: remote.url })
  const repo = state.repos[0]
  state = await service.addFolder({ repoId: repo.id, path: source })
  const folder = state.repos[0].folders[0]
  const expectedSkipped = [{
    folderId: folder.id,
    folderName: folder.name,
    path: `${folder.target}/nested/big.bin`,
    size: 32,
  }]

  await service.startBackup({ repoId: repo.id })
  const first = await waitForJob(service)
  assert.equal(first.status, 'completed')
  assert.equal(first.outcomes.length, 1)
  assert.equal(first.outcomes[0].status, 'pushed')
  assert.deepEqual(first.outcomes[0].skipped, expectedSkipped)

  const remoteHeadAfterFirst = remoteHead(remote.bare)
  assert.equal((await service.listState()).repos[0].lastBackup.sha, remoteHeadAfterFirst)
  assert.deepEqual(treeNames(remote.bare, remoteHeadAfterFirst), [`${folder.target}/small.txt`])
  assert.equal(await fs.readFile(bigPath, 'utf8'), Buffer.alloc(32, 7).toString('utf8'))
  assert.equal(await fs.readFile(path.join(source, 'small.txt'), 'utf8'), 'small\n')
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])

  await service.acknowledgeBackupJob({ jobId: first.jobId })
  await service.startBackup({ repoId: repo.id })
  const second = await waitForJob(service)
  assert.equal(second.status, 'completed')
  assert.equal(second.outcomes[0].status, 'up-to-date')
  assert.deepEqual(second.outcomes[0].skipped, expectedSkipped)
  assert.equal(remoteHead(remote.bare), remoteHeadAfterFirst)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('the default file limit is enforced by maxFileSize while null disables skipping', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-skip-limit-')
  const defaultService = setupService(root)
  assert.equal(defaultService.maxFileSize, GITHUB_MAX_FILE_SIZE)
  assert.equal(defaultService.pushBatchBytes, GITHUB_PUSH_BATCH_BYTES)
  const unlimitedService = setupService(root, { maxFileSize: null })
  assert.equal(unlimitedService.maxFileSize, Infinity)
  assert.throws(() => setupService(root, { maxFileSize: 0 }), /positive number or null/)
  const unbatchedService = setupService(root, { pushBatchBytes: null })
  assert.equal(unbatchedService.pushBatchBytes, Infinity)
  assert.throws(() => setupService(root, { pushBatchBytes: 0 }), /positive number or null/)
  assert.equal(GITHUB_PUSH_BATCH_BYTES, 1800 * 1024 * 1024)

  const source = await makeSource(root, 'limit-src')
  await writeFiles(source, { 'file.txt': '12345' })
  const destination = path.join(root, 'copy-destination')
  const result = await defaultService._copyTree(source, destination, { maxFileSize: 4 })
  assert.deepEqual(result.skipped, [{ relative: 'file.txt', size: 5 }])
  assert.deepEqual(await fs.readdir(destination), [])
})

test('snapshots above the per-push budget are uploaded as batched commits and promoted atomically', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-batch-success-')
  const remote = await makeBare(root)
  const service = setupService(root, { pushBatchBytes: 700 * 1024 })
  const source = await makeSource(root, 'batch-success-src')
  const files = batchFiles()
  await writeFiles(source, files)

  let state = await service.addRepo({ url: remote.url })
  let repo = state.repos[0]
  state = await service.addFolder({ repoId: repo.id, path: source })
  repo = state.repos[0]
  const folder = repo.folders[0]

  const pushSnapshots = []
  const pushArgs = []
  const pushes = []
  const originalRunGit = service._runGit.bind(service)
  service._runGit = async (args, options = {}) => {
    if (args.includes('push')) {
      pushes.push(args)
      if (!args.includes('--delete')) {
        pushSnapshots.push(await service.getBackupProgress())
        pushArgs.push(args)
      }
    }
    return originalRunGit(args, options)
  }

  const result = await service.backupRepo({ repoId: repo.id })
  assert.equal(result.status, 'pushed')
  assert.equal(result.sha, remoteHead(remote.bare))
  assert.equal(commitCount(remote.bare), 3)
  assert.deepEqual(branchNames(remote.bare), ['main'])
  const remotePaths = Object.keys(files).map(name => `${folder.target}/${name}`).sort()
  assert.deepEqual(treeNames(remote.bare), remotePaths)
  for (const [name, content] of Object.entries(files)) {
    const remoteContent = git(['--git-dir', remote.bare, 'show', `main:${folder.target}/${name}`], { encoding: null })
    assert.equal(Buffer.compare(remoteContent, content), 0, `remote content for ${name}`)
  }
  for (const name of Object.keys(files)) {
    assert.ok(await exists(path.join(source, name)))
  }
  assert.equal(await exists(path.join(source, '.git')), false)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
  assert.equal((await service.listState()).repos[0].lastBackup.sha, result.sha)

  const subjects = git(['--git-dir', remote.bare, 'log', '--format=%s', 'main']).trim().split(/\r?\n/)
  assert.equal(subjects.length, 3)
  assert.match(subjects[0], /\(batch 3\/3\)$/)
  assert.match(subjects[1], /\(batch 2\/3\)$/)
  assert.match(subjects[2], /\(batch 1\/3\)$/)
  assert.equal(pushArgs.length, 4)
  const stagingPushes = pushArgs.filter(args => args.some(arg => arg.includes(':refs/heads/dsh-local-file-backup-staging')))
  assert.equal(stagingPushes.length, 3)
  assert.ok(pushArgs.some(args => args.includes('HEAD:refs/heads/main')))
  assert.ok(pushes.some(args => args.includes('--delete') && args.includes('dsh-local-file-backup-staging')))

  const batchStates = pushSnapshots.filter(snapshot => snapshot.phase === 'pushing')
  assert.deepEqual(batchStates.map(snapshot => [snapshot.batchIndex, snapshot.batchTotal]), [[1, 3], [2, 3], [3, 3]])
  const finalizing = pushSnapshots.find(snapshot => snapshot.phase === 'finalizing')
  assert.ok(finalizing)
  assert.equal(finalizing.batchIndex, 0)
  assert.equal(finalizing.batchTotal, 3)

  const pushesBeforeRepeat = pushes.length
  const second = await service.backupRepo({ repoId: repo.id })
  assert.equal(second.status, 'up-to-date')
  assert.equal(second.sha, result.sha)
  assert.equal(commitCount(remote.bare), 3)
  assert.equal(pushes.length, pushesBeforeRepeat)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('a failed batch upload keeps main and the saved checkpoint, removes the staging branch, and can be retried', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-batch-fail-staging-')
  const remote = await makeBare(root)
  const service = setupService(root, { pushBatchBytes: 700 * 1024 })
  const source = await makeSource(root, 'batch-fail-staging-src')
  await writeFiles(source, { 'base.txt': 'baseline\n' })
  let state = await service.addRepo({ url: remote.url })
  let repo = state.repos[0]
  state = await service.addFolder({ repoId: repo.id, path: source })
  repo = state.repos[0]
  const folder = repo.folders[0]
  const basePath = `${folder.target}/base.txt`
  const baseline = await service.backupRepo({ repoId: repo.id })
  assert.equal(baseline.status, 'pushed')
  const stateBefore = await service.listState()
  const headBefore = remoteHead(remote.bare)

  const files = batchFiles()
  await writeFiles(source, files)
  let stagingAttempts = 0
  const originalRunGit = service._runGit.bind(service)
  service._runGit = async (args, options = {}) => {
    if (args.includes('push') && !args.includes('--delete')
      && args.some(arg => arg.includes(':refs/heads/dsh-local-file-backup-staging'))) {
      stagingAttempts += 1
      if (stagingAttempts === 2) {
        const error = new Error('simulated second batch disconnect')
        error.stderr = 'fatal: the remote end hung up unexpectedly'
        throw error
      }
    }
    return originalRunGit(args, options)
  }

  await assert.rejects(service.backupRepo({ repoId: repo.id }), /分批推送失败（第 2\/3 批）/)
  assert.equal(stagingAttempts, 2)
  assert.equal(remoteHead(remote.bare), headBefore)
  assert.equal(commitCount(remote.bare), 1)
  assert.deepEqual(treeNames(remote.bare), [basePath])
  assert.deepEqual(branchNames(remote.bare), ['main'])
  assert.deepEqual(await service.listState(), stateBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
  for (const name of Object.keys(files)) assert.ok(await exists(path.join(source, name)))

  service._runGit = originalRunGit
  const retried = await service.backupRepo({ repoId: repo.id })
  assert.equal(retried.status, 'pushed')
  assert.equal(remoteHead(remote.bare), retried.sha)
  assert.equal(commitCount(remote.bare), 4)
  assert.deepEqual(branchNames(remote.bare), ['main'])
  assert.deepEqual(treeNames(remote.bare), [basePath, ...Object.keys(files).map(name => `${folder.target}/${name}`)].sort())
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('a failed final branch update after batch uploads leaves main unchanged and removes the staging branch', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-batch-fail-main-')
  const remote = await makeBare(root)
  const service = setupService(root, { pushBatchBytes: 700 * 1024 })
  const source = await makeSource(root, 'batch-fail-main-src')
  await writeFiles(source, { 'base.txt': 'baseline\n' })
  let state = await service.addRepo({ url: remote.url })
  let repo = state.repos[0]
  state = await service.addFolder({ repoId: repo.id, path: source })
  repo = state.repos[0]
  const folder = repo.folders[0]
  const basePath = `${folder.target}/base.txt`
  const baseline = await service.backupRepo({ repoId: repo.id })
  assert.equal(baseline.status, 'pushed')
  const stateBefore = await service.listState()
  const headBefore = remoteHead(remote.bare)

  await writeFiles(source, batchFiles())
  const originalRunGit = service._runGit.bind(service)
  service._runGit = async (args, options = {}) => {
    if (args.includes('push') && args.includes('HEAD:refs/heads/main')) {
      const error = new Error('simulated protected branch rejection')
      error.stderr = 'remote: simulated protected branch rejection'
      throw error
    }
    return originalRunGit(args, options)
  }

  await assert.rejects(service.backupRepo({ repoId: repo.id }), /推送失败，远端未确认本次备份/)
  assert.equal(remoteHead(remote.bare), headBefore)
  assert.equal(commitCount(remote.bare), 1)
  assert.deepEqual(treeNames(remote.bare), [basePath])
  assert.deepEqual(branchNames(remote.bare), ['main'])
  assert.deepEqual(await service.listState(), stateBefore)
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('network operations use the extended timeout and Git errors name the real subcommand', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-network-timeout-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const source = await makeSource(root, 'network-timeout-src')
  await writeFiles(source, { 'file.txt': 'extended transfer timeout\n' })
  const state = await service.addRepo({ url: remote.url })
  const repo = state.repos[0]
  await service.addFolder({ repoId: repo.id, path: source })

  const calls = []
  const originalRunGit = service._runGit.bind(service)
  service._runGit = async (args, options = {}) => {
    calls.push({ command: gitCommandName(args), timeout: options.timeout })
    return originalRunGit(args, options)
  }
  await service.backupRepo({ repoId: repo.id })
  // The first backup initializes an empty remote; the second one clones it.
  await service.backupRepo({ repoId: repo.id })

  assert.equal(GIT_NETWORK_TIMEOUT, 60 * 60 * 1000)
  for (const command of ['clone', 'push']) {
    const matching = calls.filter(call => call.command === command)
    assert.ok(matching.length > 0, `expected a git ${command} call`)
    assert.ok(matching.every(call => call.timeout === GIT_NETWORK_TIMEOUT), `${command} must use the extended timeout`)
  }

  assert.equal(gitCommandName(['-C', 'C:\\repo', 'push', 'origin', 'HEAD:refs/heads/main']), 'push')
  assert.equal(gitCommandName(['clone', '--depth', '1', '--', remote.url, root]), 'clone')
  assert.equal(gitCommandName(['-c', 'http.lowSpeedLimit=1024', '-C', 'C:\\repo', 'fetch']), 'fetch')
  assert.equal(gitCommandName(['--git-dir', '.git', 'status']), 'status')
  assert.equal(gitCommandName(['-C', 'C:\\repo']), 'git')
})

test('stored GitHub accounts are selected without invoking the interactive account picker', () => {
  assert.equal(pickGitHubCredentialAccount(['alice', 'bob'], 'bob'), 'bob')
  assert.equal(pickGitHubCredentialAccount(['alice', 'bob'], 'Bob'), 'bob')
  assert.equal(pickGitHubCredentialAccount(['alice'], 'some-org'), 'alice')
  assert.equal(pickGitHubCredentialAccount(['alice', 'bob'], 'some-org'), null)
  assert.equal(pickGitHubCredentialAccount([], 'bob'), null)
  assert.equal(pickGitHubCredentialAccount(['not a username', 'bob', 'bob'], 'other'), 'bob')
})

test('root mapping writes files at the repository root, updates in place, and reports skipped paths without a prefix', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-root-snapshot-')
  const remote = await makeBare(root)
  const service = setupService(root, { maxFileSize: 32 })
  const source = await makeSource(root, 'project-root')
  await writeFiles(source, {
    'README.md': '# Project\n',
    'docs/guide.md': 'guide\n',
    'assets/logo.bin': Buffer.alloc(8, 1),
    '.git/config': 'must not travel\n',
    '.vs/state.bin': Buffer.alloc(8, 2),
    'assets/huge.bin': Buffer.alloc(48, 3),
  })
  const other = await makeSource(root, 'another-source')
  await writeFiles(other, { 'other.txt': 'other\n' })

  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id
  state = await service.addFolder({ repoId, path: source, root: true })
  const folder = state.repos[0].folders[0]
  assert.equal(folder.root, true)
  assert.equal(folder.target, '')
  await assert.rejects(service.addFolder({ repoId, path: other }), /正在使用根目录映射/)

  const first = await service.backupRepo({ repoId })
  assert.equal(first.status, 'pushed')
  assert.equal(first.sha, remoteHead(remote.bare))
  assert.deepEqual(treeNames(remote.bare), ['README.md', 'assets/logo.bin', 'docs/guide.md'])
  assert.equal(git(['--git-dir', remote.bare, 'cat-file', '-p', 'main:README.md']), '# Project\n')
  assert.deepEqual(first.skipped.map(item => ({ path: item.path, size: item.size })), [{ path: 'assets/huge.bin', size: 48 }])
  assert.ok(first.skipped.every(item => !item.path.startsWith('/') && !item.path.startsWith('\\')))
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])

  await fs.rm(path.join(source, 'docs', 'guide.md'))
  await writeFiles(source, {
    'README.md': '# Updated\n',
    'docs/new.md': 'new\n',
    'assets/huge.bin': Buffer.alloc(48, 9),
  })
  const second = await service.backupRepo({ repoId })
  assert.equal(second.status, 'pushed')
  assert.deepEqual(treeNames(remote.bare), ['README.md', 'assets/logo.bin', 'docs/new.md'])
  assert.equal(git(['--git-dir', remote.bare, 'cat-file', '-p', 'main:README.md']), '# Updated\n')
  assert.deepEqual(second.skipped.map(item => item.path), ['assets/huge.bin'])
  assert.equal(commitCount(remote.bare), 2)
  assert.equal(await fs.readFile(path.join(source, 'README.md'), 'utf8'), '# Updated\n')
  assert.deepEqual(await fs.readdir(path.join(root, 'temp-clones')), [])
})

test('root mode is exclusive, must be the only mapping, and can be switched after removal', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-root-exclusive-')
  const remote = await makeBare(root)
  const service = setupService(root)
  const normal = await makeSource(root, 'normal-source')
  const rootSource = await makeSource(root, 'root-source')
  const later = await makeSource(root, 'later-source')
  await writeFiles(normal, { 'normal.txt': 'normal\n' })
  await writeFiles(rootSource, { 'root.txt': 'root\n' })
  await writeFiles(later, { 'later.txt': 'later\n' })
  let state = await service.addRepo({ url: remote.url })
  const repoId = state.repos[0].id

  state = await service.addFolder({ repoId, path: normal })
  const normalFolder = state.repos[0].folders[0]
  assert.equal(normalFolder.root, undefined)
  await assert.rejects(service.addFolder({ repoId, path: rootSource, root: true }), /根目录模式只能映射一个文件夹/)
  state = await service.removeFolder({ repoId, folderId: normalFolder.id })
  state = await service.addFolder({ repoId, path: rootSource, root: true })
  const rootFolder = state.repos[0].folders[0]
  assert.equal(rootFolder.root, true)
  assert.equal(rootFolder.target, '')
  await assert.rejects(service.addFolder({ repoId, path: later }), /正在使用根目录映射/)
  await assert.rejects(service.addFolder({ repoId, path: normal, root: true }), /根目录模式只能映射一个文件夹/)
  await assert.rejects(service.addFolder({ repoId, path: rootSource, root: true }), /该文件夹已在此仓库中/)
  state = await service.removeFolder({ repoId, folderId: rootFolder.id })
  state = await service.addFolder({ repoId, path: later })
  assert.equal(state.repos[0].folders.length, 1)
  assert.equal(state.repos[0].folders[0].root, undefined)
  assert.equal(state.repos[0].folders[0].target, 'later-source')

  const stateFile = path.join(root, 'data', 'state.json')
  const stored = JSON.parse(await fs.readFile(stateFile, 'utf8'))
  stored.repos[0].folders.push({
    id: 'folder-injected-root',
    path: rootSource,
    name: 'root-source',
    target: '',
    root: true,
  })
  await fs.writeFile(stateFile, JSON.stringify(stored), 'utf8')
  await assert.rejects(service.backupRepo({ repoId }), /根目录模式只能包含一个文件夹/)
  assert.deepEqual(branchNames(remote.bare), [])
})

test('GitHub account listing is normalized before it is shown or used', async (t) => {
  assert.deepEqual(normalizeGitHubAccountNames([' alice ', 'not a login', 'alice', 'bob', '-bad']), ['alice', 'bob'])
  assert.deepEqual(pickGitHubCredentialAccount([' alice ', 'not a login', 'alice'], 'someone-else'), 'alice')
  const root = await makeTempDir(t, 'lfb-test-accounts-')
  const service = setupService(root)
  service._runGit = async (args) => {
    assert.deepEqual(args, ['credential-manager', 'github', 'list', '--no-ui'])
    return { stdout: 'alice\nnot a login\nbob\nalice\n', stderr: '' }
  }
  assert.deepEqual(await service.getGitHubAccounts(), { accounts: ['alice', 'bob'] })
  assert.deepEqual(service._githubAccountsCache.accounts, ['alice', 'bob'])
})

test('createRepo creates a private repository with the sole stored account and never stores the token', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-create-repo-')
  const service = setupService(root)
  const tokenAccounts = []
  const requests = []
  service._githubAccounts = async () => ['alice']
  service._githubToken = async (account) => {
    tokenAccounts.push(account)
    return { token: 'ghp_test_secret_token', username: account }
  }
  service.fetchImpl = async (url, options) => {
    requests.push({ url, options })
    return fakeJsonResponse(201, {
      full_name: 'alice/my-backup',
      clone_url: 'https://github.com/alice/my-backup.git',
      default_branch: 'main',
      private: true,
    })
  }

  const result = await service.createRepo({ name: 'my-backup' })
  assert.deepEqual(tokenAccounts, ['alice'])
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://api.github.com/user/repos')
  assert.equal(requests[0].options.method, 'POST')
  assert.equal(requests[0].options.headers.Authorization, 'Bearer ghp_test_secret_token')
  assert.equal(requests[0].options.headers.Accept, 'application/vnd.github+json')
  assert.equal(requests[0].options.headers['X-GitHub-Api-Version'], '2022-11-28')
  assert.equal(requests[0].options.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    name: 'my-backup',
    private: true,
    auto_init: false,
    description: 'Backup repository created by DSH Local File Backup',
  })
  assert.equal(result.repo.name, 'alice/my-backup')
  assert.equal(result.repo.url, 'https://github.com/alice/my-backup.git')
  assert.equal(result.repo.branch, 'main')
  assert.deepEqual(result.repo.folders, [])
  assert.equal(result.repo.lastBackup, null)
  assert.equal(result.state.repos.length, 1)

  const rawState = await fs.readFile(path.join(root, 'data', 'state.json'), 'utf8')
  assert.equal(rawState.includes('ghp_test_secret_token'), false)
  assert.deepEqual(JSON.parse(rawState), result.state)
  assert.deepEqual(await service.listState(), result.state)
})

test('createRepo requires an account choice for multiple accounts and maps GitHub API failures clearly', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-create-repo-errors-')
  const service = setupService(root)
  service._githubAccounts = async () => ['alice', 'bob']
  let tokenCalls = 0
  let fetchCalls = 0
  service._githubToken = async (account) => {
    tokenCalls += 1
    return { token: 'ghp_error_test_token', username: account }
  }
  service.fetchImpl = async () => {
    fetchCalls += 1
    return fakeJsonResponse(201, {
      full_name: 'bob/public-notes',
      clone_url: 'https://github.com/bob/public-notes.git',
      default_branch: 'main',
    })
  }

  await assert.rejects(service.createRepo({ name: 'demo' }), /检测到多个 GitHub 账号/)
  await assert.rejects(service.createRepo({ name: 'demo', account: 'carol' }), /不在本机已登录的账号列表/)
  await assert.rejects(service.createRepo({ name: 'bad/name', account: 'alice' }), /仓库名称无效/)
  await assert.rejects(service.createRepo({ name: '', account: 'alice' }), /请输入新仓库的名称/)
  assert.equal(validateGitHubRepoName(' demo.repo '), 'demo.repo')
  assert.throws(() => validateGitHubRepoName('a'.repeat(101)), /最多 100 个字符/)
  assert.equal(tokenCalls, 0)
  assert.equal(fetchCalls, 0)

  const created = await service.createRepo({ name: 'public-notes', private: false, account: 'bob' })
  assert.equal(tokenCalls, 1)
  assert.equal(fetchCalls, 1)
  assert.equal(created.repo.name, 'bob/public-notes')
  assert.equal(created.state.repos.length, 1)

  service.fetchImpl = async () => fakeJsonResponse(422, {
    message: 'Repository creation failed.',
    errors: [{ message: 'name already exists on this account' }],
  })
  await assert.rejects(
    service.createRepo({ name: 'public-notes', account: 'bob' }),
    error => error.message.includes('name already exists on this account'),
  )
  service.fetchImpl = async () => fakeJsonResponse(403, { message: 'Resource not accessible' })
  await assert.rejects(service.createRepo({ name: 'another', account: 'bob' }), /没有创建仓库的权限/)
  service.fetchImpl = async () => fakeJsonResponse(401, { message: 'Bad credentials' })
  await assert.rejects(service.createRepo({ name: 'another', account: 'bob' }), /凭据无效或已过期/)
  assert.equal((await service.listState()).repos.length, 1)
})

test('GitHub token retrieval uses credential fill stdin and keeps failures free of secrets', async (t) => {
  const root = await makeTempDir(t, 'lfb-test-credential-fill-')
  const service = setupService(root)
  let received = null
  service._runGit = async (args, options) => {
    assert.deepEqual(args, ['credential', 'fill'])
    received = options
    return {
      stdout: 'protocol=https\nhost=github.com\nusername=alice\npassword=one-time-secret\n\n',
      stderr: '',
    }
  }
  assert.deepEqual(await service._githubToken('alice'), { token: 'one-time-secret', username: 'alice' })
  assert.equal(received.input, 'protocol=https\nhost=github.com\nusername=alice\n\n')
  assert.equal(received.timeout, 60000)

  service._runGit = async () => {
    const error = new Error('failed')
    error.stderr = 'fatal: could not read Username'
    error.stdout = 'password=never-print-this\n'
    throw error
  }
  await assert.rejects(service._githubToken('alice'), (error) => {
    assert.match(error.message, /无法读取 GitHub 登录凭据/)
    assert.equal(error.message.includes('never-print-this'), false)
    return true
  })
})
