import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { BUN_DARWIN, allowSystemFfmpeg, assertSha256, linkSystemFfmpeg } from './sidecars.js'

// sha256 of the ASCII bytes "hello"
const HELLO_SHA256 = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'

let dir
beforeEach(async () => {
	dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sidecars-'))
})
afterEach(async () => {
	await fs.rm(dir, { recursive: true, force: true })
})

describe('assertSha256', () => {
	test('accepts a file with the pinned hash', async () => {
		const file = path.join(dir, 'a')
		await fs.writeFile(file, 'hello')
		await assertSha256(file, HELLO_SHA256)
	})

	test('rejects a file whose content differs', async () => {
		const file = path.join(dir, 'a')
		await fs.writeFile(file, 'tampered')
		await expect(assertSha256(file, HELLO_SHA256)).rejects.toThrow('sha256 mismatch')
	})

	test('rejects when nothing is pinned', async () => {
		const file = path.join(dir, 'a')
		await fs.writeFile(file, 'hello')
		await expect(assertSha256(file, undefined)).rejects.toThrow('no pinned sha256')
	})
})

test('both macOS bun downloads pin the archive and the binary', () => {
	for (const arch of ['aarch64', 'x64']) {
		expect(BUN_DARWIN[arch].zipSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(BUN_DARWIN[arch].binSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(BUN_DARWIN[arch].url).toContain('/bun-v1.3.10/')
	}
})

describe('allowSystemFfmpeg', () => {
	test('needs an explicit opt-in', () => {
		expect(allowSystemFfmpeg({})).toBe(false)
		expect(allowSystemFfmpeg({ AIDESKBOT_DEV_SYSTEM_FFMPEG: '0' })).toBe(false)
		expect(allowSystemFfmpeg({ AIDESKBOT_DEV_SYSTEM_FFMPEG: '1' })).toBe(true)
	})

	test('is never allowed for a release build', () => {
		const env = { AIDESKBOT_DEV_SYSTEM_FFMPEG: '1', npm_lifecycle_event: 'prebuild' }
		expect(allowSystemFfmpeg(env)).toBe(false)
	})
})

describe('linkSystemFfmpeg', () => {
	const find = async (name) => path.join(dir, 'system', name)

	test('links ffmpeg and ffprobe under the sidecar names', async () => {
		await linkSystemFfmpeg({ dir, arch: 'aarch64', find })
		for (const name of ['ffmpeg', 'ffprobe']) {
			const target = await fs.readlink(path.join(dir, `${name}-aarch64-apple-darwin`))
			expect(target).toBe(path.join(dir, 'system', name))
		}
	})

	test('refuses to replace a regular file', async () => {
		await fs.writeFile(path.join(dir, 'ffmpeg-aarch64-apple-darwin'), 'unknown')
		await expect(linkSystemFfmpeg({ dir, arch: 'aarch64', find })).rejects.toThrow('not a link')
	})

	test('fails when the system tool is missing', async () => {
		await expect(
			linkSystemFfmpeg({ dir, arch: 'aarch64', find: async () => null })
		).rejects.toThrow('brew install ffmpeg')
	})
})
