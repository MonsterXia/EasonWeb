import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, sep } from 'node:path'
import { defineConfig } from '@playwright/test'
import project from '../../../playwright.config'

// Playwright empties outputDir at startup. Give each invocation a fresh directory,
// shared by the runner and its workers, outside this checkout.
const root = process.env.EASONWEB_PROOF_DIR || join(homedir(), 'easonweb-proofs')
const pathFromRepo = relative(process.cwd(), root)
if (!isAbsolute(root) || !(isAbsolute(pathFromRepo) || pathFromRepo.startsWith('..' + sep)))
  throw new Error('Choose an absolute EASONWEB_PROOF_DIR outside the checkout')
if (!process.env.TEST_WORKER_INDEX) process.env.EASONWEB_PROOF_RUN = randomUUID()
const id = process.env.EASONWEB_PROOF_RUN ?? ''
if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Invalid verification run ID')

export default defineConfig({
  testDir: '.',
  testMatch: 'journeys.spec.ts',
  outputDir: join(root, id),
  globalSetup: './preview.ts',
  projects: project.projects,
  use: {
    ...project.use,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    trace: 'on',
  },
  workers: 1,
  retries: 0,
  forbidOnly: true,
  reporter: [['list'], ['json', { outputFile: join(root, id, 'results.json') }]],
})
